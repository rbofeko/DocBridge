// Pure helpers for clickable glossary terms in the translated document.
// Kept DOM-free so they can be unit-tested with `node --test`.

export const MAX_GLOSSARY_TERMS = 12;

// Placeholder the Instant Offline engine puts in translatedTerm; never a
// real phrase from the translation, so it must never be highlighted.
const PLACEHOLDER_TRANSLATIONS = new Set(['local glossary match']);

/**
 * Normalize a glossary list coming from Cloud AI, the local WebGPU model, or
 * the offline engine. Accepts both the current field names
 * ({originalTerm, translatedTerm, explanation}) and the shorter aliases
 * ({term, definition}). Missing/invalid input degrades to an empty list.
 */
export function normalizeGlossary(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const result = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const originalTerm = String(entry.originalTerm || entry.term || '').trim().slice(0, 120);
    let translatedTerm = String(entry.translatedTerm || '').trim().slice(0, 120);
    const explanation = String(entry.explanation || entry.definition || '').trim().slice(0, 1000);
    if (!originalTerm || !explanation) continue;
    if (PLACEHOLDER_TRANSLATIONS.has(translatedTerm.toLowerCase())) translatedTerm = '';
    const key = originalTerm.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ originalTerm, translatedTerm, explanation });
    if (result.length >= MAX_GLOSSARY_TERMS) break;
  }
  return result;
}

/**
 * The surface forms of a glossary entry that may appear in the translated
 * document: the original term (kept verbatim when it does not translate,
 * e.g. "W-2"), the translated term, and each side of "A / B" style terms
 * used by the offline glossary (e.g. "Form I-797C / Notice of Action").
 */
export function glossaryForms(entry) {
  const forms = [];
  const add = (value) => {
    const form = String(value || '').trim();
    if (form.length < 2) return;
    if (!forms.some((f) => f.toLowerCase() === form.toLowerCase())) forms.push(form);
  };
  add(entry.originalTerm);
  add(entry.translatedTerm);
  for (const part of String(entry.originalTerm || '').split('/')) add(part);
  for (const part of String(entry.translatedTerm || '').split('/')) add(part);
  return forms;
}

const WORD_CHAR = /[\p{L}\p{N}_]/u;
const NO_BOUNDARY_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

// A match must not be glued inside a larger word ("IRS" inside "first"),
// but scripts written without spaces (Chinese, Japanese, Korean) have no
// word boundaries to check, so matches there are always allowed.
function hasWordBoundaries(text, start, end, form) {
  const first = form[0];
  const last = form[form.length - 1];
  if (WORD_CHAR.test(first) && !NO_BOUNDARY_SCRIPT.test(first) && start > 0) {
    if (WORD_CHAR.test(text[start - 1])) return false;
  }
  if (WORD_CHAR.test(last) && !NO_BOUNDARY_SCRIPT.test(last) && end < text.length) {
    if (WORD_CHAR.test(text[end])) return false;
  }
  return true;
}

/**
 * Split `text` into segments. Plain segments are { text }; highlighted
 * segments are { text, glossaryIndex } where glossaryIndex points into the
 * normalized glossary array. Concatenating every segment's text reproduces
 * the input exactly, so copy/download stay plain text.
 */
export function segmentTextByGlossary(text, glossary) {
  const source = String(text || '');
  const entries = normalizeGlossary(glossary);
  if (!source || entries.length === 0) {
    return source ? [{ text: source }] : [];
  }

  // Longest forms first so "Notice of Action" wins over "Notice".
  const forms = [];
  entries.forEach((entry, glossaryIndex) => {
    for (const form of glossaryForms(entry)) {
      forms.push({ form, lower: form.toLowerCase(), glossaryIndex });
    }
  });
  forms.sort((a, b) => b.form.length - a.form.length);

  const lowerSource = source.toLowerCase();
  // A few characters change length when lowercased (e.g. "İ"); indexes would
  // no longer line up, so fall back to plain text rather than mis-highlight.
  if (lowerSource.length !== source.length) return [{ text: source }];
  const matches = [];
  for (const { form, lower, glossaryIndex } of forms) {
    let from = 0;
    while (from < source.length) {
      const start = lowerSource.indexOf(lower, from);
      if (start === -1) break;
      const end = start + form.length;
      from = start + 1;
      if (!hasWordBoundaries(source, start, end, form)) continue;
      if (matches.some((m) => start < m.end && end > m.start)) continue;
      matches.push({ start, end, glossaryIndex });
    }
  }
  if (matches.length === 0) return [{ text: source }];

  matches.sort((a, b) => a.start - b.start);
  const segments = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start > cursor) segments.push({ text: source.slice(cursor, match.start) });
    segments.push({ text: source.slice(match.start, match.end), glossaryIndex: match.glossaryIndex });
    cursor = match.end;
  }
  if (cursor < source.length) segments.push({ text: source.slice(cursor) });
  return segments;
}
