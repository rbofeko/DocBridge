import { SAMPLE_DOCUMENTS } from './samples.js';
import {
  analyzeDocumentOffline,
  detectBrowserCapabilities,
} from './offline-engine.js';
import { UI_LANGUAGES, UI_TRANSLATIONS } from './i18n.js';
import { normalizeGlossary, segmentTextByGlossary } from './glossary-highlight.js';
import {
  redactSensitiveText,
  detectScamSignals,
  parseDeadlineDate,
  buildIcs,
  renderTextPdf,
} from './extras.js';

const STORAGE_KEY_UI_LANG = 'docbridge_ui_lang';
const MAX_PAGES = 10;
const RTL_LANGUAGES = new Set(['arabic', 'urdu', 'persian (farsi)', 'persian', 'farsi', 'hebrew']);

const els = {
  languageModal: document.getElementById('languageModal'),
  closeLangModalBtn: document.getElementById('closeLangModalBtn'),
  openLangModalBtn: document.getElementById('openLangModalBtn'),
  currentUiLangLabel: document.getElementById('currentUiLangLabel'),
  langGrid: document.getElementById('langGrid'),
  modalOtherLangInput: document.getElementById('modalOtherLangInput'),
  modalOtherLangBtn: document.getElementById('modalOtherLangBtn'),
  targetLanguage: document.getElementById('targetLanguage'),
  customLanguageInput: document.getElementById('customLanguageInput'),
  hostCountry: document.getElementById('hostCountry'),
  modeCloudBtn: document.getElementById('modeCloudBtn'),
  modeOfflineBtn: document.getElementById('modeOfflineBtn'),
  cloudStatusBar: document.getElementById('cloudStatusBar'),
  cloudStatusText: document.getElementById('cloudStatusText'),
  offlinePanel: document.getElementById('offlinePanel'),
  ocrLangSelect: document.getElementById('ocrLangSelect'),
  browserCapabilityText: document.getElementById('browserCapabilityText'),
  dropZone: document.getElementById('dropZone'),
  fileInput: document.getElementById('fileInput'),
  chooseFileBtn: document.getElementById('chooseFileBtn'),
  cameraInput: document.getElementById('cameraInput'),
  takePhotoBtn: document.getElementById('takePhotoBtn'),
  redactionNotice: document.getElementById('redactionNotice'),
  filePreviewList: document.getElementById('filePreviewList'),
  pagePager: document.getElementById('pagePager'),
  prevPageBtn: document.getElementById('prevPageBtn'),
  nextPageBtn: document.getElementById('nextPageBtn'),
  pagePagerLabel: document.getElementById('pagePagerLabel'),
  pageErrorNotice: document.getElementById('pageErrorNotice'),
  analyzeBtn: document.getElementById('analyzeBtn'),
  resetAllBtn: document.getElementById('resetAllBtn'),
  progressBox: document.getElementById('progressBox'),
  progressTitle: document.getElementById('progressTitle'),
  progressDetail: document.getElementById('progressDetail'),
  errorBox: document.getElementById('errorBox'),
  emptyResults: document.getElementById('emptyResults'),
  resultsContent: document.getElementById('resultsContent'),
  importanceBanner: document.getElementById('importanceBanner'),
  importanceBadge: document.getElementById('importanceBadge'),
  importanceScore: document.getElementById('importanceScore'),
  docTypePill: document.getElementById('docTypePill'),
  detectedLangPill: document.getElementById('detectedLangPill'),
  engineUsedPill: document.getElementById('engineUsedPill'),
  importanceReason: document.getElementById('importanceReason'),
  confidenceNote: document.getElementById('confidenceNote'),
  scamWarningBox: document.getElementById('scamWarningBox'),
  scamWarningText: document.getElementById('scamWarningText'),
  replyBlock: document.getElementById('replyBlock'),
  replyDraftText: document.getElementById('replyDraftText'),
  replyTranslationWrap: document.getElementById('replyTranslationWrap'),
  replyDraftTranslationText: document.getElementById('replyDraftTranslationText'),
  copyReplyBtn: document.getElementById('copyReplyBtn'),
  highlightsGrid: document.getElementById('highlightsGrid'),
  deadlinesBox: document.getElementById('deadlinesBox'),
  deadlinesList: document.getElementById('deadlinesList'),
  amountsBox: document.getElementById('amountsBox'),
  amountsList: document.getElementById('amountsList'),
  summaryText: document.getElementById('summaryText'),
  speakSummaryBtn: document.getElementById('speakSummaryBtn'),
  actionStepsBlock: document.getElementById('actionStepsBlock'),
  actionStepsList: document.getElementById('actionStepsList'),
  glossaryBlock: document.getElementById('glossaryBlock'),
  glossaryList: document.getElementById('glossaryList'),
  toggleSourceBtn: document.getElementById('toggleSourceBtn'),
  copyTranslationBtn: document.getElementById('copyTranslationBtn'),
  downloadTranslationBtn: document.getElementById('downloadTranslationBtn'),
  downloadPdfBtn: document.getElementById('downloadPdfBtn'),
  speakTranslationBtn: document.getElementById('speakTranslationBtn'),
  fullTranslationText: document.getElementById('fullTranslationText'),
  extractedSourceText: document.getElementById('extractedSourceText'),
  termHint: document.getElementById('termHint'),
  termDefinitionPanel: document.getElementById('termDefinitionPanel'),
  termDefinitionTitle: document.getElementById('termDefinitionTitle'),
  termDefinitionBody: document.getElementById('termDefinitionBody'),
  termDefinitionCloseBtn: document.getElementById('termDefinitionCloseBtn'),
  controlsCard: document.getElementById('controlsCard'),
  resultsCard: document.getElementById('resultsCard'),
  backToInputBtn: document.getElementById('backToInputBtn'),
  loadingOverlay: document.getElementById('loadingOverlay'),
  loadingTitle: document.getElementById('loadingTitle'),
  loadingDetail: document.getElementById('loadingDetail'),
  analyzeHint: document.getElementById('analyzeHint'),
};

