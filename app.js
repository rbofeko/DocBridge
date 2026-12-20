import { SAMPLE_DOCUMENTS } from './samples.js';
import {
  analyzeDocumentOffline,
  detectBrowserCapabilities,
} from './offline-engine.js';
import { UI_LANGUAGES, UI_TRANSLATIONS } from './i18n.js';
import { normalizeGlossary, segmentTextByGlossary } from './glossary-highlight.js';

const STORAGE_KEY_API = 'docbridge_user_gemini_key';
const STORAGE_KEY_UI_LANG = 'docbridge_ui_lang';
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
  toggleKeyDrawerBtn: document.getElementById('toggleKeyDrawerBtn'),
  keyDrawer: document.getElementById('keyDrawer'),
  userApiKey: document.getElementById('userApiKey'),
  saveKeyBtn: document.getElementById('saveKeyBtn'),
  clearKeyBtn: document.getElementById('clearKeyBtn'),
  offlinePanel: document.getElementById('offlinePanel'),
  ocrLangSelect: document.getElementById('ocrLangSelect'),
  offlineAiStrategy: document.getElementById('offlineAiStrategy'),
  browserCapabilityText: document.getElementById('browserCapabilityText'),
  dropZone: document.getElementById('dropZone'),
  fileInput: document.getElementById('fileInput'),
  chooseFileBtn: document.getElementById('chooseFileBtn'),
  filePreview: document.getElementById('filePreview'),
  imagePreview: document.getElementById('imagePreview'),
  fileNameLabel: document.getElementById('fileNameLabel'),
  fileSizeLabel: document.getElementById('fileSizeLabel'),
  removeFileBtn: document.getElementById('removeFileBtn'),
  documentText: document.getElementById('documentText'),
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
  fullTranslationText: document.getElementById('fullTranslationText'),
  extractedSourceText: document.getElementById('extractedSourceText'),
  termHint: document.getElementById('termHint'),
  termDefinitionPanel: document.getElementById('termDefinitionPanel'),
  termDefinitionTitle: document.getElementById('termDefinitionTitle'),
  termDefinitionBody: document.getElementById('termDefinitionBody'),
  termDefinitionCloseBtn: document.getElementById('termDefinitionCloseBtn'),
};

