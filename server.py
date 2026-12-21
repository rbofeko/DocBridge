#!/usr/bin/env python3
"""Zero-dependency local development server for DocBridge.

Serves static files from ./public and provides /api/health and /api/analyze
using the shared prompt configuration in ./shared/prompt.js.
"""

from __future__ import annotations

import base64
import json
import mimetypes
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable

ROOT_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT_DIR / "public"
PROMPT_PATH = ROOT_DIR / "shared" / "prompt.js"

ALLOWED_MIME_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
    "application/pdf",
}
VALID_IMPORTANCE = {"critical", "important", "routine", "promotional"}


class ApiError(Exception):
    """Structured HTTP error returned as JSON by API handlers."""

    def __init__(self, status: int, message: str, code: str = "BAD_REQUEST") -> None:
        super().__init__(message)
        self.status = status
        self.message = message
        self.code = code


def load_dotenv(env_path: Path | None = None) -> None:
    """Load simple KEY=VALUE pairs from .env without overriding existing env vars."""
    path = env_path or (ROOT_DIR / ".env")
    if not path.is_file():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def load_prompt_config() -> dict[str, Any]:
    raw = PROMPT_PATH.read_text(encoding="utf-8").strip()
    if raw.startswith("export default "):
        raw = raw[len("export default "):].strip()
    if raw.endswith(";"):
        raw = raw[:-1].strip()
    return json.loads(raw)


def build_user_prompt(target_language: str, host_country: str, text: str) -> str:
    country_context = (
        f"The user currently lives in or received this document from: {host_country}. "
        "Explain any country-specific agencies, forms, or legal/medical terms accordingly."
        if host_country
        else "Identify any country-specific agencies, forms, or legal/medical terms from context and explain them simply."
    )
    parts = [
        f"Target language for all explanations, summary, glossary, action steps, and full translation: {target_language}.",
        country_context,
        "Analyze the provided document carefully. Return valid JSON matching the required schema.",
    ]
    if text:
        parts.append(f"\n--- DOCUMENT TEXT ---\n{text}\n--- END DOCUMENT TEXT ---")
    return "\n\n".join(parts)