const state = {
  uiLang: 'en',
  mode: 'cloud',
  selectedFiles: [],
  previewUrls: [],
  sampleText: '',
  pageResults: [],
  pageFailures: [],
  currentPageIndex: 0,
  cloudConfigured: false,
  cloudChecked: false,
  cloudModel: '',
  hasWebGPU: false,
  lastPayload: null,
  lastTargetLanguage: '',
  lastResult: null,
  lastGlossary: [],
  activeGlossaryIndex: null,
};

function t(key, vars = {}) {
  const dict = UI_TRANSLATIONS[state.uiLang] || UI_TRANSLATIONS.en;
  let text = dict[key] ?? UI_TRANSLATIONS.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    text = text.replaceAll(`{${k}}`, String(v));
  }
  return text;
}

function getTargetLanguage() {
  if (els.targetLanguage.value === '__custom__') {
    return els.customLanguageInput.value.trim();
  }
  return els.targetLanguage.value;
}

function setTargetLanguageValue(languageName) {
  const options = Array.from(els.targetLanguage.options).map((o) => o.value);
  if (options.includes(languageName)) {
    els.targetLanguage.value = languageName;
    els.customLanguageInput.classList.add('hidden');
  } else {
    els.targetLanguage.value = '__custom__';
    els.customLanguageInput.classList.remove('hidden');
    els.customLanguageInput.value = languageName;
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function updateCloudStatusBanner() {
  if (!state.cloudChecked) {
    els.cloudStatusBar.classList.add('hidden');
    return;
  }
  if (state.cloudConfigured) {
    // Ready state needs no banner; only warn when cloud is unavailable.
    els.cloudStatusBar.classList.add('hidden');
  } else {
    els.cloudStatusBar.className = 'status-banner warning';
    els.cloudStatusText.textContent = t('cloudMissingKey');
  }
}

function updateBrowserCapabilityText() {
  els.browserCapabilityText.textContent = state.hasWebGPU ? t('webgpuYes') : t('webgpuNo');
}

function applyUiLanguage(langCode, { syncTarget = false } = {}) {
  const langMeta = UI_LANGUAGES.find((l) => l.code === langCode) || UI_LANGUAGES[0];
  state.uiLang = langMeta.code;
  document.documentElement.lang = langMeta.code;
  document.documentElement.dir = langMeta.rtl ? 'rtl' : 'ltr';
  els.currentUiLangLabel.textContent = langMeta.nativeName;

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key);
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    if (key) el.placeholder = t(key);
  });

  if (syncTarget) {
    setTargetLanguageValue(langMeta.targetValue);
  }

  document.querySelectorAll('.lang-choice-btn').forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.langCode === langMeta.code);
  });

  updateCloudStatusBanner();
  updateBrowserCapabilityText();

  renderFilePreviews();
  if (state.lastPayload) {
    renderResults(state.lastPayload, state.lastTargetLanguage);
    updatePager();
  }
}

function openLanguageModal() {
  els.languageModal.classList.remove('hidden');
}

function closeLanguageModal() {
  els.languageModal.classList.add('hidden');
}

function buildLanguageGrid() {
  clearList(els.langGrid);
  for (const lang of UI_LANGUAGES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lang-choice-btn';
    btn.dataset.langCode = lang.code;
    if (lang.code === state.uiLang) {
      btn.classList.add('selected');
    }

    const nativeSpan = document.createElement('span');
    nativeSpan.className = 'lang-native';
    nativeSpan.textContent = lang.nativeName;

    const engSpan = document.createElement('span');
    engSpan.className = 'lang-english';
    engSpan.textContent = lang.englishName;

    btn.appendChild(nativeSpan);
    btn.appendChild(engSpan);

    btn.addEventListener('click', () => {
      localStorage.setItem(STORAGE_KEY_UI_LANG, lang.code);
      applyUiLanguage(lang.code, { syncTarget: true });
      closeLanguageModal();
    });

    els.langGrid.appendChild(btn);
  }
}