const state = {
  uiLang: 'en',
  mode: 'cloud',
  selectedFile: null,
  cloudConfigured: false,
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

function getUserApiKey() {
  return (localStorage.getItem(STORAGE_KEY_API) || '').trim();
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function updateCloudStatusBanner() {
  const userKey = getUserApiKey();
  if (userKey) {
    els.cloudStatusBar.className = 'status-banner info';
    els.cloudStatusText.textContent = t('cloudReadyUserKey', {
      model: state.cloudModel || 'Gemini',
    });
    return;
  }
  if (state.cloudConfigured) {
    els.cloudStatusBar.className = 'status-banner info';
    els.cloudStatusText.textContent = t('cloudReadyServer', {
      model: state.cloudModel || 'Gemini free tier',
    });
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

  if (state.lastPayload) {
    renderResults(state.lastPayload, state.lastTargetLanguage);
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
  els.cloudStatusBar.classList.toggle('hidden', !isCloud);
  if (!isCloud) {
    els.keyDrawer.classList.add('hidden');
  }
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
}

function setSelectedFile(file) {
  showError('');
  if (!file) {
    state.selectedFile = null;
    els.fileInput.value = '';
    els.filePreview.classList.add('hidden');
    els.imagePreview.classList.add('hidden');
    els.imagePreview.removeAttribute('src');
    return;
  }

  const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
  if (!allowed.has(file.type)) {
    showError(t('errUnsupportedFile'));
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    showError(t('errFileTooLarge'));
    return;
  }

  state.selectedFile = file;
  els.fileNameLabel.textContent = file.name;
  els.fileSizeLabel.textContent = formatBytes(file.size);
  els.filePreview.classList.remove('hidden');

  if (file.type.startsWith('image/')) {
    const reader = new FileReader();
    reader.onload = () => {
      els.imagePreview.src = String(reader.result || '');
      els.imagePreview.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
  } else {
    els.imagePreview.classList.add('hidden');
  }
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
  els.downloadTranslationBtn.title = translationReady ? '' : t('downloadUnavailable');
}

async function analyzeWithCloud({ targetLanguage, hostCountry, text, file }) {
  setProgress(true, t('progressCloudTitle'), t('progressCloudDetail'));

  const payload = { targetLanguage, hostCountry, text };
  if (file) {
    payload.file = {
      mimeType: file.type,
      data: await fileToBase64(file),
    };
  }

  const headers = { 'Content-Type': 'application/json' };
  const userKey = getUserApiKey();
  if (userKey) {
    headers['X-User-Api-Key'] = userKey;
  }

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

  const text = els.documentText.value.trim();
  const file = state.selectedFile;
  if (!text && !file) {
    showError(t('errNoDocument'));
    return;
  }

  try {
    let resultPayload;
    if (state.mode === 'cloud') {
      resultPayload = await analyzeWithCloud({
        targetLanguage,
        hostCountry: els.hostCountry.value.trim(),
        text,
        file,
      });
    } else {
      setProgress(true, t('progressOfflineTitle'), t('progressOfflineDetail'));
      resultPayload = await analyzeDocumentOffline({
        file,
        text,
        targetLanguage,
        hostCountry: els.hostCountry.value.trim(),
        ocrLang: els.ocrLangSelect.value,
        strategy: els.offlineAiStrategy.value,
        onProgress: (title, detail) => setProgress(true, title, detail),
      });
    }
    renderResults(resultPayload, targetLanguage);
  } catch (err) {
    showError(err?.message || t('errGeneric'));
  } finally {
    setProgress(false);
  }
}

function detectDefaultBrowserUiLanguage() {
  const navLang = (navigator.language || 'en').toLowerCase().split('-')[0];
  const match = UI_LANGUAGES.find((l) => l.code === navLang);
  return match ? match.code : 'en';
}

async function init() {
  const savedKey = getUserApiKey();
  if (savedKey) {
    els.userApiKey.value = savedKey;
  }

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

els.toggleKeyDrawerBtn.addEventListener('click', () => {
  els.keyDrawer.classList.toggle('hidden');
});

els.saveKeyBtn.addEventListener('click', () => {
  const val = els.userApiKey.value.trim();
  if (val) {
    localStorage.setItem(STORAGE_KEY_API, val);
  } else {
    localStorage.removeItem(STORAGE_KEY_API);
  }
  updateCloudStatusBanner();
  els.keyDrawer.classList.add('hidden');
});

els.clearKeyBtn.addEventListener('click', () => {
  els.userApiKey.value = '';
  localStorage.removeItem(STORAGE_KEY_API);
  updateCloudStatusBanner();
});

els.chooseFileBtn.addEventListener('click', () => els.fileInput.click());
els.fileInput.addEventListener('change', () => {
  const file = els.fileInput.files?.[0];
  if (file) setSelectedFile(file);
});
els.removeFileBtn.addEventListener('click', () => setSelectedFile(null));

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
  const file = e.dataTransfer?.files?.[0];
  if (file) setSelectedFile(file);
});

document.querySelectorAll('[data-sample]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sample = SAMPLE_DOCUMENTS[btn.dataset.sample];
    if (!sample) return;
    setSelectedFile(null);
    els.documentText.value = sample.text;
    els.hostCountry.value = sample.country;
    els.ocrLangSelect.value = sample.ocrLang;
    showError('');
  });
});

els.analyzeBtn.addEventListener('click', handleAnalyze);

els.resetAllBtn.addEventListener('click', () => {
  setSelectedFile(null);
  els.documentText.value = '';
  showError('');
  state.lastPayload = null;
  state.lastResult = null;
  state.lastGlossary = [];
  hideTermDefinition();
  els.resultsContent.classList.add('hidden');
  els.emptyResults.classList.remove('hidden');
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
  if (!('speechSynthesis' in window) || !state.lastResult) return;
  if (window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
    els.speakSummaryBtn.textContent = t('readAloud');
    return;
  }
  const textToSpeak = [
    state.lastResult.importanceReason,
    state.lastResult.summary,
    ...(state.lastResult.actionSteps || []),
  ]
    .filter(Boolean)
    .join('. ');
  const utter = new SpeechSynthesisUtterance(textToSpeak);
  utter.onend = () => {
    els.speakSummaryBtn.textContent = t('readAloud');
  };
  els.speakSummaryBtn.textContent = t('stopReading');
  window.speechSynthesis.speak(utter);
});

init();
