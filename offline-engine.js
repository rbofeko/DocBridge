import { detectScamSignals } from './extras.js';
const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js';
const PDFJS_CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs';
const PDFJS_WORKER_CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs';
const WEBLLM_CDN = 'https://esm.run/@mlc-ai/web-llm';
const DEFAULT_LOCAL_MODEL = 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC';

let cachedWebLlmEngine = null;

const BUILTIN_GLOSSARY = [
  {
    pattern: /\bw-?2\b/i,
    term: 'W-2',
    explanation:
      'A U.S. tax form your employer sends you every year (usually in January) showing how much you earned and how much tax was already taken out of your pay. You need it to file your yearly U.S. tax return. Many countries have no equivalent form.',
  },
  {
    pattern: /\birs\b|internal revenue service/i,
    term: 'IRS',
    explanation:
      'The Internal Revenue Service: the U.S. government tax agency. It collects federal taxes and sends letters about tax returns, refunds, or money owed.',
  },
  {
    pattern: /\buscis\b/i,
    term: 'USCIS',
    explanation:
      'U.S. Citizenship and Immigration Services: the U.S. government agency that handles immigration applications such as green cards, work permits, and citizenship.',
  },
  {
    pattern: /\b(i-797c?|notice of action)\b/i,
    term: 'Form I-797C / Notice of Action',
    explanation:
      'An official U.S. immigration (USCIS) update letter. It may confirm an application, request missing documents, or schedule an appointment.',
  },
  {
    pattern: /\b(biometrics|asc appointment)\b/i,
    term: 'Biometrics / ASC Appointment',
    explanation:
      'An official appointment to take your fingerprints, photo, and signature for an immigration application. Missing it can cancel your case.',
  },
  {
    pattern: /\b(notice to (pay rent or )?quit|unlawful detainer|eviction)\b/i,
    term: 'Notice to Quit / Unlawful Detainer',
    explanation:
      'A formal warning from a landlord that you must pay overdue rent or fix a lease issue by a deadline, or they may file an eviction case in court.',
  },
  {
    pattern: /\b(explanation of benefits|eob)\b/i,
    term: 'Explanation of Benefits (EOB)',
    explanation:
      'A statement from health insurance showing what the doctor charged, what insurance paid, and what you might owe.',
  },
  {
    pattern: /\b(deductible|co-?pay)\b/i,
    term: 'Deductible / Co-pay',
    explanation:
      'The portion of a medical bill that the patient must pay out of pocket before or alongside insurance coverage.',
  },
  {
    pattern: /\b(collections|collection agency)\b/i,
    term: 'Collections',
    explanation:
      'When an unpaid bill is handed over to a debt collector, which can add fees and hurt your credit score.',
  },
  {
    pattern: /\b(apostille|notarized)\b/i,
    term: 'Apostille / Notarized',
    explanation:
      'Official government or notary certification proving that a document or signature is genuine for use in another country.',
  },
  {
    pattern: /\b(steuerliche identifikationsnummer|finanzamt|verspätungszuschlag)\b/i,
    term: 'Finanzamt / Verspätungszuschlag',
    explanation:
      'German Tax Office notice. "Verspätungszuschlag" means a late-filing fine if requested documents are not submitted by the deadline.',
  },
  {
    pattern: /\b(meldebestätigung|anmeldung)\b/i,
    term: 'Meldebestätigung / Anmeldung',
    explanation:
      'Official address registration certificate from the local German city office proving where you live.',
  },
  {
    pattern: /\b(mahnung|frist|fristgerecht)\b/i,
    term: 'Mahnung / Frist',
    explanation:
      'A formal payment or action reminder ("Mahnung") with a strict legal deadline ("Frist").',
  },
];

export async function detectBrowserCapabilities() {
  let hasWebGPU = false;
  if (typeof navigator !== 'undefined' && 'gpu' in navigator) {
    try {
      const adapter = await navigator.gpu.requestAdapter();
      hasWebGPU = Boolean(adapter);
    } catch {
      hasWebGPU = false;
    }
  }

  const hasChromePromptApi = Boolean(
    typeof self !== 'undefined' &&
      (self.LanguageModel || self.ai?.languageModel)
  );

  return { hasWebGPU, hasChromePromptApi };
}

