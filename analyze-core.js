import promptConfig from './prompt.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

const VALID_IMPORTANCE = new Set(['critical', 'important', 'routine', 'promotional']);

export class HttpError extends Error {
  constructor(status, message, code = 'BAD_REQUEST') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function buildUserPrompt({ targetLanguage, hostCountry, text }) {
  const countryContext = hostCountry
    ? `The user currently lives in or received this document from: ${hostCountry}. Explain any country-specific agencies, forms, or legal/medical terms accordingly.`
    : 'Identify any country-specific agencies, forms, or legal/medical terms from context and explain them simply.';

  return [
    `Target language for all explanations, summary, glossary, action steps, and full translation: ${targetLanguage}.`,
    countryContext,
    'Analyze the provided document carefully. Return valid JSON matching the required schema.',
    'For the glossary, list up to 12 country/system-specific terms that actually appear in the document (forms, agencies, programs, legal/financial/medical terms like W-2, IRS, USCIS, EOB, deductible). Keep untranslatable terms exactly as written inside fullTranslation, set translatedTerm to the exact wording used there, and explain each term in plain target language for someone new to that country.',
    text ? `\n--- DOCUMENT TEXT ---\n${text}\n--- END DOCUMENT TEXT ---` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function validateAnalyzeInput(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new HttpError(400, 'Request body must be a JSON object.');
  }

  const targetLanguage = String(payload.targetLanguage || '').trim();
  if (!targetLanguage || targetLanguage.length > 80) {
    throw new HttpError(400, 'Please choose a valid target language.');
  }

  const hostCountry = String(payload.hostCountry || '').trim().slice(0, 80);
  const text = typeof payload.text === 'string' ? payload.text.trim() : '';
  const file = payload.file && typeof payload.file === 'object' ? payload.file : null;

  if (!text && !file) {
    throw new HttpError(400, 'Please provide document text, a photo, or a PDF.');
  }

  if (text.length > promptConfig.maxTextChars) {
    throw new HttpError(
      413,
      `Text is too long (${text.length} characters). Maximum allowed is ${promptConfig.maxTextChars}.`
    );
  }

  let normalizedFile = null;
  if (file) {
    const mimeType = String(file.mimeType || '').toLowerCase().trim();
    const base64Data = String(file.data || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new HttpError(
        400,
        `Unsupported file type "${mimeType}". Use JPG, PNG, WEBP, or PDF.`
      );
    }
    if (!base64Data) {
      throw new HttpError(400, 'Uploaded file data is empty.');
    }
    const approxBytes = Math.floor((base64Data.length * 3) / 4);
    if (approxBytes > promptConfig.maxFileBytes) {
      throw new HttpError(413, 'Uploaded file is too large (max ~5 MB).');
    }
    normalizedFile = { mimeType, data: base64Data };
  }

  return { targetLanguage, hostCountry, text, file: normalizedFile };
}

// Cap, dedupe, and tolerate alias field names ({term, definition}) or a
// missing glossary field so older/partial AI responses still parse cleanly.
export function normalizeGlossary(rawGlossary) {
  if (!Array.isArray(rawGlossary)) return [];
  const seen = new Set();
  const result = [];
  for (const g of rawGlossary) {
    if (!g || typeof g !== 'object') continue;
    const originalTerm = String(g.originalTerm || g.term || '').trim().slice(0, 120);
    const translatedTerm = String(g.translatedTerm || '').trim().slice(0, 120);
    const explanation = String(g.explanation || g.definition || '').trim().slice(0, 1000);
    if (!originalTerm || !explanation) continue;
    const key = originalTerm.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ originalTerm, translatedTerm, explanation });
    if (result.length >= 12) break;
  }
  return result;
}

