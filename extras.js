// DocBridge extras: privacy redaction, deadline calendar files, scam
// heuristics, and a dependency-free PDF writer. Pure helpers are exported
// so they can be unit-tested in Node; browser-only code is guarded.

// --- Privacy redaction -------------------------------------------------
// Hide obvious high-risk identifiers in pasted text before it is sent for
// analysis. Deliberately narrow: case/receipt numbers people may need in a
// reply are left alone.
const REDACTION_RULES = [
  {
    label: 'Social Security number',
    // 123-45-6789 or 123 45 6789 (not bare 9 digits: too many false hits)
    pattern: /\b\d{3}[- ]\d{2}[- ]\d{4}\b/g,
    replacement: '[SSN hidden]',
  },
  {
    label: 'A-number',
    // A123456789 / A-123-456-789 / A 123 456 78
    pattern: /\bA[-\s]?\d{3}[-\s]?\d{3}[-\s]?\d{2,3}\b/gi,
    replacement: '[A-number hidden]',
  },
  {
    label: 'card number',
    // 16-digit card numbers in 4-4-4-4 groups
    pattern: /\b(?:\d{4}[- ]){3}\d{4}\b/g,
    replacement: '[card number hidden]',
  },
  {
    label: 'bank account number',
    // Only when explicitly labelled, to avoid hiding amounts/dates.
    pattern: /\b(account|acct|routing)(?:\s*(?:no\.?|number|#))?\s*[:#]?\s*\d{6,17}\b/gi,
    replacement: '$1 [hidden]',
  },
];

export function redactSensitiveText(text) {
  let result = String(text || '');
  const found = [];
  for (const rule of REDACTION_RULES) {
    let count = 0;
    result = result.replace(rule.pattern, (...args) => {
      count += 1;
      return rule.replacement.replace('$1', args[1] || '');
    });
    if (count > 0) found.push({ label: rule.label, count });
  }
  return { text: result, found };
}

// --- Scam heuristics (client-side fallback / offline mode) -------------
export function detectScamSignals(text) {
  const lower = String(text || '').toLowerCase();
  const signals = [];
  if (/gift card|wire transfer|bitcoin|cryptocurrency|zelle|cash app|venmo/.test(lower)) {
    signals.push('asks for payment by gift card, wire, or crypto');
  }
  if (/arrest|deport(ed|ation)? (today|immediately)|police (are|is) coming|warrant/.test(lower) &&
      /call (now|immediately|this number)|pay (now|immediately)/.test(lower)) {
    signals.push('threatens arrest/deportation unless you call or pay right away');
  }
  if (/(irs|uscis|social security administration|ssa|ice)\b/.test(lower) &&
      /pay (now|immediately|today)|gift card|wire/.test(lower)) {
    signals.push('claims to be a government agency demanding immediate payment');
  }
  if (/do not tell anyone|keep this secret|do not hang up|stay on the phone/.test(lower)) {
    signals.push('tells you to keep it secret or stay on the phone');
  }
  return signals;
}

// --- Deadline dates + .ics calendar files ------------------------------
const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

// Parse a deadline into a Date (local, 9am) or null. Accepts ISO dates
// from the AI (preferred), "January 15, 2027", "15 January 2027",
// and numeric 01/15/2027 (US) / 15.01.2027 (EU dotted).
export function parseDeadlineDate(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;

  let m = raw.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return makeDate(+m[1], +m[2] - 1, +m[3]);

  m = raw.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i);
  if (m) return makeDate(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);

  m = raw.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?,?\s+(\d{4})\b/i);
  if (m) return makeDate(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);

  m = raw.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/); // EU dotted d.m.yyyy
  if (m) return makeDate(+m[3], +m[2] - 1, +m[1]);

  m = raw.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/); // US m/d/yyyy
  if (m) {
    const a = +m[1];
    const b = +m[2];
    if (a > 12 && b <= 12) return makeDate(+m[3], b - 1, a); // d/m/yyyy
    return makeDate(+m[3], a - 1, b);
  }
  return null;
}

function makeDate(year, monthIndex, day) {
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  const date = new Date(year, monthIndex, day, 9, 0, 0);
  // Reject overflow like Feb 31 rolling into March.
  if (date.getFullYear() !== year || date.getMonth() !== monthIndex || date.getDate() !== day) {
    return null;
  }
  return date;
}

function icsEscape(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function icsDateTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `T${pad(date.getHours())}${pad(date.getMinutes())}00`
  );
}