async function runOcrOnImageSource(imageSource, ocrLang, onProgress) {
  onProgress?.('Loading offline OCR engine...', 'Downloading Tesseract OCR only once');
  const mod = await import(/* @vite-ignore */ TESSERACT_CDN);
  const Tesseract = mod.default || mod;

  const result = await Tesseract.recognize(imageSource, ocrLang || 'eng', {
    logger: (info) => {
      if (info?.status === 'recognizing text' && typeof info.progress === 'number') {
        const pct = Math.round(info.progress * 100);
        onProgress?.('Reading text from document locally...', `OCR progress: ${pct}%`);
      }
    },
  });

  return (result?.data?.text || '').trim();
}

async function extractTextFromPdfLocally(file, ocrLang, onProgress) {
  onProgress?.('Reading PDF locally...', 'Loading local PDF parser');
  const pdfjs = await import(/* @vite-ignore */ PDFJS_CDN);
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;

  const bytes = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const maxPages = Math.min(doc.numPages, 5);
  let combinedText = '';

  for (let i = 1; i <= maxPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items.map((item) => item.str).join(' ').trim();
    if (pageText) {
      combinedText += (combinedText ? '\n\n' : '') + pageText;
    }
  }

  if (combinedText.trim().length >= 30) {
    return combinedText.trim();
  }

  // Scanned/image-only PDF: render first up to 2 pages to canvas and OCR locally.
  let ocrText = '';
  const ocrPages = Math.min(doc.numPages, 2);
  for (let i = 1; i <= ocrPages; i += 1) {
    onProgress?.(
      `Scanning PDF page ${i} of ${ocrPages} locally...`,
      'This PDF contains images rather than selectable text'
    );
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: 1.8 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    await page.render({ canvasContext: ctx, viewport }).promise;
    const pageOcr = await runOcrOnImageSource(canvas, ocrLang, onProgress);
    if (pageOcr) {
      ocrText += (ocrText ? '\n\n' : '') + pageOcr;
    }
  }
  return ocrText.trim();
}

export async function extractDocumentTextLocally({ file, text, ocrLang, onProgress }) {
  const pasted = (text || '').trim();
  if (!file) {
    return pasted;
  }

  let extracted = '';
  if (file.type === 'application/pdf') {
    extracted = await extractTextFromPdfLocally(file, ocrLang, onProgress);
  } else if (file.type.startsWith('image/')) {
    extracted = await runOcrOnImageSource(file, ocrLang, onProgress);
  }

  if (pasted && extracted) {
    return `${pasted}\n\n${extracted}`;
  }
  return extracted || pasted;
}

function buildOfflinePrompt({ text, targetLanguage, hostCountry }) {
  return `You are a helpful document assistant for migrants.
Analyze this document and respond ONLY with a valid JSON object matching these exact keys:
{
  "detectedLanguage": "string",
  "documentType": "string in ${targetLanguage}",
  "importanceLevel": "critical | important | routine | promotional",
  "importanceScore": 1-10,
  "importanceReason": "1-2 sentences in ${targetLanguage}",
  "summary": "2-4 simple sentences in ${targetLanguage}",
  "deadlines": [{"date": "string", "description": "string in ${targetLanguage}", "isoDate": "YYYY-MM-DD or empty"}],
  "amountsDue": [{"amount": "string", "description": "string in ${targetLanguage}"}],
  "actionSteps": ["step 1 in ${targetLanguage}"],
  "glossary": [{"originalTerm": "exact term as written in the document, e.g. W-2", "translatedTerm": "exact wording used for it in fullTranslation (keep the original if it does not translate)", "explanation": "plain definition in ${targetLanguage} for someone new to that country: what it is, who issues it, why it matters"}],
  "replyDraft": "short polite reply in English with [Your Full Name] placeholders, or empty string if no reply is needed",
  "replyDraftTranslation": "translation of replyDraft into ${targetLanguage}, or empty string",
  "scamWarning": "warning in ${targetLanguage} if the document shows scam signs (gift-card/wire payment demands, arrest threats by phone, fake IRS/USCIS payment demands), else empty string",
  "fullTranslation": "complete translation of the ENTIRE document into ${targetLanguage}, every heading/paragraph/list item in order, preserving line breaks, names, dates, amounts and reference numbers; keep country-specific form/agency names with no equivalent (e.g. W-2, IRS, USCIS) exactly as written; do not summarize or omit anything"
Glossary rules: at most 12 terms, only country/system-specific terms that actually appear in the document (forms, agencies, programs, legal/financial/medical terms).
}
Host country context: ${hostCountry || 'Unknown'}.
Document:
${text.slice(0, 6000)}`;
}