function setMode(mode) {
  state.mode = mode;
  const isCloud = mode === 'cloud';
  els.modeCloudBtn.classList.toggle('active', isCloud);
  els.modeOfflineBtn.classList.toggle('active', !isCloud);
  els.modeCloudBtn.setAttribute('aria-pressed', String(isCloud));
  els.modeOfflineBtn.setAttribute('aria-pressed', String(!isCloud));
  els.cloudStatusBar.classList.toggle('hidden', !isCloud || state.cloudConfigured);
  els.offlinePanel.classList.toggle('hidden', isCloud);
}

function showError(message) {
  if (!message) {
    els.errorBox.classList.add('hidden');
    els.errorBox.textContent = '';
    return;
  }
  els.errorBox.textContent = message;
  els.errorBox.classList.remove('hidden');
}

function setProgress(active, title = '', detail = '') {
  els.analyzeBtn.disabled = active;
  els.progressBox.classList.toggle('hidden', !active);
  els.progressTitle.textContent = title;
  els.progressDetail.textContent = detail;
  // Full-screen in-between animation while the document is analyzed.
  els.loadingOverlay.classList.toggle('hidden', !active);
  if (active) {
    if (title) els.loadingTitle.textContent = title;
    els.loadingDetail.textContent = detail || 'Translating and checking for deadlines';
  }
}

function showResultsView() {
  document.body.classList.add('showing-results');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showInputView() {
  document.body.classList.remove('showing-results');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderFilePreviews() {
  for (const url of state.previewUrls) URL.revokeObjectURL(url);
  state.previewUrls = [];
  clearList(els.filePreviewList);
  els.filePreviewList.classList.toggle('hidden', state.selectedFiles.length === 0);

  state.selectedFiles.forEach((file, index) => {
    const row = document.createElement('div');
    row.className = 'file-preview';

    if (file.type.startsWith('image/')) {
      const img = document.createElement('img');
      img.alt = `Page ${index + 1} preview`;
      const url = URL.createObjectURL(file);
      state.previewUrls.push(url);
      img.src = url;
      row.appendChild(img);
    }

    const meta = document.createElement('div');
    meta.className = 'file-meta';
    const name = document.createElement('strong');
    name.textContent = `Page ${index + 1} — ${file.name}`;
    const size = document.createElement('span');
    size.className = 'hint';
    size.textContent = formatBytes(file.size) + (file.type === 'application/pdf' ? ' · PDF' : '');
    meta.appendChild(name);
    meta.appendChild(size);
    row.appendChild(meta);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'ghost-btn';
    removeBtn.textContent = t('removeBtn');
    removeBtn.setAttribute('aria-label', `Remove page ${index + 1}: ${file.name}`);
    removeBtn.addEventListener('click', () => {
      state.selectedFiles.splice(index, 1);
      renderFilePreviews();
      updateAnalyzeHint();
    });
    row.appendChild(removeBtn);

    els.filePreviewList.appendChild(row);
  });
}

function clearSelectedFiles() {
  state.selectedFiles = [];
  els.fileInput.value = '';
  els.cameraInput.value = '';
  renderFilePreviews();
  updateAnalyzeHint();
}

// Add one or more pages (camera tap, file picker, or drag & drop), keeping
// the order they were added in. Each file keeps the existing type/size
// validation and phone-photo compression.
async function addFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  state.sampleText = '';
  showError('');

  const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']);
  const errors = [];
  for (const file of files) {
    if (state.selectedFiles.length >= MAX_PAGES) {
      errors.push(`You can add up to ${MAX_PAGES} pages at a time. Extra pages were not added.`);
      break;
    }
    if (!allowed.has(file.type)) {
      errors.push(`${file.name}: ${t('errUnsupportedFile')}`);
      continue;
    }
    if (file.size > 5 * 1024 * 1024 && !file.type.startsWith('image/')) {
      errors.push(`${file.name}: ${t('errFileTooLarge')}`);
      continue;
    }
    let toAdd = file;
    if (file.size > 5 * 1024 * 1024) {
      // Phone photos are often >5 MB: shrink in-browser before sending.
      try {
        toAdd = await compressImageFile(file);
      } catch {
        errors.push(`${file.name}: ${t('errFileTooLarge')}`);
        continue;
      }
      if (toAdd.size > 5 * 1024 * 1024) {
        errors.push(`${file.name}: ${t('errFileTooLarge')}`);
        continue;
      }
    }
    state.selectedFiles.push(toAdd);
  }

  renderFilePreviews();
  updateAnalyzeHint();
  if (errors.length) showError(errors.join(' '));
}

async function compressImageFile(file) {
  const bitmap = await createImageBitmap(file);
  const maxSide = 2200;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob) throw new Error('compress failed');
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error(t('errGeneric')));
    reader.readAsDataURL(file);
  });
}

function clearList(el) {
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
}

function getImportanceLabel(level) {
  const keyMap = {
    critical: 'importanceCritical',
    important: 'importanceImportant',
    routine: 'importanceRoutine',
    promotional: 'importancePromotional',
  };
  return t(keyMap[level] || 'importanceImportant');
}

