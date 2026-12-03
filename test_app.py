import base64
import io
import json
import os
import unittest
from pathlib import Path

import server

ROOT_DIR = Path(__file__).resolve().parent.parent


class _FakeSocket:
    def __init__(self, raw_request: bytes) -> None:
        self._rfile = io.BytesIO(raw_request)
        self._wfile = io.BytesIO()

    def makefile(self, mode: str, *args, **kwargs):
        return self._rfile if "r" in mode else self._wfile

    def sendall(self, data: bytes) -> None:
        self._wfile.write(data)

    def close(self) -> None:
        pass


class _TestDocBridgeHandler(server.DocBridgeHandler):
    @staticmethod
    def gemini_caller(endpoint: str, api_key: str, body: dict):
        if api_key == "rate-limit-key":
            return 429, '{"error":"quota exceeded"}'
        if api_key == "bad-key":
            return 403, '{"error":"permission denied"}'
        mock_result = {
            "detectedLanguage": "English",
            "documentType": "Aviso de Inmigración",
            "importanceLevel": "critical",
            "importanceScore": 12,  # intentionally >10 to test clamping
            "importanceReason": "Tiene una cita obligatoria con fecha límite.",
            "summary": "Debe asistir a su cita biométrica.",
            "deadlines": [{"date": "2026-12-18", "description": "Cita ASC"}],
            "amountsDue": [],
            "actionSteps": ["Llevar pasaporte", "Llegar 15 minutos antes"],
            "glossary": [
                {
                    "originalTerm": "Biometrics",
                    "translatedTerm": "Datos biométricos",
                    "explanation": "Huellas digitales y foto oficial.",
                }
            ],
            "extractedSourceText": "ASC APPOINTMENT NOTICE",
            "fullTranslation": "AVISO DE CITA ASC",
            "confidenceNote": "",
        }
        return 200, json.dumps(
            {"candidates": [{"content": {"parts": [{"text": json.dumps(mock_result)}]}}]}
        )


def invoke_handler(
    path: str,
    method: str = "GET",
    payload: dict | None = None,
    headers: dict[str, str] | None = None,
) -> tuple[int, dict | str]:
    body_bytes = json.dumps(payload).encode("utf-8") if payload is not None else b""
    req_headers = dict(headers or {})
    if payload is not None:
        req_headers.setdefault("Content-Type", "application/json")
        req_headers.setdefault("Content-Length", str(len(body_bytes)))

    header_lines = "".join(f"{k}: {v}\r\n" for k, v in req_headers.items())
    raw_http = f"{method} {path} HTTP/1.1\r\nHost: localhost\r\n{header_lines}\r\n".encode("utf-8") + body_bytes

    fake_sock = _FakeSocket(raw_http)
    _TestDocBridgeHandler(fake_sock, ("127.0.0.1", 0), None)

    raw_response = fake_sock._wfile.getvalue()
    head, _, resp_body = raw_response.partition(b"\r\n\r\n")
    status_line = head.decode("utf-8").splitlines()[0]
    status_code = int(status_line.split(" ", 2)[1])
    text_body = resp_body.decode("utf-8")
    if "application/json" in head.decode("utf-8").lower():
        return status_code, json.loads(text_body)
    return status_code, text_body


class DocBridgeServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        os.environ["DOCBRIDGE_QUIET"] = "1"
        cls.old_key = os.environ.pop("GEMINI_API_KEY", None)

    @classmethod
    def tearDownClass(cls) -> None:
        if cls.old_key is not None:
            os.environ["GEMINI_API_KEY"] = cls.old_key

    def test_static_files_and_health_endpoint(self) -> None:
        status, html = invoke_handler("/")
        self.assertEqual(status, 200)
        self.assertIn("DocBridge", html)
        self.assertIn("100% Private Browser-Only", html)
        self.assertIn("What language do you speak?", html)
        self.assertIn("https://www.how2shout.com/how-to/how-to-get-google-gemini-api-key.html", html)

        for asset in ("/styles.css", "/app.js", "/i18n.js", "/offline-engine.js", "/samples.js"):
            asset_status, _ = invoke_handler(asset)
            self.assertEqual(asset_status, 200, f"Expected 200 for {asset}")

        health_status, health = invoke_handler("/api/health")
        self.assertEqual(health_status, 200)
        self.assertTrue(health["ok"])
        self.assertFalse(health["cloudConfigured"])

    def test_missing_api_key_returns_503_with_guidance(self) -> None:
        status, body = invoke_handler(
            "/api/analyze",
            method="POST",
            payload={"targetLanguage": "Spanish", "text": "Hello"},
        )
        self.assertEqual(status, 503)
        self.assertEqual(body["code"], "MISSING_API_KEY")

    def test_validation_rejects_empty_document_and_bad_mime(self) -> None:
        status, body = invoke_handler(
            "/api/analyze",
            method="POST",
            payload={"targetLanguage": "Spanish"},
            headers={"X-User-Api-Key": "valid-test-key"},
        )
        self.assertEqual(status, 400)
        self.assertIn("provide document text", body["error"])

        status_mime, body_mime = invoke_handler(
            "/api/analyze",
            method="POST",
            payload={
                "targetLanguage": "Spanish",
                "file": {
                    "mimeType": "application/x-msdownload",
                    "data": base64.b64encode(b"abc").decode("ascii"),
                },
            },
            headers={"X-User-Api-Key": "valid-test-key"},
        )
        self.assertEqual(status_mime, 400)
        self.assertIn("Unsupported file type", body_mime["error"])

    def test_analyze_success_with_text_and_file_normalizes_output(self) -> None:
        sample_png = base64.b64encode(b"\x89PNG\r\n\x1a\nfake").decode("ascii")
        status, body = invoke_handler(
            "/api/analyze",
            method="POST",
            payload={
                "targetLanguage": "Spanish",
                "hostCountry": "United States",
                "text": "ASC APPOINTMENT NOTICE",
                "file": {
                    "mimeType": "image/png",
                    "data": f"data:image/png;base64,{sample_png}",
                },
            },
            headers={"X-User-Api-Key": "valid-test-key"},
        )
        self.assertEqual(status, 200)
        self.assertEqual(body["mode"], "cloud")
        result = body["result"]
        self.assertEqual(result["importanceLevel"], "critical")
        self.assertEqual(result["importanceScore"], 10)  # clamped from 12 to 10
        self.assertEqual(result["deadlines"][0]["date"], "2026-12-18")
        self.assertEqual(result["glossary"][0]["originalTerm"], "Biometrics")

    def test_upstream_errors_mapped_cleanly(self) -> None:
        status_429, body_429 = invoke_handler(
            "/api/analyze",
            method="POST",
            payload={"targetLanguage": "Arabic", "text": "Notice"},
            headers={"X-User-Api-Key": "rate-limit-key"},
        )
        self.assertEqual(status_429, 429)
        self.assertEqual(body_429["code"], "RATE_LIMITED")

        status_403, body_403 = invoke_handler(
            "/api/analyze",
            method="POST",
            payload={"targetLanguage": "Arabic", "text": "Notice"},
            headers={"X-User-Api-Key": "bad-key"},
        )
        self.assertEqual(status_403, 502)
        self.assertEqual(body_403["code"], "UPSTREAM_AUTH")

    def test_serverless_platform_adapters_present(self) -> None:
        expected_files = [
            "shared/prompt.js",
            "shared/analyze-core.js",
            "api/analyze.js",
            "api/health.js",
            "vercel.json",
            "functions/api/analyze.js",
            "functions/api/health.js",
            "netlify/functions/analyze.js",
            "netlify/functions/health.js",
            "netlify.toml",
            "README.md",
        ]
        for rel in expected_files:
            self.assertTrue((ROOT_DIR / rel).is_file(), f"Missing {rel}")


if __name__ == "__main__":
    unittest.main()