// Build an .ics file with a 1-day-before and a same-morning reminder.
export function buildIcs({ title, description, date, uid }) {
  const end = new Date(date.getTime() + 60 * 60 * 1000);
  const stamp = icsDateTime(new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DocBridge//usedocbridge.com//EN',
    'BEGIN:VEVENT',
    `UID:${uid || `docbridge-${date.getTime()}@usedocbridge.com`}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${icsDateTime(date)}`,
    `DTEND:${icsDateTime(end)}`,
    `SUMMARY:${icsEscape(title)}`,
    `DESCRIPTION:${icsEscape(description)}`,
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(title)}`,
    'END:VALARM',
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.join('\r\n') + '\r\n';
}

// --- PDF download -------------------------------------------------------
// Render the translation to canvas pages (so every language/script prints
// correctly) and wrap the JPEG pages in a minimal PDF. No libraries, no
// network, works offline.
export function buildPdfFromJpegPages(pages) {
  // pages: [{ jpegBytes: Uint8Array, width, height }]
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [];
  let length = 0;
  const push = (data) => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const startObject = (num) => {
    offsets[num] = length;
    push(`${num} 0 obj\n`);
  };

  push('%PDF-1.4\n');
  const pageCount = pages.length;
  const kids = pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ');

  startObject(1);
  push('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  startObject(2);
  push(`<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>\nendobj\n`);
  startObject(3);
  push('<< /Producer (DocBridge) >>\nendobj\n');

  pages.forEach((page, i) => {
    const pageObj = 4 + i * 3;
    const contentObj = pageObj + 1;
    const imageObj = pageObj + 2;
    // A4 at 72dpi = 595x842 pt; image fills the page.
    startObject(pageObj);
    push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ` +
        `/Resources << /XObject << /Im${i} ${imageObj} 0 R >> >> ` +
        `/Contents ${contentObj} 0 R >>\nendobj\n`
    );
    const content = `q 595 0 0 842 0 0 cm /Im${i} Do Q\n`;
    startObject(contentObj);
    push(`<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);
    startObject(imageObj);
    push(
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode ` +
        `/Length ${page.jpegBytes.length} >>\nstream\n`
    );
    push(page.jpegBytes);
    push('\nendstream\nendobj\n');
  });

  const xrefStart = length;
  const totalObjects = 3 + pageCount * 3 + 1;
  push(`xref\n0 ${totalObjects}\n`);
  push('0000000000 65535 f \n');
  for (let num = 1; num < totalObjects; num += 1) {
    push(`${String(offsets[num]).padStart(10, '0')} 00000 n \n`);
  }
  push(`trailer\n<< /Size ${totalObjects} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

function wrapLines(ctx, text, maxWidth) {
  const lines = [];
  for (const paragraph of String(text || '').split('\n')) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !line) {
        line = candidate;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

// Browser-only: turn title + body text into PDF bytes.
export async function renderTextPdf({ title, subtitle, body }) {
  const W = 1240; // A4 @150dpi
  const H = 1754;
  const margin = 110;
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = '34px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const bodyLines = wrapLines(measure, body, W - margin * 2);

  const pages = [];
  const lineHeight = 50;
  const headerLines = [title, subtitle].filter(Boolean);
  let index = 0;
  let firstPage = true;
  while (firstPage || index < bodyLines.length) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#111827';
    ctx.textBaseline = 'top';
    let y = margin;
    if (firstPage) {
      ctx.font = 'bold 52px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      for (const line of wrapLines(ctx, headerLines[0] || '', W - margin * 2)) {
        ctx.fillText(line, margin, y);
        y += 66;
      }
      if (headerLines[1]) {
        ctx.font = '32px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
        ctx.fillStyle = '#4b5563';
        ctx.fillText(headerLines[1], margin, y);
        y += 54;
      }
      ctx.fillStyle = '#111827';
      y += 26;
    }
    ctx.font = '34px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    while (index < bodyLines.length && y + lineHeight <= H - margin) {
      ctx.fillText(bodyLines[index], margin, y);
      y += lineHeight;
      index += 1;
    }
    ctx.font = '26px system-ui, sans-serif';
    ctx.fillStyle = '#6b7280';
    ctx.fillText('Translated with DocBridge — usedocbridge.com', margin, H - 70);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    const jpegBytes = new Uint8Array(await blob.arrayBuffer());
    pages.push({ jpegBytes, width: W, height: H });
    firstPage = false;
    if (pages.length >= 30) break; // safety cap
  }
  return buildPdfFromJpegPages(pages);
}