function hideTermDefinition({ returnFocus = false } = {}) {
  const activeBtn = els.fullTranslationText.querySelector('.term-highlight.active');
  if (activeBtn) {
    activeBtn.classList.remove('active');
    activeBtn.setAttribute('aria-expanded', 'false');
    if (returnFocus) activeBtn.focus();
  }
  state.activeGlossaryIndex = null;
  els.termDefinitionPanel.classList.add('hidden');
}

function showTermDefinition(glossaryIndex, button) {
  const entry = state.lastGlossary[glossaryIndex];
  if (!entry) return;
  if (state.activeGlossaryIndex === glossaryIndex) {
    hideTermDefinition();
    return;
  }
  hideTermDefinition();
  state.activeGlossaryIndex = glossaryIndex;
  button.classList.add('active');
  button.setAttribute('aria-expanded', 'true');
  els.termDefinitionTitle.textContent =
    entry.translatedTerm && entry.translatedTerm !== entry.originalTerm
      ? `${entry.originalTerm} → ${entry.translatedTerm}`
      : entry.originalTerm;
  els.termDefinitionBody.textContent = entry.explanation;
  els.termDefinitionPanel.classList.remove('hidden');
}

// Render the translated document with glossary terms as clickable buttons.
// Built with text nodes only (never innerHTML), so document text cannot
// inject markup. Returns true when at least one term was highlighted.
function renderTranslationWithTerms(text, glossary) {
  clearList(els.fullTranslationText);
  const segments = segmentTextByGlossary(text, glossary);
  let highlighted = false;
  for (const segment of segments) {
    if (segment.glossaryIndex === undefined) {
      els.fullTranslationText.appendChild(document.createTextNode(segment.text));
      continue;
    }
    highlighted = true;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'term-highlight';
    btn.textContent = segment.text;
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'termDefinitionPanel');
    btn.setAttribute('aria-label', t('termShowDefinition', { term: segment.text }));
    btn.addEventListener('click', () => showTermDefinition(segment.glossaryIndex, btn));
    els.fullTranslationText.appendChild(btn);
  }
  return highlighted;
}