def validate_analyze_input(payload: Any, config: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise ApiError(400, "Request body must be a JSON object.")

    target_language = str(payload.get("targetLanguage") or "").strip()
    if not target_language or len(target_language) > 80:
        raise ApiError(400, "Please choose a valid target language.")

    host_country = str(payload.get("hostCountry") or "").strip()[:80]
    raw_text = payload.get("text")
    text = raw_text.strip() if isinstance(raw_text, str) else ""
    raw_file = payload.get("file") if isinstance(payload.get("file"), dict) else None

    if not text and not raw_file:
        raise ApiError(400, "Please provide document text, a photo, or a PDF.")

    max_chars = int(config.get("maxTextChars", 40000))
    if len(text) > max_chars:
        raise ApiError(
            413,
            f"Text is too long ({len(text)} characters). Maximum allowed is {max_chars}.",
        )

    normalized_file = None
    if raw_file:
        mime_type = str(raw_file.get("mimeType") or "").lower().strip()
        raw_data = str(raw_file.get("data") or "").strip()
        base64_data = re.sub(r"^data:[^;]+;base64,", "", raw_data).strip()
        if mime_type not in ALLOWED_MIME_TYPES:
            raise ApiError(
                400,
                f'Unsupported file type "{mime_type}". Use JPG, PNG, WEBP, or PDF.',
            )
        if not base64_data:
            raise ApiError(400, "Uploaded file data is empty.")
        try:
            decoded_len = len(base64.b64decode(base64_data, validate=True))
        except Exception as exc:
            raise ApiError(400, "Uploaded file base64 data is malformed.") from exc
        max_bytes = int(config.get("maxFileBytes", 7340032))
        if decoded_len > max_bytes:
            raise ApiError(413, "Uploaded file is too large (max ~5 MB).")
        normalized_file = {"mimeType": mime_type, "data": base64_data}

    return {
        "targetLanguage": target_language,
        "hostCountry": host_country,
        "text": text,
        "file": normalized_file,
    }


def _normalize_pair_list(items: Any, primary_key: str) -> list[dict[str, str]]:
    if not isinstance(items, list):
        return []
    result: list[dict[str, str]] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        primary = str(item.get(primary_key) or "").strip()
        desc = str(item.get("description") or "").strip()
        if primary or desc:
            entry = {primary_key: primary, "description": desc}
            if primary_key == "date":
                iso = str(item.get("isoDate") or "").strip()
                entry["isoDate"] = iso if len(iso) == 10 and iso[4] == "-" and iso[7] == "-" else ""
            result.append(entry)
    return result


def normalize_analysis_result(raw: Any, fallback_source_text: str = "") -> dict[str, Any]:
    if not isinstance(raw, dict):
        raw = {}
    level = raw.get("importanceLevel")
    if level not in VALID_IMPORTANCE:
        level = "important"
    try:
        score = int(round(float(raw.get("importanceScore", 5))))
    except (TypeError, ValueError):
        score = 5
    score = max(1, min(10, score))

    glossary_raw = raw.get("glossary")
    glossary: list[dict[str, str]] = []
    if isinstance(glossary_raw, list):
        for entry in glossary_raw:
            if not isinstance(entry, dict):
                continue
            orig = str(entry.get("originalTerm") or "").strip()
            trans = str(entry.get("translatedTerm") or "").strip()
            expl = str(entry.get("explanation") or "").strip()
            if orig or expl:
                glossary.append(
                    {
                        "originalTerm": orig,
                        "translatedTerm": trans,
                        "explanation": expl,
                    }
                )

    action_steps_raw = raw.get("actionSteps")
    action_steps = (
        [str(s or "").strip() for s in action_steps_raw if str(s or "").strip()]
        if isinstance(action_steps_raw, list)
        else []
    )

    return {
        "detectedLanguage": str(raw.get("detectedLanguage") or "Unknown").strip(),
        "documentType": str(raw.get("documentType") or "Document").strip(),
        "importanceLevel": level,
        "importanceScore": score,
        "importanceReason": str(raw.get("importanceReason") or "").strip(),
        "summary": str(raw.get("summary") or "").strip(),
        "deadlines": _normalize_pair_list(raw.get("deadlines"), "date"),
        "amountsDue": _normalize_pair_list(raw.get("amountsDue"), "amount"),
        "actionSteps": action_steps,
        "glossary": glossary,
        "extractedSourceText": str(
            raw.get("extractedSourceText") or fallback_source_text or ""
        ).strip(),
        "fullTranslation": str(raw.get("fullTranslation") or "").strip(),
        "replyDraft": str(raw.get("replyDraft") or "").strip()[:4000],
        "replyDraftTranslation": str(raw.get("replyDraftTranslation") or "").strip()[:4000],
        "scamWarning": str(raw.get("scamWarning") or "").strip()[:2000],
        "confidenceNote": str(raw.get("confidenceNote") or "").strip(),
    }


def _default_gemini_call(endpoint: str, api_key: str, body: dict[str, Any]) -> tuple[int, str]:
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return resp.status, resp.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8", errors="replace")


def analyze_document(
    payload: Any,
    api_key: str,
    model: str | None = None,
    gemini_caller: Callable[[str, str, dict[str, Any]], tuple[int, str]] = _default_gemini_call,
) -> dict[str, Any]:
    if not api_key:
        raise ApiError(
            503,
            'Cloud AI is not configured on this server yet (missing GEMINI_API_KEY). You can still switch to "100% Private Browser-Only Mode" or paste your own Gemini API key in Settings.',
            "MISSING_API_KEY",
        )

    config = load_prompt_config()
    validated = validate_analyze_input(payload, config)
    chosen_model = (model or config["defaultModel"]).strip()

    parts: list[dict[str, Any]] = [
        {
            "text": build_user_prompt(
                validated["targetLanguage"],
                validated["hostCountry"],
                validated["text"],
            )
        }
    ]
    if validated["file"]:
        parts.append(
            {
                "inlineData": {
                    "mimeType": validated["file"]["mimeType"],
                    "data": validated["file"]["data"],
                }
            }
        )

    endpoint = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"{urllib.parse.quote(chosen_model, safe='')}:generateContent"
    )
    request_body = {
        "systemInstruction": {"parts": [{"text": config["systemInstruction"]}]},
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
            "responseSchema": config["responseSchema"],
        },
    }

    status, raw_body = gemini_caller(endpoint, api_key, request_body)
    if status == 429:
        raise ApiError(
            429,
            "The free Cloud AI rate limit was reached. Please wait a moment and try again, or switch to Browser-Only Mode.",
            "RATE_LIMITED",
        )
    if status in (401, 403):
        raise ApiError(
            502,
            "Cloud AI key was rejected or lacks access to this model. Check GEMINI_API_KEY / GEMINI_MODEL.",
            "UPSTREAM_AUTH",
        )
    if status < 200 or status >= 300:
        raise ApiError(
            502,
            f"Cloud AI returned status {status}. {raw_body[:220]}",
            "UPSTREAM_ERROR",
        )

    try:
        upstream_json = json.loads(raw_body)
        raw_text = upstream_json["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError, TypeError, json.JSONDecodeError) as exc:
        raise ApiError(502, "Cloud AI returned an empty or malformed response.", "EMPTY_RESPONSE") from exc

    try:
        parsed = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        raise ApiError(502, "Cloud AI returned invalid JSON.", "INVALID_JSON") from exc

    return {
        "mode": "cloud",
        "model": chosen_model,
        "result": normalize_analysis_result(parsed, validated["text"]),
    }


class DocBridgeHandler(BaseHTTPRequestHandler):
    gemini_caller = staticmethod(_default_gemini_call)

    def _send_json(self, status: int, data: dict[str, Any]) -> None:
        encoded = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self) -> None:
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/health":
            config = load_prompt_config()
            self._send_json(
                200,
                {
                    "ok": True,
                    "cloudConfigured": bool(os.environ.get("GEMINI_API_KEY", "").strip()),
                    "model": os.environ.get("GEMINI_MODEL", config["defaultModel"]).strip(),
                },
            )
            return

        rel = "index.html" if path == "/" else path.lstrip("/")
        target = (PUBLIC_DIR / rel).resolve()
        if not target.is_relative_to(PUBLIC_DIR.resolve()) or not target.is_file():
            self._send_json(404, {"error": "Not found"})
            return

        content_type, _ = mimetypes.guess_type(str(target))
        if target.suffix == ".mjs":
            content_type = "application/javascript; charset=utf-8"
        content = target.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type or "application/octet-stream")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_POST(self) -> None:
        path = urllib.parse.urlparse(self.path).path
        if path != "/api/analyze":
            self._send_json(404, {"error": "Not found"})
            return

        try:
            length = int(self.headers.get("Content-Length") or "0")
        except ValueError:
            self._send_json(400, {"error": "Invalid Content-Length header"})
            return

        if length > 10 * 1024 * 1024:
            self._send_json(413, {"error": "Payload too large"})
            return

        raw_body = self.rfile.read(length)
        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except Exception:
            self._send_json(400, {"error": "Request body must be valid JSON."})
            return

        user_key = (self.headers.get("X-User-Api-Key") or "").strip()
        api_key = user_key or os.environ.get("GEMINI_API_KEY", "").strip()
        model = os.environ.get("GEMINI_MODEL")

        try:
            result = analyze_document(
                payload=payload,
                api_key=api_key,
                model=model,
                gemini_caller=self.gemini_caller,
            )
            self._send_json(200, result)
        except ApiError as err:
            self._send_json(err.status, {"error": err.message, "code": err.code})
        except Exception:
            self._send_json(500, {"error": "Unexpected server error while analyzing document."})

    def log_message(self, format: str, *args: Any) -> None:
        if os.environ.get("DOCBRIDGE_QUIET") != "1":
            super().log_message(format, *args)


def main() -> None:
    load_dotenv()
    port = int(os.environ.get("PORT", "8787"))
    server = ThreadingHTTPServer(("127.0.0.1", port), DocBridgeHandler)
    print(f"DocBridge local server running at http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down DocBridge server.")
        server.server_close()


if __name__ == "__main__":
    main()