function parseLooseJson(rawText) {
  const cleaned = String(rawText || '').trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : cleaned;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error('Model did not return JSON.');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

async function runWebLlm({ text, targetLanguage, hostCountry, onProgress }) {
  onProgress?.(
    'Loading local AI model in browser...',
    'First run downloads ~950 MB and caches it privately in your browser'
  );
  const webllm = await import(/* @vite-ignore */ WEBLLM_CDN);
  if (!cachedWebLlmEngine) {
    cachedWebLlmEngine = await webllm.CreateMLCEngine(DEFAULT_LOCAL_MODEL, {
      initProgressCallback: (report) => {
        if (report?.text) {
          onProgress?.('Preparing local WebGPU AI model...', report.text);
        }
      },
    });
  }

  onProgress?.('Translating & analyzing privately in browser...', DEFAULT_LOCAL_MODEL);
  const reply = await cachedWebLlmEngine.chat.completions.create({
    messages: [
      {
        role: 'user',
        content: buildOfflinePrompt({ text, targetLanguage, hostCountry }),
      },
    ],
    temperature: 0.2,
    max_tokens: 1800,
  });

  const content = reply?.choices?.[0]?.message?.content || '';
  const parsed = parseLooseJson(content);
  return {
    engineLabel: `Local WebGPU (${DEFAULT_LOCAL_MODEL})`,
    result: {
      ...parsed,
      extractedSourceText: text,
      confidenceNote:
        'Processed 100% locally on your device via WebGPU. Small local models can miss subtle legal nuances—verify critical documents.',
    },
  };
}

export function runHeuristicAnalysis({ text, targetLanguage }) {
  const lower = text.toLowerCase();
  const criticalHits = [
    'eviction',
    'notice to pay',
    'notice to quit',
    'unlawful detainer',
    'abandoned and denied',
    'deport',
    'removal',
    'court',
    'summons',
    'biometrics',
    'shutoff',
    'disconnect',
    'final notice',
    'verspätungszuschlag',
    'zwangsgeld',
  ].filter((kw) => lower.includes(kw));

  const importantHits = [
    'deadline',
    'due date',
    'payment due',
    'past due',
    'required',
    'appointment',
    'einreichen',
    'frist',
    'mahnung',
    'tax',
    'finanzamt',
    'uscis',
    'i-797',
  ].filter((kw) => lower.includes(kw));

  const promoHits = ['unsubscribe', 'special offer', 'limited time offer', 'pre-approved'].filter(
    (kw) => lower.includes(kw)
  );

  let importanceLevel = 'routine';
  let importanceScore = 3;
  let importanceReason =
    'No urgent legal, eviction, shutoff, or strict deadline keywords were matched locally.';

  if (criticalHits.length > 0) {
    importanceLevel = 'critical';
    importanceScore = 9;
    importanceReason = `Detected high-urgency terms (${criticalHits.slice(0, 4).join(', ')}). This likely requires prompt action before a deadline.`;
  } else if (importantHits.length > 0) {
    importanceLevel = 'important';
    importanceScore = 7;
    importanceReason = `Detected action or deadline indicators (${importantHits.slice(0, 4).join(', ')}). Review dates and required steps carefully.`;
  } else if (promoHits.length > 0) {
    importanceLevel = 'promotional';
    importanceScore = 1;
    importanceReason = 'This looks like marketing or an optional offer.';
  }

  const dateMatches = Array.from(
    new Set(
      text.match(
        /\b(?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi
      ) || []
    )
  ).slice(0, 6);

  const amountMatches = Array.from(
    new Set(text.match(/(?:[$€£]\s?\d[\d,]*(?:\.\d{2})?|\d[\d.,]*\s?(?:EUR|USD|GBP|CAD))/gi) || [])
  ).slice(0, 6);

  const glossary = BUILTIN_GLOSSARY.filter((entry) => entry.pattern.test(text)).map((entry) => ({
    originalTerm: entry.term,
    translatedTerm: 'Local glossary match',
    explanation: entry.explanation,
  }));

  return {
    engineLabel: 'Instant Offline Analyzer (Zero-Download)',
    result: {
      detectedLanguage: 'Auto-extracted locally',
      documentType:
        importanceLevel === 'critical'
          ? 'High-Priority Notice'
          : importanceLevel === 'important'
          ? 'Action / Billing Document'
          : 'General Document',
      importanceLevel,
      importanceScore,
      importanceReason,
      summary:
        importanceLevel === 'critical'
          ? 'Offline keyword check flagged this document as urgent. Check every date and amount below, and use Cloud AI or a WebGPU-capable browser for a full translation into ' +
            targetLanguage +
            '.'
          : 'Offline analyzer extracted dates, amounts, and common bureaucratic terms locally without sending anything over the network.',
      deadlines: dateMatches.map((d) => ({
        date: d,
        description: 'Date mentioned in the document (verify context in text below)',
      })),
      amountsDue: amountMatches.map((a) => ({
        amount: a,
        description: 'Monetary amount found in the document',
      })),
      actionSteps: [
        'Check all dates and monetary amounts listed above.',
        'Review any matched terms in the glossary below.',
        `For a full natural translation into ${targetLanguage}, enable WebGPU local AI (on a supported device) or switch to Cloud AI Mode.`,
      ],
      glossary,
      replyDraft: '',
      replyDraftTranslation: '',
      scamWarning: detectScamSignals(text).length
        ? 'Warning: this document shows possible scam signs (' +
          detectScamSignals(text).join('; ') +
          '). Real government agencies do not demand payment by gift card or wire transfer and do not threaten arrest by phone. Do not pay or call numbers in the letter; verify through the agency official website or number.'
        : '',
      extractedSourceText: text,
      translationAvailable: false,
      fullTranslation:
        `[Instant Offline Analyzer Note]\nFull neural translation into "${targetLanguage}" requires either WebGPU Local AI (in Browser-Only Mode on a WebGPU-supported browser) or Cloud AI Mode.\n\nExtracted document text:\n\n${text}`,
      confidenceNote:
        'Analyzed 100% locally with the zero-download heuristic engine (no data left your device). Full translation was not run because WebGPU LLM was skipped or unavailable.',
    },
  };
}

export async function analyzeDocumentOffline({
  file,
  text,
  targetLanguage,
  hostCountry,
  ocrLang,
  strategy,
  onProgress,
}) {
  const extractedText = await extractDocumentTextLocally({
    file,
    text,
    ocrLang,
    onProgress,
  });

  if (!extractedText) {
    throw new Error(
      'Could not read any text from that file locally. Try a clearer photo or switch to Cloud AI Mode.'
    );
  }

  const caps = await detectBrowserCapabilities();

  if (strategy === 'webgpu' || (strategy === 'auto' && caps.hasWebGPU)) {
    try {
      const output = await runWebLlm({
        text: extractedText,
        targetLanguage,
        hostCountry,
        onProgress,
      });
      return { mode: 'offline', ...output };
    } catch (err) {
      if (strategy === 'webgpu') {
        throw new Error(
          `Local WebGPU AI failed (${err?.message || 'unsupported browser/GPU'}). Switch engine to "Auto" or "Instant Offline Analyzer", or use Cloud AI Mode.`
        );
      }
    }
  }

  onProgress?.('Running instant local document check...', 'Zero data sent to any server');
  const heuristic = runHeuristicAnalysis({
    text: extractedText,
    targetLanguage,
  });
  return { mode: 'offline', ...heuristic };
}