function renderResults(payload, targetLanguage) {
  const r = payload.result;
  state.lastPayload = payload;
  state.lastTargetLanguage = targetLanguage;
  state.lastResult = r;

  els.emptyResults.classList.add('hidden');
  els.resultsContent.classList.remove('hidden');
  showResultsView();

  const isRtl = RTL_LANGUAGES.has(targetLanguage.toLowerCase());
  els.resultsContent.dir = isRtl ? 'rtl' : 'ltr';

  const level = ['critical', 'important', 'routine', 'promotional'].includes(r.importanceLevel)
    ? r.importanceLevel
    : 'important';
  els.importanceBanner.className = `importance-banner ${level}`;
  els.importanceBadge.textContent = getImportanceLabel(level);
  els.importanceScore.textContent = `${t('urgencyLabel')}: ${r.importanceScore}/10`;
  els.docTypePill.textContent = r.documentType || 'Document';
  els.detectedLangPill.textContent = `${t('sourceLabel')}: ${r.detectedLanguage || 'Unknown'}`;
  els.engineUsedPill.textContent =
    payload.mode === 'cloud'
      ? `Cloud AI (${payload.model || 'Gemini'})`
      : payload.engineLabel || 'Browser-Only';
  els.importanceReason.textContent = r.importanceReason || '';

  if (r.confidenceNote) {
    els.confidenceNote.textContent = r.confidenceNote;
    els.confidenceNote.classList.remove('hidden');
  } else {
    els.confidenceNote.classList.add('hidden');
  }

  const scamText =
    r.scamWarning ||
    (detectScamSignals(r.extractedSourceText || '').length
      ? 'This document shows possible scam signs: ' +
        detectScamSignals(r.extractedSourceText || '').join('; ') +
        '. Real government agencies do not demand payment by gift card or wire transfer and do not threaten arrest by phone. Do not pay; verify through the agency official website.'
      : '');
  els.scamWarningText.textContent = scamText;
  els.scamWarningBox.classList.toggle('hidden', !scamText);

  const hasReply = Boolean(r.replyDraft);
  els.replyBlock.classList.toggle('hidden', !hasReply);
  els.replyDraftText.textContent = r.replyDraft || '';
  els.replyDraftTranslationText.textContent = r.replyDraftTranslation || '';
  els.replyTranslationWrap.classList.toggle('hidden', !r.replyDraftTranslation);

  clearList(els.deadlinesList);
  const hasDeadlines = Array.isArray(r.deadlines) && r.deadlines.length > 0;
  els.deadlinesBox.classList.toggle('hidden', !hasDeadlines);
  if (hasDeadlines) {
    for (const d of r.deadlines) {
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = d.date ? `${d.date}: ` : '';
      li.appendChild(strong);
      li.appendChild(document.createTextNode(d.description || ''));
      const when = parseDeadlineDate(d.isoDate) || parseDeadlineDate(d.date);
      if (when) {
        const calBtn = document.createElement('button');
        calBtn.type = 'button';
        calBtn.className = 'ghost-btn small calendar-btn';
        calBtn.textContent = '📅 ' + t('addToCalendarBtn');
        calBtn.addEventListener('click', () => {
          const ics = buildIcs({
            title: `DocBridge deadline: ${d.description || r.documentType || 'Document'}`,
            description: `${d.date || ''} ${d.description || ''}\nTranslated with DocBridge (usedocbridge.com). Check the original letter to confirm this date.`,
            date: when,
          });
          downloadBlob(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), 'docbridge-deadline.ics');
        });
        li.appendChild(document.createTextNode(' '));
        li.appendChild(calBtn);
      }
      els.deadlinesList.appendChild(li);
    }
  }

  clearList(els.amountsList);
  const hasAmounts = Array.isArray(r.amountsDue) && r.amountsDue.length > 0;
  els.amountsBox.classList.toggle('hidden', !hasAmounts);
  if (hasAmounts) {
    for (const a of r.amountsDue) {
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = a.amount ? `${a.amount}: ` : '';
      li.appendChild(strong);
      li.appendChild(document.createTextNode(a.description || ''));
      els.amountsList.appendChild(li);
    }
  }
  els.highlightsGrid.classList.toggle('hidden', !hasDeadlines && !hasAmounts);

  els.summaryText.textContent = r.summary || '';

  clearList(els.actionStepsList);
  const hasSteps = Array.isArray(r.actionSteps) && r.actionSteps.length > 0;
  els.actionStepsBlock.classList.toggle('hidden', !hasSteps);
  if (hasSteps) {
    for (const step of r.actionSteps) {
      const li = document.createElement('li');
      li.textContent = step;
      els.actionStepsList.appendChild(li);
    }
  }

  clearList(els.glossaryList);
  const glossary = normalizeGlossary(r.glossary);
  state.lastGlossary = glossary;
  const hasGlossary = glossary.length > 0;
  els.glossaryBlock.classList.toggle('hidden', !hasGlossary);
  if (hasGlossary) {
    for (const item of glossary) {
      const card = document.createElement('div');
      card.className = 'glossary-item';

      const header = document.createElement('div');
      const orig = document.createElement('span');
      orig.className = 'glossary-term';
      orig.textContent = item.originalTerm;
      header.appendChild(orig);

      if (item.translatedTerm) {
        const trans = document.createElement('span');
        trans.className = 'glossary-trans';
        trans.textContent = `→ ${item.translatedTerm}`;
        header.appendChild(trans);
      }

      const expl = document.createElement('p');
      expl.className = 'glossary-expl';
      expl.textContent = item.explanation;

      card.appendChild(header);
      card.appendChild(expl);
      els.glossaryList.appendChild(card);
    }
  }

  hideTermDefinition();
  const hasHighlightedTerms = renderTranslationWithTerms(r.fullTranslation || '', glossary);
  els.termHint.classList.toggle('hidden', !hasHighlightedTerms);
  els.extractedSourceText.textContent = r.extractedSourceText || '';
  els.extractedSourceText.classList.add('hidden');
  els.toggleSourceBtn.textContent = t('showOriginal');
  els.toggleSourceBtn.classList.toggle('hidden', !r.extractedSourceText);
  const translationReady = Boolean(r.fullTranslation) && r.translationAvailable !== false;
  els.downloadTranslationBtn.disabled = !translationReady;
  els.downloadPdfBtn.disabled = !translationReady;
  els.speakTranslationBtn.disabled = !translationReady;
  els.downloadTranslationBtn.title = translationReady ? '' : t('downloadUnavailable');
}

function updatePager() {
  const total = state.pageResults.length;
  els.pagePager.classList.toggle('hidden', total <= 1);
  if (total > 1) {
    const current = state.pageResults[state.currentPageIndex];
    els.pagePagerLabel.textContent =
      `Page ${state.currentPageIndex + 1} of ${total} — ${current.fileName}`;
    els.prevPageBtn.disabled = state.currentPageIndex === 0;
    els.nextPageBtn.disabled = state.currentPageIndex >= total - 1;
  }
  if (state.pageFailures.length) {
    els.pageErrorNotice.textContent = state.pageFailures
      .map((f) => `Page ${f.pageNumber} (${f.fileName}) could not be analyzed and was skipped.`)
      .join(' ');
    els.pageErrorNotice.classList.remove('hidden');
  } else {
    els.pageErrorNotice.textContent = '';
    els.pageErrorNotice.classList.add('hidden');
  }
}