export function normalizeAnalysisResult(raw, fallbackSourceText = '') {
  const level = VALID_IMPORTANCE.has(raw?.importanceLevel)
    ? raw.importanceLevel
    : 'important';
  const rawScore = Number(raw?.importanceScore);
  const importanceScore = Number.isFinite(rawScore)
    ? Math.max(1, Math.min(10, Math.round(rawScore)))
    : 5;

  const normalizePairList = (arr, primaryKey) =>
    Array.isArray(arr)
      ? arr
          .filter((item) => item && typeof item === 'object')
          .map((item) => ({
            [primaryKey]: String(item[primaryKey] || '').trim(),
            description: String(item.description || '').trim(),
            ...(primaryKey === 'date'
              ? { isoDate: /^\d{4}-\d{2}-\d{2}$/.test(String(item.isoDate || '').trim()) ? String(item.isoDate).trim() : '' }
              : {}),
          }))
          .filter((item) => item[primaryKey] || item.description)
      : [];

  return {
    detectedLanguage: String(raw?.detectedLanguage || 'Unknown').trim(),
    documentType: String(raw?.documentType || 'Document').trim(),
    importanceLevel: level,
    importanceScore,
    importanceReason: String(raw?.importanceReason || '').trim(),
    summary: String(raw?.summary || '').trim(),
    deadlines: normalizePairList(raw?.deadlines, 'date'),
    amountsDue: normalizePairList(raw?.amountsDue, 'amount'),
    actionSteps: Array.isArray(raw?.actionSteps)
      ? raw.actionSteps.map((s) => String(s || '').trim()).filter(Boolean)
      : [],
    glossary: normalizeGlossary(raw?.glossary),
    extractedSourceText: String(raw?.extractedSourceText || fallbackSourceText || '').trim(),
    fullTranslation: String(raw?.fullTranslation || '').trim(),
    replyDraft: String(raw?.replyDraft || '').trim().slice(0, 4000),
    replyDraftTranslation: String(raw?.replyDraftTranslation || '').trim().slice(0, 4000),
    scamWarning: String(raw?.scamWarning || '').trim().slice(0, 2000),
    confidenceNote: String(raw?.confidenceNote || '').trim(),
  };
}

export async function analyzeDocument({ payload, apiKey, model, fetchImpl = fetch }) {
  if (!apiKey) {
    throw new HttpError(
      503,
      'Cloud AI is not configured on this server yet (missing GEMINI_API_KEY). You can still switch to "100% Private Browser-Only Mode" or paste your own Gemini API key in Settings.',
      'MISSING_API_KEY'
    );
  }

  const validated = validateAnalyzeInput(payload);
  const chosenModel = (model || promptConfig.defaultModel).trim();
  const parts = [{ text: buildUserPrompt(validated) }];

  if (validated.file) {
    parts.push({
      inlineData: {
        mimeType: validated.file.mimeType,
        data: validated.file.data,
      },
    });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    chosenModel
  )}:generateContent`;

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: promptConfig.systemInstruction }],
      },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: promptConfig.responseSchema,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    if (response.status === 429) {
      throw new HttpError(
        429,
        'The free Cloud AI rate limit was reached. Please wait a moment and try again, or switch to Browser-Only Mode.',
        'RATE_LIMITED'
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new HttpError(
        502,
        'Cloud AI key was rejected or lacks access to this model. Check GEMINI_API_KEY / GEMINI_MODEL.',
        'UPSTREAM_AUTH'
      );
    }
    throw new HttpError(
      502,
      `Cloud AI returned status ${response.status}. ${errText.slice(0, 220)}`,
      'UPSTREAM_ERROR'
    );
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new HttpError(502, 'Cloud AI returned an empty response.', 'EMPTY_RESPONSE');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new HttpError(502, 'Cloud AI returned invalid JSON.', 'INVALID_JSON');
  }

  return {
    mode: 'cloud',
    model: chosenModel,
    result: normalizeAnalysisResult(parsed, validated.text),
  };
}

export function getHealthPayload({ hasServerKey, model }) {
  return {
    ok: true,
    cloudConfigured: Boolean(hasServerKey),
    model: (model || promptConfig.defaultModel).trim(),
  };
}
