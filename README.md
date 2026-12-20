# DocBridge — Document Translator & Plain-Language Guide for Migrants

DocBridge helps newcomers and migrants understand letters, forms, bills, and notices in any language. It supports **two modes** in one app:

1. **Cloud AI Mode (Default — Serverless Free Tier):** Uploads text, photos (`JPG`/`PNG`/`WEBP`), or `PDF` files to a stateless `/api/analyze` serverless function powered by the Gemini API free tier. Returns:
   - **Importance & Urgency Score** (`critical`, `important`, `routine`, `promotional` + 1–10 score and why)
   - **Key Deadlines & Amounts Due**
   - **Plain-Language Summary & Action Steps**
   - **Glossary of Unclear Terms** (explaining legal, immigration, tax, housing, and medical jargon)
   - **Full Translation** of the whole document into the user's chosen language (with RTL support, Read Aloud, Copy, and a **Download translated document** button that saves it as a `.txt` file in that language). Country-specific terms that do not translate (e.g. a U.S. **W-2**, **IRS**, **USCIS**) stay as written, are highlighted in the translation, and can be tapped/clicked to see a plain-language definition in the user's language. Copy and Download always stay plain text.
2. **100% Private Browser-Only Mode (Optional — Zero Server Calls):** Processes everything locally inside the user's browser:
   - Local PDF text extraction (`pdfjs-dist`) and local image/scanned-PDF OCR (`Tesseract.js`)
   - Local WebGPU LLM (`@mlc-ai/web-llm`) on supported browsers, with a zero-download **Instant Offline Analyzer** fallback for urgency, deadlines, amounts, and common bureaucratic terms.

Nothing is saved in any database.

---

## Run Locally (No Node.js Required)

You only need Python 3 (or any static + serverless CLI like `vercel dev`, `wrangler pages dev`, or `netlify dev`).

```bash
cp .env.example .env
# Optional: add your free Google AI Studio key to .env as GEMINI_API_KEY=...
python3 server.py
```

Then open [http://127.0.0.1:8787](http://127.0.0.1:8787).

> Even without `GEMINI_API_KEY` in `.env`, you can test the app immediately using **100% Private Browser-Only Mode** or by pasting a free key in **API Key Settings** in the browser.

---

## Deploy Online for Free

Get a free API key from [Google AI Studio](https://aistudio.google.com/) ([step-by-step guide: How to get a Gemini API key](https://www.how2shout.com/how-to/how-to-get-google-gemini-api-key.html)) and set it as an environment variable named `GEMINI_API_KEY` on any of these free hosting platforms:

### Option A: Vercel (Free Tier)
1. Push this folder to GitHub (or install Vercel CLI and run `vercel`).
2. In Project Settings → Environment Variables, add `GEMINI_API_KEY`.
3. `vercel.json`, `api/analyze.js`, and `api/health.js` are already configured.

### Option B: Cloudflare Pages + Functions (Free Tier)
1. Connect the repo in Cloudflare Pages with build output directory `public` (no build command needed).
2. In Settings → Environment variables, add `GEMINI_API_KEY`.
3. `functions/api/analyze.js` and `functions/api/health.js` are automatically detected.

### Option C: Netlify (Free Tier)
1. Connect the repo in Netlify (`netlify.toml` publishes `public` and routes `/api/*` to `netlify/functions/*`).
2. Add `GEMINI_API_KEY` in Site Configuration → Environment variables.

---

## Run Automated Tests

```bash
python3 -m unittest discover -s tests -v
```