function showPage(index) {
  const total = state.pageResults.length;
  if (!total) return;
  state.currentPageIndex = Math.min(Math.max(index, 0), total - 1);
  renderResults(state.pageResults[state.currentPageIndex].payload, state.lastTargetLanguage);
  updatePager();
  els.resultsCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function analyzeWithCloud({ targetLanguage, hostCountry, text, file, progressLabel = '' }) {
  setProgress(
    true,
    progressLabel ? `${progressLabel} — ${t('progressCloudTitle')}` : t('progressCloudTitle'),
    t('progressCloudDetail'),
  );

  const payload = { targetLanguage, hostCountry, text };
  if (file) {
    payload.file = {
      mimeType: file.type,
      data: await fileToBase64(file),
    };
  }

  const headers = { 'Content-Type': 'application/json' };

  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

async function handleAnalyze() {
  showError('');
  const targetLanguage = getTargetLanguage();
  if (!targetLanguage) {
    showError(t('errNoTargetLang'));
    return;
  }

  const rawText = state.sampleText.trim();
  const { text, found: redacted } = redactSensitiveText(rawText);
  if (redacted.length > 0) {
    els.redactionNotice.textContent = t('redactedNotice', {
      items: redacted.map((f) => `${f.label} ×${f.count}`).join(', '),
    });
    els.redactionNotice.classList.remove('hidden');
  } else {
    els.redactionNotice.classList.add('hidden');
  }
  const files = state.selectedFiles.slice();
  if (!text && !files.length) {
    showError(t('errNoDocument'));
    return;
  }

  // One entry per page; the sample-text flow stays a single page.
  const pages = files.length
    ? files.map((file, i) => ({ file, text: '', fileName: file.name, pageNumber: i + 1 }))
    : [{ file: null, text, fileName: 'Sample letter', pageNumber: 1 }];

  const results = [];
  const failures = [];
  try {
    for (let i = 0; i < pages.length; i += 1) {
      const page = pages[i];
      const progressLabel = pages.length > 1 ? `Page ${i + 1} of ${pages.length}` : '';
      try {
        let resultPayload;
        if (state.mode === 'cloud') {
          resultPayload = await analyzeWithCloud({
            targetLanguage,
            hostCountry: els.hostCountry.value.trim(),
            text: page.text,
            file: page.file,
            progressLabel,
          });
        } else {
          setProgress(
            true,
            progressLabel ? `${progressLabel} — ${t('progressOfflineTitle')}` : t('progressOfflineTitle'),
            t('progressOfflineDetail'),
          );
          resultPayload = await analyzeDocumentOffline({
            file: page.file,
            text: page.text,
            targetLanguage,
            hostCountry: els.hostCountry.value.trim(),
            ocrLang: els.ocrLangSelect.value,
            strategy: 'auto',
            onProgress: (title, detail) =>
              setProgress(true, progressLabel ? `${progressLabel} — ${title}` : title, detail),
          });
        }
        results.push({ payload: resultPayload, fileName: page.fileName, pageNumber: page.pageNumber });
      } catch (err) {
        // Keep the pages that worked; report this one instead of losing all.
        failures.push({
          pageNumber: page.pageNumber,
          fileName: page.fileName,
          message: err?.message || t('errGeneric'),
        });
      }
    }
  } finally {
    setProgress(false);
  }

  if (!results.length) {
    showError(
      failures
        .map((f) => `Page ${f.pageNumber} (${f.fileName}): ${f.message}`)
        .join(' ') || t('errGeneric'),
    );
    return;
  }

  state.pageResults = results;
  state.pageFailures = failures;
  state.currentPageIndex = 0;
  renderResults(results[0].payload, targetLanguage);
  updatePager();
}

function detectDefaultBrowserUiLanguage() {
  const navLang = (navigator.language || 'en').toLowerCase().split('-')[0];
  const match = UI_LANGUAGES.find((l) => l.code === navLang);
  return match ? match.code : 'en';
}

async function init() {
  buildLanguageGrid();

  const savedUiLang = localStorage.getItem(STORAGE_KEY_UI_LANG);
  if (savedUiLang && UI_TRANSLATIONS[savedUiLang]) {
    applyUiLanguage(savedUiLang, { syncTarget: true });
  } else {
    const guessed = detectDefaultBrowserUiLanguage();
    applyUiLanguage(guessed, { syncTarget: true });
    openLanguageModal();
  }

  try {
    const res = await fetch('/api/health');
    if (res.ok) {
      const info = await res.json();
      state.cloudConfigured = Boolean(info.cloudConfigured);
      state.cloudModel = info.model || '';
    }
  } catch {
    state.cloudConfigured = false;
  }
  state.cloudChecked = true;
  updateCloudStatusBanner();

  const caps = await detectBrowserCapabilities();
  state.hasWebGPU = caps.hasWebGPU;
  updateBrowserCapabilityText();
}

els.openLangModalBtn.addEventListener('click', openLanguageModal);
els.closeLangModalBtn.addEventListener('click', () => {
  if (!localStorage.getItem(STORAGE_KEY_UI_LANG)) {
    localStorage.setItem(STORAGE_KEY_UI_LANG, state.uiLang);
  }
  closeLanguageModal();
});

els.languageModal.addEventListener('click', (e) => {
  if (e.target === els.languageModal) {
    if (!localStorage.getItem(STORAGE_KEY_UI_LANG)) {
      localStorage.setItem(STORAGE_KEY_UI_LANG, state.uiLang);
    }
    closeLanguageModal();
  }
});

els.modalOtherLangBtn.addEventListener('click', () => {
  const custom = els.modalOtherLangInput.value.trim();
  if (!custom) return;
  localStorage.setItem(STORAGE_KEY_UI_LANG, state.uiLang);
  setTargetLanguageValue(custom);
  closeLanguageModal();
});

els.targetLanguage.addEventListener('change', () => {
  const isCustom = els.targetLanguage.value === '__custom__';
  els.customLanguageInput.classList.toggle('hidden', !isCustom);
  if (isCustom) els.customLanguageInput.focus();
});

els.modeCloudBtn.addEventListener('click', () => setMode('cloud'));
els.modeOfflineBtn.addEventListener('click', () => setMode('offline'));

function updateAnalyzeHint() {
  const ready = state.selectedFiles.length > 0 || state.sampleText.trim().length > 0;
  els.analyzeHint.textContent = ready
    ? state.selectedFiles.length > 1
      ? `Ready — ${state.selectedFiles.length} pages. Tap Analyze & Translate Document.`
      : 'Ready — tap Analyze & Translate Document.'
    : 'Add photos or PDFs above, or try a sample, to continue.';
  els.analyzeHint.classList.toggle('ready', ready);
}
window.__updateAnalyzeHint = updateAnalyzeHint;
els.chooseFileBtn.addEventListener('click', () => els.fileInput.click());
els.takePhotoBtn.addEventListener('click', () => els.cameraInput.click());
els.cameraInput.addEventListener('change', () => {
  // One photo per tap; tapping again adds the next page.
  addFiles(els.cameraInput.files);
  els.cameraInput.value = '';
});
els.fileInput.addEventListener('change', () => {
  addFiles(els.fileInput.files);
  els.fileInput.value = '';
});

['dragenter', 'dragover'].forEach((evt) => {
  els.dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    els.dropZone.classList.add('dragover');
  });
});

['dragleave', 'drop'].forEach((evt) => {
  els.dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    els.dropZone.classList.remove('dragover');
  });
});

els.dropZone.addEventListener('drop', (e) => {
  addFiles(e.dataTransfer?.files);
});

document.querySelectorAll('[data-sample]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sample = SAMPLE_DOCUMENTS[btn.dataset.sample];
    if (!sample) return;
    clearSelectedFiles();
    state.sampleText = sample.text;
    els.hostCountry.value = sample.country;
    els.ocrLangSelect.value = sample.ocrLang;
    showError('');
    updateAnalyzeHint();
  });
});

els.analyzeBtn.addEventListener('click', handleAnalyze);

els.backToInputBtn.addEventListener('click', showInputView);

els.prevPageBtn.addEventListener('click', () => showPage(state.currentPageIndex - 1));
els.nextPageBtn.addEventListener('click', () => showPage(state.currentPageIndex + 1));

els.resetAllBtn.addEventListener('click', () => {
  showInputView();
  clearSelectedFiles();
  state.sampleText = '';
  state.pageResults = [];
  state.pageFailures = [];
  state.currentPageIndex = 0;
  updatePager();
  updateAnalyzeHint();
  showError('');
  state.lastPayload = null;
  state.lastResult = null;
  state.lastGlossary = [];
  hideTermDefinition();
  els.resultsContent.classList.add('hidden');
  els.emptyResults.classList.remove('hidden');
  els.redactionNotice.classList.add('hidden');
  window.speechSynthesis?.cancel();
});

els.termDefinitionCloseBtn.addEventListener('click', () => {
  hideTermDefinition({ returnFocus: true });
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.activeGlossaryIndex !== null) {
    hideTermDefinition({ returnFocus: true });
  }
});

els.toggleSourceBtn.addEventListener('click', () => {
  const hidden = els.extractedSourceText.classList.toggle('hidden');
  els.toggleSourceBtn.textContent = hidden ? t('showOriginal') : t('hideOriginal');
});

els.copyTranslationBtn.addEventListener('click', async () => {
  // Always copy the plain translation, never the highlighted markup.
  const text = state.lastResult?.fullTranslation || '';
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    els.copyTranslationBtn.textContent = t('copiedBtn');
    setTimeout(() => {
      els.copyTranslationBtn.textContent = t('copyBtn');
    }, 1500);
  } catch {
    showError(t('errGeneric'));
  }
});

els.downloadTranslationBtn.addEventListener('click', () => {
  const text = state.lastResult?.fullTranslation || '';
  if (!text || state.lastResult?.translationAvailable === false) return;
  const language = (state.lastTargetLanguage || 'translated')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'translated';
  const blob = new Blob(['\uFEFF', text, '\n'], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `translated-document-${language}.txt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

els.speakSummaryBtn.addEventListener('click', () => {
  if (!state.lastResult) return;
  const textToSpeak = [
    state.lastResult.importanceReason,
    state.lastResult.summary,
    ...(state.lastResult.actionSteps || []),
  ].filter(Boolean).join('. ');
  speakText(textToSpeak, els.speakSummaryBtn);
});

els.copyReplyBtn.addEventListener('click', async () => {
  const text = state.lastResult?.replyDraft || '';
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    els.copyReplyBtn.textContent = t('copiedBtn');
    setTimeout(() => {
      els.copyReplyBtn.textContent = t('copyBtn');
    }, 1500);
  } catch {
    showError(t('errGeneric'));
  }
});

els.downloadPdfBtn.addEventListener('click', async () => {
  const text = state.lastResult?.fullTranslation || '';
  if (!text || state.lastResult?.translationAvailable === false) return;
  const language = (state.lastTargetLanguage || 'translated')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'translated';
  els.downloadPdfBtn.disabled = true;
  try {
    const pdfBytes = await renderTextPdf({
      title: state.lastResult.documentType || 'Translated document',
      subtitle: `${state.lastTargetLanguage || ''} • ${new Date().toLocaleDateString()}`,
      body: text,
    });
    downloadBlob(new Blob([pdfBytes], { type: 'application/pdf' }), `translated-document-${language}.pdf`);
  } catch {
    showError(t('errGeneric'));
  } finally {
    els.downloadPdfBtn.disabled = false;
  }
});

const SPEECH_LANGS = {
  spanish: 'es-ES', french: 'fr-FR', arabic: 'ar-SA', portuguese: 'pt-BR',
  ukrainian: 'uk-UA', russian: 'ru-RU', 'chinese (simplified)': 'zh-CN',
  tagalog: 'fil-PH', hindi: 'hi-IN', urdu: 'ur-PK', bengali: 'bn-BD',
  vietnamese: 'vi-VN', turkish: 'tr-TR', 'persian (farsi)': 'fa-IR',
  polish: 'pl-PL', 'haitian creole': 'ht-HT', swahili: 'sw-KE',
  amharic: 'am-ET', somali: 'so-SO', korean: 'ko-KR', nepali: 'ne-NP',
  burmese: 'my-MM', english: 'en-US', german: 'de-DE', lingala: 'ln-CD',
};

let speechKeepAlive = null;
let activeSpeakBtn = null;

function pickVoice(lang) {
  if (!lang) return null;
  const voices = window.speechSynthesis.getVoices();
  const base = lang.split('-')[0].toLowerCase();
  return (
    voices.find((v) => v.lang?.toLowerCase() === lang.toLowerCase()) ||
    voices.find((v) => v.lang?.toLowerCase().startsWith(base)) ||
    null
  );
}

function stopSpeaking() {
  window.speechSynthesis?.cancel();
  if (speechKeepAlive) clearInterval(speechKeepAlive);
  speechKeepAlive = null;
  if (activeSpeakBtn) activeSpeakBtn.textContent = t('readAloud');
  activeSpeakBtn = null;
}

// Read text aloud in the target language, at the speed the user picked
// next to the button. Sentence chunks + a resume timer work around
// browsers cutting off long speech.
function speakText(rawText, btn) {
  if (!('speechSynthesis' in window)) {
    showError(t('errGeneric'));
    return;
  }
  if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
    stopSpeaking();
    return;
  }
  const text = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!text) return;
  const lang = SPEECH_LANGS[(state.lastTargetLanguage || '').toLowerCase()] || '';
  const speedSelect = btn.closest('.block-header')?.querySelector('.speech-speed');
  const rate = Math.min(2, Math.max(0.5, parseFloat(speedSelect?.value) || 1));
  const voice = pickVoice(lang);
  const chunks = text.match(/[^.!?\n]+[.!?]?/g) || [text];
  activeSpeakBtn = btn;
  btn.textContent = t('stopReading');
  chunks.slice(0, 300).forEach((chunk, i, arr) => {
    const utter = new SpeechSynthesisUtterance(chunk.trim());
    if (lang) utter.lang = lang;
    if (voice) utter.voice = voice;
    utter.rate = rate;
    utter.pitch = 1;
    if (i === arr.length - 1) {
      utter.onend = stopSpeaking;
      utter.onerror = stopSpeaking;
    }
    window.speechSynthesis.speak(utter);
  });
  // Chrome pauses long speech after ~15s; nudge it back.
  speechKeepAlive = setInterval(() => {
    if (!window.speechSynthesis.speaking) {
      stopSpeaking();
      return;
    }
    window.speechSynthesis.pause();
    window.speechSynthesis.resume();
  }, 10000);
}

if ('speechSynthesis' in window) {
  // Voices load async in some browsers; warm the list up.
  window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
}

els.speakTranslationBtn.addEventListener('click', () => {
  if (!state.lastResult?.fullTranslation) return;
  speakText(state.lastResult.fullTranslation, els.speakTranslationBtn);
});

init();


// Share DocBridge: native share sheet (WhatsApp, Instagram, Messenger, Messages...)
async function shareDocBridge() {
  const shareData = {
    title: 'DocBridge',
    text: 'DocBridge translates letters and documents into your language, explains confusing terms, and tells you how urgent they are. Free, no account.',
    url: 'https://www.usedocbridge.com/',
  };
  if (navigator.share) {
    try { await navigator.share(shareData); } catch (e) { /* user cancelled */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(shareData.text + ' ' + shareData.url);
    alert('Link copied — paste it in WhatsApp, Instagram, or Messenger to share.');
  } catch (e) {
    prompt('Copy this link to share:', shareData.url);
  }
}
document.getElementById('shareSiteBtn')?.addEventListener('click', shareDocBridge);
document.getElementById('shareSiteBtn2')?.addEventListener('click', shareDocBridge);
