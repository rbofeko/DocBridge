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
const STORAGE_KEY_GUIDE_DONE = 'docbridge_guide_done';
const MAX_PAGES = 10;
const RTL_LANGUAGES = new Set(['arabic', 'urdu', 'persian (farsi)', 'persian', 'farsi', 'hebrew']);

const els = {
  languageModal: document.getElementById('languageModal'),
  welcomeLangStep: document.getElementById('welcomeLangStep'),
  welcomeChoiceStep: document.getElementById('welcomeChoiceStep'),
  welcomeTitle: document.getElementById('welcomeTitle'),
  welcomeSub: document.getElementById('welcomeSub'),
  welcomeWatchBtn: document.getElementById('welcomeWatchBtn'),
  welcomeSkipBtn: document.getElementById('welcomeSkipBtn'),
  welcomeChangeLangBtn: document.getElementById('welcomeChangeLangBtn'),
  howToUseBtn: document.getElementById('howToUseBtn'),
  howToUseLabel: document.getElementById('howToUseLabel'),
  guideOverlay: document.getElementById('guideOverlay'),
  guideStage: document.getElementById('guideStage'),
  guideCaption: document.getElementById('guideCaption'),
  guideCounter: document.getElementById('guideCounter'),
  guideCloseBtn: document.getElementById('guideCloseBtn'),
  guideProgressFill: document.getElementById('guideProgressFill'),
  guideDots: document.getElementById('guideDots'),
  guideControls: document.getElementById('guideControls'),
  guidePrevBtn: document.getElementById('guidePrevBtn'),
  guidePrevLabel: document.getElementById('guidePrevLabel'),
  guidePlayPauseBtn: document.getElementById('guidePlayPauseBtn'),
  guideNextBtn: document.getElementById('guideNextBtn'),
  guideNextLabel: document.getElementById('guideNextLabel'),
  guideRestartBtn: document.getElementById('guideRestartBtn'),
  guideRestartLabel: document.getElementById('guideRestartLabel'),
  guideMuteBtn: document.getElementById('guideMuteBtn'),
  guideMuteLabel: document.getElementById('guideMuteLabel'),
  guideEnd: document.getElementById('guideEnd'),
  guideStartBtn: document.getElementById('guideStartBtn'),
  guideAgainBtn: document.getElementById('guideAgainBtn'),
  guideMockAnalyze: document.getElementById('guideMockAnalyze'),
  guideMockNext: document.getElementById('guideMockNext'),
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
  welcomeFlow: false,
};

// --- First-visit how-to guide -------------------------------------------
// Animated in-browser tutorial (plays like a short video) with spoken
// narration in the visitor's language via speechSynthesis. The voice
// itself speaks the selected language: each UI language maps to a BCP-47
// locale, we pick a device voice matching that locale/language, and set
// utterance.lang to the locale. We never assign a non-matching (e.g.
// English) voice to non-English text; if the device has no matching
// voice, utterance.lang is still set (some browsers synthesize anyway)
// and the on-screen captions carry the guide.
const GUIDE_LOCALES = {
  en: 'en-US', es: 'es-ES', ar: 'ar-SA', fr: 'fr-FR', pt: 'pt-BR',
  uk: 'uk-UA', ru: 'ru-RU', zh: 'zh-CN', hi: 'hi-IN', tl: 'fil-PH',
  vi: 'vi-VN', ur: 'ur-PK', ht: 'ht-HT', tr: 'tr-TR',
};

const GUIDE_STRINGS = {
  en: {
    howToUse: 'How to use', welcomeTitle: 'New here?',
    welcomeSub: 'Watch a short video in your language to learn how DocBridge works.',
    watch: '▶ Watch how it works (45 seconds)', skip: 'Skip — start translating',
    change: 'Change language', close: 'Skip', start: 'Start translating',
    again: 'Watch again', play: 'Play', pause: 'Pause', restart: 'Restart',
    mute: 'Mute', unmute: 'Unmute', next: 'Next', prev: 'Previous',
    lines: [
      'Welcome to DocBridge. We translate your letters and explain them in simple words.',
      'First, take a photo of your letter. Make sure all the words are clear.',
      'If your mail has more pages, tap the camera again to add each page.',
      'Choose your language, then tap Analyze and Translate.',
      "Your translation keeps the same lines as your letter. Tap Next to see the next page.",
      "You also get deadlines, word meanings, read-aloud, and a download. That's it!",
    ],
  },
  es: {
    howToUse: 'Cómo usarlo', welcomeTitle: '¿Primera vez aquí?',
    welcomeSub: 'Mira un video corto en tu idioma para aprender a usar DocBridge.',
    watch: '▶ Mira cómo funciona (45 segundos)', skip: 'Saltar — empezar a traducir',
    change: 'Cambiar idioma', close: 'Saltar', start: 'Empezar a traducir',
    again: 'Ver otra vez', play: 'Reproducir', pause: 'Pausa', restart: 'Reiniciar',
    mute: 'Silenciar', unmute: 'Activar sonido', next: 'Siguiente', prev: 'Anterior',
    lines: [
      'Bienvenido a DocBridge. Traducimos tus cartas y te las explicamos con palabras simples.',
      'Primero, toma una foto de tu carta. Asegúrate de que se vean bien todas las palabras.',
      'Si tu correo tiene más páginas, toca la cámara otra vez para agregar cada página.',
      'Elige tu idioma y toca Analizar y traducir.',
      'Tu traducción mantiene las mismas líneas que tu carta. Toca Siguiente para ver la otra página.',
      'También recibes fechas importantes, el significado de palabras, lectura en voz alta y descarga. ¡Eso es todo!',
    ],
  },
  ar: {
    howToUse: 'كيفية الاستخدام', welcomeTitle: 'هل هذه أول مرة لك هنا؟',
    welcomeSub: 'شاهد فيديو قصيرًا بلغتك لتتعلم كيفية استخدام DocBridge.',
    watch: '▶ شاهد كيف يعمل (45 ثانية)', skip: 'تخطي — ابدأ الترجمة',
    change: 'تغيير اللغة', close: 'تخطي', start: 'ابدأ الترجمة',
    again: 'شاهد مرة أخرى', play: 'تشغيل', pause: 'إيقاف مؤقت', restart: 'إعادة البدء',
    mute: 'كتم الصوت', unmute: 'تشغيل الصوت', next: 'التالي', prev: 'السابق',
    lines: [
      'مرحبًا بك في DocBridge. نترجم رسائلك ونشرحها بكلمات بسيطة.',
      'أولاً، التقط صورة لرسالتك. تأكد من أن جميع الكلمات واضحة.',
      'إذا كان بريدك يحتوي على صفحات أخرى، اضغط على الكاميرا مرة أخرى لإضافة كل صفحة.',
      'اختر لغتك، ثم اضغط على تحليل وترجمة.',
      'تحافظ ترجمتك على نفس سطور رسالتك. اضغط على التالي لرؤية الصفحة التالية.',
      'ستحصل أيضًا على المواعيد النهائية ومعاني الكلمات والقراءة بصوت عالٍ والتنزيل. هذا كل شيء!',
    ],
  },
  fr: {
    howToUse: "Comment l'utiliser", welcomeTitle: 'Première fois ici ?',
    welcomeSub: 'Regardez une courte vidéo dans votre langue pour apprendre à utiliser DocBridge.',
    watch: '▶ Voir comment ça marche (45 secondes)', skip: 'Passer — commencer à traduire',
    change: 'Changer de langue', close: 'Passer', start: 'Commencer à traduire',
    again: 'Revoir', play: 'Lecture', pause: 'Pause', restart: 'Recommencer',
    mute: 'Couper le son', unmute: 'Activer le son', next: 'Suivant', prev: 'Précédent',
    lines: [
      'Bienvenue sur DocBridge. Nous traduisons vos lettres et nous vous les expliquons avec des mots simples.',
      "D'abord, prenez une photo de votre lettre. Assurez-vous que tous les mots sont bien lisibles.",
      "Si votre courrier a plusieurs pages, touchez encore l'appareil photo pour ajouter chaque page.",
      'Choisissez votre langue, puis touchez Analyser et traduire.',
      'Votre traduction garde les mêmes lignes que votre lettre. Touchez Suivant pour voir la page suivante.',
      "Vous recevez aussi les dates importantes, le sens des mots, la lecture à voix haute et le téléchargement. C'est tout !",
    ],
  },
  pt: {
    howToUse: 'Como usar', welcomeTitle: 'Primeira vez aqui?',
    welcomeSub: 'Assista a um vídeo curto no seu idioma para aprender a usar o DocBridge.',
    watch: '▶ Veja como funciona (45 segundos)', skip: 'Pular — começar a traduzir',
    change: 'Mudar idioma', close: 'Pular', start: 'Começar a traduzir',
    again: 'Assistir de novo', play: 'Reproduzir', pause: 'Pausar', restart: 'Reiniciar',
    mute: 'Silenciar', unmute: 'Ativar som', next: 'Próximo', prev: 'Anterior',
    lines: [
      'Bem-vindo ao DocBridge. Traduzimos suas cartas e explicamos tudo com palavras simples.',
      'Primeiro, tire uma foto da sua carta. Veja se todas as palavras estão bem visíveis.',
      'Se a sua correspondência tiver mais páginas, toque na câmera de novo para adicionar cada página.',
      'Escolha o seu idioma e toque em Analisar e traduzir.',
      'A sua tradução mantém as mesmas linhas da sua carta. Toque em Próximo para ver a página seguinte.',
      'Você também recebe prazos, o significado das palavras, leitura em voz alta e download. É só isso!',
    ],
  },
  uk: {
    howToUse: 'Як користуватися', welcomeTitle: 'Ви тут вперше?',
    welcomeSub: 'Перегляньте коротке відео своєю мовою, щоб навчитися користуватися DocBridge.',
    watch: '▶ Дивитися, як це працює (45 секунд)', skip: 'Пропустити — почати переклад',
    change: 'Змінити мову', close: 'Пропустити', start: 'Почати переклад',
    again: 'Дивитися ще раз', play: 'Відтворити', pause: 'Пауза', restart: 'Спочатку',
    mute: 'Вимкнути звук', unmute: 'Увімкнути звук', next: 'Далі', prev: 'Назад',
    lines: [
      'Ласкаво просимо до DocBridge. Ми перекладаємо ваші листи й пояснюємо їх простими словами.',
      'Спочатку сфотографуйте свій лист. Переконайтеся, що всі слова добре видно.',
      'Якщо у вашій пошті є ще сторінки, натисніть камеру ще раз, щоб додати кожну сторінку.',
      'Виберіть свою мову, а потім натисніть «Аналізувати й перекласти».',
      'Ваш переклад зберігає ті самі рядки, що й ваш лист. Натисніть «Далі», щоб побачити наступну сторінку.',
      'Ви також отримаєте важливі дати, значення слів, читання вголос і завантаження. Оце й усе!',
    ],
  },
  ru: {
    howToUse: 'Как пользоваться', welcomeTitle: 'Вы здесь впервые?',
    welcomeSub: 'Посмотрите короткое видео на вашем языке, чтобы научиться пользоваться DocBridge.',
    watch: '▶ Посмотреть, как это работает (45 секунд)', skip: 'Пропустить — начать перевод',
    change: 'Сменить язык', close: 'Пропустить', start: 'Начать перевод',
    again: 'Посмотреть ещё раз', play: 'Играть', pause: 'Пауза', restart: 'Сначала',
    mute: 'Выключить звук', unmute: 'Включить звук', next: 'Далее', prev: 'Назад',
    lines: [
      'Добро пожаловать в DocBridge. Мы переводим ваши письма и объясняем их простыми словами.',
      'Сначала сфотографируйте своё письмо. Убедитесь, что все слова хорошо видны.',
      'Если в вашей почте есть ещё страницы, нажмите камеру ещё раз, чтобы добавить каждую страницу.',
      'Выберите свой язык, а затем нажмите «Анализировать и перевести».',
      'Ваш перевод сохраняет те же строки, что и ваше письмо. Нажмите «Далее», чтобы увидеть следующую страницу.',
      'Вы также получите важные даты, значения слов, чтение вслух и загрузку. Вот и всё!',
    ],
  },
  zh: {
    howToUse: '使用方法', welcomeTitle: '第一次来这里吗？',
    welcomeSub: '观看一段您语言的短视频，学习如何使用 DocBridge。',
    watch: '▶ 观看使用方法（45秒）', skip: '跳过 — 开始翻译',
    change: '更换语言', close: '跳过', start: '开始翻译',
    again: '再看一次', play: '播放', pause: '暂停', restart: '重新开始',
    mute: '静音', unmute: '取消静音', next: '下一步', prev: '上一步',
    lines: [
      '欢迎使用 DocBridge。我们翻译您的信件，并用简单的话向您解释。',
      '首先，拍下您信件的照片。请确保所有文字都清晰可见。',
      '如果您的邮件有多页，再点一次相机，添加每一页。',
      '选择您的语言，然后点“分析和翻译”。',
      '您的译文会保留与原信相同的行。点“下一步”查看下一页。',
      '您还会得到重要日期、词语解释、朗读和下载功能。就这么简单！',
    ],
  },
  hi: {
    howToUse: 'कैसे उपयोग करें', welcomeTitle: 'क्या आप यहाँ पहली बार आए हैं?',
    welcomeSub: 'DocBridge का उपयोग सीखने के लिए अपनी भाषा में एक छोटा वीडियो देखें।',
    watch: '▶ देखें कि यह कैसे काम करता है (45 सेकंड)', skip: 'छोड़ें — अनुवाद शुरू करें',
    change: 'भाषा बदलें', close: 'छोड़ें', start: 'अनुवाद शुरू करें',
    again: 'फिर से देखें', play: 'चलाएँ', pause: 'रोकें', restart: 'फिर से शुरू करें',
    mute: 'आवाज़ बंद करें', unmute: 'आवाज़ चालू करें', next: 'आगे', prev: 'पीछे',
    lines: [
      'DocBridge में आपका स्वागत है। हम आपके पत्रों का अनुवाद करते हैं और उन्हें आसान शब्दों में समझाते हैं।',
      'पहले, अपने पत्र की फ़ोटो लें। ध्यान दें कि सभी शब्द साफ़ दिखें।',
      'अगर आपकी डाक में और पेज हैं, तो हर पेज जोड़ने के लिए कैमरा फिर से दबाएँ।',
      'अपनी भाषा चुनें, फिर "विश्लेषण और अनुवाद करें" दबाएँ।',
      'आपका अनुवाद आपके पत्र की वही पंक्तियाँ रखता है। अगला पेज देखने के लिए "आगे" दबाएँ।',
      'आपको महत्वपूर्ण तारीख़ें, शब्दों के अर्थ, ज़ोर से पढ़ना और डाउनलोड भी मिलता है। बस इतना ही!',
    ],
  },
  tl: {
    howToUse: 'Paano gamitin', welcomeTitle: 'Bago ka ba rito?',
    welcomeSub: 'Manood ng maikling video sa iyong wika para matutunan kung paano gamitin ang DocBridge.',
    watch: '▶ Panoorin kung paano ito gumagana (45 segundo)', skip: 'Laktawan — simulan ang pagsasalin',
    change: 'Palitan ang wika', close: 'Laktawan', start: 'Simulan ang pagsasalin',
    again: 'Panoorin ulit', play: 'I-play', pause: 'I-pause', restart: 'Simulan ulit',
    mute: 'I-mute', unmute: 'I-unmute', next: 'Susunod', prev: 'Nakaraan',
    lines: [
      'Maligayang pagdating sa DocBridge. Isinasalin namin ang iyong mga liham at ipinapaliwanag ang mga ito sa simpleng salita.',
      'Una, kuhanan ng larawan ang iyong liham. Siguraduhing malinaw ang lahat ng salita.',
      'Kung may iba pang pahina ang iyong sulat, pindutin ulit ang camera para idagdag ang bawat pahina.',
      'Piliin ang iyong wika, pagkatapos ay pindutin ang Suriin at Isalin.',
      'Pinapanatili ng salin ang parehong mga linya ng iyong liham. Pindutin ang Susunod para makita ang susunod na pahina.',
      'Makukuha mo rin ang mahahalagang petsa, kahulugan ng mga salita, pagbasa nang malakas, at pag-download. Iyon lang!',
    ],
  },
  vi: {
    howToUse: 'Cách sử dụng', welcomeTitle: 'Bạn mới đến đây lần đầu?',
    welcomeSub: 'Xem một video ngắn bằng ngôn ngữ của bạn để học cách dùng DocBridge.',
    watch: '▶ Xem cách hoạt động (45 giây)', skip: 'Bỏ qua — bắt đầu dịch',
    change: 'Đổi ngôn ngữ', close: 'Bỏ qua', start: 'Bắt đầu dịch',
    again: 'Xem lại', play: 'Phát', pause: 'Tạm dừng', restart: 'Bắt đầu lại',
    mute: 'Tắt tiếng', unmute: 'Bật tiếng', next: 'Tiếp theo', prev: 'Quay lại',
    lines: [
      'Chào mừng bạn đến với DocBridge. Chúng tôi dịch thư của bạn và giải thích bằng những từ đơn giản.',
      'Trước tiên, hãy chụp ảnh lá thư của bạn. Hãy chắc chắn mọi chữ đều rõ ràng.',
      'Nếu thư của bạn có nhiều trang, hãy chạm vào máy ảnh lần nữa để thêm từng trang.',
      'Chọn ngôn ngữ của bạn, rồi chạm vào Phân tích và Dịch.',
      'Bản dịch giữ nguyên các dòng như lá thư của bạn. Chạm Tiếp theo để xem trang kế tiếp.',
      'Bạn cũng nhận được các ngày quan trọng, nghĩa của từ, đọc thành tiếng và tải xuống. Chỉ vậy thôi!',
    ],
  },
  ur: {
    howToUse: 'کیسے استعمال کریں', welcomeTitle: 'کیا آپ یہاں پہلی بار آئے ہیں؟',
    welcomeSub: 'DocBridge استعمال کرنا سیکھنے کے لیے اپنی زبان میں ایک مختصر ویڈیو دیکھیں۔',
    watch: '▶ دیکھیں یہ کیسے کام کرتا ہے (45 سیکنڈ)', skip: 'چھوڑیں — ترجمہ شروع کریں',
    change: 'زبان تبدیل کریں', close: 'چھوڑیں', start: 'ترجمہ شروع کریں',
    again: 'دوبارہ دیکھیں', play: 'چلائیں', pause: 'روکیں', restart: 'دوبارہ شروع کریں',
    mute: 'آواز بند کریں', unmute: 'آواز چالو کریں', next: 'اگلا', prev: 'پچھلا',
    lines: [
      'DocBridge میں خوش آمدید۔ ہم آپ کے خطوط کا ترجمہ کرتے ہیں اور انہیں آسان الفاظ میں سمجھاتے ہیں۔',
      'پہلے اپنے خط کی تصویر لیں۔ یقینی بنائیں کہ تمام الفاظ صاف نظر آئیں۔',
      'اگر آپ کی ڈاک میں مزید صفحات ہیں تو ہر صفحہ شامل کرنے کے لیے کیمرہ دوبارہ دبائیں۔',
      'اپنی زبان منتخب کریں، پھر "تجزیہ اور ترجمہ کریں" دبائیں۔',
      'آپ کا ترجمہ آپ کے خط کی وہی سطریں برقرار رکھتا ہے۔ اگلا صفحہ دیکھنے کے لیے "اگلا" دبائیں۔',
      'آپ کو اہم تاریخیں، الفاظ کے معنی، بلند آواز میں پڑھنا اور ڈاؤن لوڈ بھی ملتا ہے۔ بس اتنا ہی!',
    ],
  },
  ht: {
    howToUse: 'Kijan pou itilize', welcomeTitle: 'Se premye fwa ou vini isit la?',
    welcomeSub: 'Gade yon ti videyo nan lang ou pou aprann kijan pou itilize DocBridge.',
    watch: '▶ Gade kijan li fonksyone (45 segonn)', skip: 'Sote — kòmanse tradui',
    change: 'Chanje lang', close: 'Sote', start: 'Kòmanse tradui',
    again: 'Gade ankò', play: 'Jwe', pause: 'Poz', restart: 'Rekòmanse',
    mute: 'Koupe son', unmute: 'Mete son', next: 'Apre', prev: 'Anvan',
    lines: [
      'Byenveni sou DocBridge. Nou tradui lèt ou yo epi nou eksplike yo ak mo senp.',
      'Premyèman, pran yon foto lèt ou a. Asire w tout mo yo parèt byen klè.',
      'Si lapòs ou a gen plis paj, peze kamera a ankò pou ajoute chak paj.',
      'Chwazi lang ou, apre peze Analize epi Tradui.',
      'Tradiksyon an kenbe menm liy ak lèt ou a. Peze Apre pou wè pwochen paj la.',
      'Ou resevwa tou dat enpòtan yo, sans mo yo, lekti awotvwa, ak telechajman. Se tout!',
    ],
  },
  tr: {
    howToUse: 'Nasıl kullanılır', welcomeTitle: 'Buraya ilk kez mi geliyorsunuz?',
    welcomeSub: "DocBridge'u nasıl kullanacağınızı öğrenmek için kendi dilinizde kısa bir video izleyin.",
    watch: '▶ Nasıl çalıştığını izleyin (45 saniye)', skip: 'Atla — çeviriye başla',
    change: 'Dili değiştir', close: 'Atla', start: 'Çeviriye başla',
    again: 'Tekrar izle', play: 'Oynat', pause: 'Duraklat', restart: 'Baştan başla',
    mute: 'Sesi kapat', unmute: 'Sesi aç', next: 'Sonraki', prev: 'Önceki',
    lines: [
      "DocBridge'a hoş geldiniz. Mektuplarınızı çeviriyor ve basit kelimelerle açıklıyoruz.",
      'Önce mektubunuzun fotoğrafını çekin. Tüm kelimelerin net göründüğünden emin olun.',
      'Postanızda daha fazla sayfa varsa, her sayfayı eklemek için kameraya tekrar dokunun.',
      "Dilinizi seçin, ardından Analiz Et ve Çevir'e dokunun.",
      'Çeviriniz, mektubunuzdaki satırların aynısını korur. Sonraki sayfayı görmek için Sonraki\'ye dokunun.',
      'Ayrıca önemli tarihleri, kelime anlamlarını, sesli okumayı ve indirmeyi de alırsınız. Hepsi bu!',
    ],
  },
};

function guideStrings() {
  return GUIDE_STRINGS[state.uiLang] || GUIDE_STRINGS.en;
}

function guideLocale() {
  return GUIDE_LOCALES[state.uiLang] || 'en-US';
}

function isGuideDone() {
  try {
    return localStorage.getItem(STORAGE_KEY_GUIDE_DONE) === '1';
  } catch {
    return false;
  }
}

function markGuideDone() {
  try {
    localStorage.setItem(STORAGE_KEY_GUIDE_DONE, '1');
  } catch {
    // Private mode etc.: guide may reappear next visit, harmless.
  }
}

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
  updateGuideLabels();

  renderFilePreviews();
  if (state.lastPayload) {
    renderResults(state.lastPayload, state.lastTargetLanguage);
    updatePager();
  }
}

function openLanguageModal() {
  // Normal language change (header button): language step only.
  state.welcomeFlow = false;
  els.welcomeLangStep.classList.remove('hidden');
  els.welcomeChoiceStep.classList.add('hidden');
  els.languageModal.classList.remove('hidden');
}

function closeLanguageModal() {
  els.languageModal.classList.add('hidden');
  state.welcomeFlow = false;
}

// First visit: one welcome flow in the language modal — pick a language,
// then choose Watch or Skip. Returning visitors (guide flag set) never
// see it. Existing users who already saved a language go straight to
// the Watch/Skip choice in that language.
function openWelcomeFlow() {
  state.welcomeFlow = true;
  els.languageModal.classList.remove('hidden');
  if (localStorage.getItem(STORAGE_KEY_UI_LANG)) {
    showWelcomeChoice();
  } else {
    els.welcomeLangStep.classList.remove('hidden');
    els.welcomeChoiceStep.classList.add('hidden');
  }
}

function showWelcomeChoice() {
  updateGuideLabels();
  els.welcomeLangStep.classList.add('hidden');
  els.welcomeChoiceStep.classList.remove('hidden');
  els.welcomeWatchBtn.focus();
}

// Closing the modal any way during the welcome flow = skip: remember it
// so the welcome never shows again, and go straight to the tool.
function dismissLanguageModal() {
  if (!localStorage.getItem(STORAGE_KEY_UI_LANG)) {
    localStorage.setItem(STORAGE_KEY_UI_LANG, state.uiLang);
  }
  if (state.welcomeFlow) {
    markGuideDone();
  }
  closeLanguageModal();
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
      if (state.welcomeFlow) {
        // Language chosen: now offer the how-to video in that language.
        showWelcomeChoice();
      } else {
        closeLanguageModal();
      }
    });

    els.langGrid.appendChild(btn);
  }
}

// --- How-to guide player -------------------------------------------------
const guide = {
  open: false,
  scene: 0,
  playing: false,
  muted: false,
  ended: false,
  timer: null,
  progressTimer: null,
  sceneStartedAt: 0,
  estDuration: 7000,
  speechToken: 0,
  returnFocus: null,
};

function guideReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function updateGuideLabels() {
  const s = guideStrings();
  els.howToUseLabel.textContent = s.howToUse;
  els.welcomeTitle.textContent = s.welcomeTitle;
  els.welcomeSub.textContent = s.welcomeSub;
  els.welcomeWatchBtn.textContent = s.watch;
  els.welcomeSkipBtn.textContent = s.skip;
  els.welcomeChangeLangBtn.textContent = `🌐 ${s.change}`;
  els.guideCloseBtn.textContent = `${s.close} ✕`;
  els.guideStartBtn.textContent = s.start;
  els.guideAgainBtn.textContent = s.again;
  els.guidePrevLabel.textContent = s.prev;
  els.guideNextLabel.textContent = s.next;
  els.guideRestartLabel.textContent = s.restart;
  els.guideMuteLabel.textContent = guide.muted ? s.unmute : s.mute;
  els.guideMuteBtn.setAttribute('aria-pressed', String(guide.muted));
  els.guidePlayPauseBtn.textContent = guide.playing ? `❚❚ ${s.pause}` : `▶ ${s.play}`;
  els.guideMockAnalyze.textContent = t('analyzeBtn');
  els.guideMockNext.textContent = s.next;
  if (guide.open && !guide.ended) {
    els.guideCaption.textContent = s.lines[guide.scene] || '';
  }
}

function buildGuideDots() {
  clearList(els.guideDots);
  guideStrings().lines.forEach((_, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'guide-dot';
    dot.setAttribute('aria-label', `${i + 1} / ${guideStrings().lines.length}`);
    dot.addEventListener('click', () => goToGuideScene(i));
    els.guideDots.appendChild(dot);
  });
}

function guideSceneEstimate(line) {
  // Rough speaking time; used for progress + muted/no-voice timing.
  // Chinese packs more speech per character, so weight it higher.
  const chars = line.length * (state.uiLang === 'zh' ? 2.4 : 1);
  return Math.min(9000, Math.max(6000, 4200 + chars * 38));
}

function clearGuideTimers() {
  if (guide.timer) clearTimeout(guide.timer);
  if (guide.progressTimer) clearInterval(guide.progressTimer);
  guide.timer = null;
  guide.progressTimer = null;
}

function cancelGuideSpeech() {
  guide.speechToken += 1;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

// Voices load asynchronously in some browsers. If the list is empty,
// wait briefly for voiceschanged so we can pick a matching voice;
// cap the wait so narration still starts inside the user's tap.
function waitForVoices() {
  if (!('speechSynthesis' in window)) return Promise.resolve();
  if (window.speechSynthesis.getVoices().length > 0) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => resolve();
    window.speechSynthesis.addEventListener?.('voiceschanged', done, { once: true });
    setTimeout(done, 600);
  });
}

// Speak the current scene line in the selected language. Returns true
// if narration was started. A voice is only assigned when its lang
// matches the locale/language — never an English voice for other text.
async function speakGuideScene(token) {
  if (guide.muted || !('speechSynthesis' in window)) return false;
  await waitForVoices();
  // Small gap after cancel() so Safari doesn't drop the new utterance.
  await new Promise((resolve) => setTimeout(resolve, 40));
  if (token !== guide.speechToken || !guide.open || !guide.playing) return false;
  const locale = guideLocale();
  const utter = new SpeechSynthesisUtterance(guideStrings().lines[guide.scene]);
  utter.lang = locale;
  // Tagalog voices register as tl-PH on some devices, fil-PH on others;
  // same language, so accept either code.
  const voice = pickVoice(locale) || (locale === 'fil-PH' ? pickVoice('tl-PH') : null);
  if (voice) utter.voice = voice;
  utter.rate = 0.95;
  utter.pitch = 1;
  utter.onend = () => {
    if (token !== guide.speechToken || !guide.playing) return;
    // Advance when narration ends, but keep each scene on screen at
    // least ~4.5s so the visual registers.
    const elapsed = Date.now() - guide.sceneStartedAt;
    const wait = Math.max(0, 4500 - elapsed);
    guide.timer = setTimeout(() => advanceGuideScene(token), wait);
  };
  utter.onerror = () => {
    if (token !== guide.speechToken || !guide.playing) return;
    // Narration failed (e.g. no voice for this language): fall back to
    // timed advance so captions still play like a video.
    const elapsed = Date.now() - guide.sceneStartedAt;
    guide.timer = setTimeout(
      () => advanceGuideScene(token),
      Math.max(0, guide.estDuration - elapsed),
    );
  };
  window.speechSynthesis.speak(utter);
  return true;
}

function advanceGuideScene(token) {
  if (token !== guide.speechToken || !guide.open || !guide.playing) return;
  if (guide.scene >= guideStrings().lines.length - 1) {
    endGuide();
  } else {
    showGuideScene(guide.scene + 1);
  }
}

function updateGuideProgress() {
  const total = guideStrings().lines.length;
  let fraction;
  if (guide.ended) {
    fraction = 1;
  } else if (guide.playing) {
    const elapsed = Date.now() - guide.sceneStartedAt;
    fraction = (guide.scene + Math.min(1, elapsed / guide.estDuration)) / total;
  } else {
    fraction = guide.scene / total;
  }
  els.guideProgressFill.style.width = `${Math.round(fraction * 100)}%`;
}

function showGuideScene(index) {
  const lines = guideStrings().lines;
  guide.scene = Math.min(lines.length - 1, Math.max(0, index));
  guide.ended = false;
  els.guideEnd.classList.add('hidden');
  els.guideCaption.classList.remove('hidden');
  els.guideControls.classList.remove('hidden');
  els.guideStage.querySelectorAll('.guide-scene').forEach((sceneEl) => {
    const isActive = Number(sceneEl.dataset.scene) === guide.scene;
    sceneEl.classList.toggle('active', isActive);
    if (isActive) {
      // Restart CSS animations for this scene.
      sceneEl.classList.remove('scene-anim');
      void sceneEl.offsetWidth;
      sceneEl.classList.add('scene-anim');
    }
  });
  els.guideCaption.textContent = lines[guide.scene];
  els.guideCounter.textContent = `${guide.scene + 1} / ${lines.length}`;
  els.guideDots.querySelectorAll('.guide-dot').forEach((dot, i) => {
    dot.classList.toggle('active', i === guide.scene);
  });
  els.guidePrevBtn.disabled = guide.scene === 0;
  // Next stays enabled on the last scene: it leads to the end screen
  // (important in reduced-motion step-through mode).
  els.guideNextBtn.disabled = false;
  guide.estDuration = guideSceneEstimate(lines[guide.scene]);
  guide.sceneStartedAt = Date.now();
  clearGuideTimers();
  cancelGuideSpeech();
  updateGuideProgress();
  updateGuideLabels();

  if (!guide.playing) return;
  const token = guide.speechToken;
  // Max-duration guard: never stay on a scene longer than estimate + 3s,
  // even if the voice hangs. Narration end normally advances sooner.
  guide.timer = setTimeout(() => advanceGuideScene(token), guide.estDuration + 3000);
  guide.progressTimer = setInterval(updateGuideProgress, 150);
  speakGuideScene(token).then((started) => {
    if (!started && token === guide.speechToken && guide.playing) {
      // Muted or no speech support: timed advance at estimate.
      clearTimeout(guide.timer);
      const elapsed = Date.now() - guide.sceneStartedAt;
      guide.timer = setTimeout(
        () => advanceGuideScene(token),
        Math.max(0, guide.estDuration - elapsed),
      );
    }
  });
}

function goToGuideScene(index) {
  if (!guide.open) return;
  showGuideScene(index);
}

function endGuide() {
  guide.playing = false;
  guide.ended = true;
  clearGuideTimers();
  cancelGuideSpeech();
  els.guideEnd.classList.remove('hidden');
  els.guideCaption.classList.add('hidden');
  els.guideControls.classList.add('hidden');
  els.guideCounter.textContent = `${guideStrings().lines.length} / ${guideStrings().lines.length}`;
  els.guideDots.querySelectorAll('.guide-dot').forEach((dot) => dot.classList.add('active'));
  updateGuideProgress();
  updateGuideLabels();
  els.guideStartBtn.focus();
}

function playGuide() {
  guide.playing = true;
  updateGuideLabels();
  // Resume restarts the current scene's narration from the beginning.
  showGuideScene(guide.ended ? 0 : guide.scene);
}

function pauseGuide() {
  guide.playing = false;
  clearGuideTimers();
  cancelGuideSpeech();
  updateGuideProgress();
  updateGuideLabels();
}

function openGuide() {
  guide.returnFocus = document.activeElement;
  guide.open = true;
  guide.muted = false;
  buildGuideDots();
  els.guideOverlay.classList.remove('hidden');
  updateGuideLabels();
  if (guideReducedMotion()) {
    // Static steps with Next/Previous; narration only if they press Play.
    guide.playing = false;
    showGuideScene(0);
    els.guideNextBtn.focus();
  } else {
    guide.playing = true;
    showGuideScene(0);
    els.guidePlayPauseBtn.focus();
  }
}

function closeGuide({ focusTool = false } = {}) {
  if (!guide.open) return;
  guide.open = false;
  guide.playing = false;
  clearGuideTimers();
  cancelGuideSpeech();
  els.guideOverlay.classList.add('hidden');
  markGuideDone();
  if (focusTool) {
    els.takePhotoBtn.focus();
  } else if (guide.returnFocus?.focus) {
    guide.returnFocus.focus();
  }
  guide.returnFocus = null;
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
  }
  // First visit only: welcome flow (language pick, then Watch/Skip).
  // Returning visitors go straight to the tool.
  if (!isGuideDone()) {
    openWelcomeFlow();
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
els.closeLangModalBtn.addEventListener('click', dismissLanguageModal);

els.languageModal.addEventListener('click', (e) => {
  if (e.target === els.languageModal) {
    dismissLanguageModal();
  }
});

els.modalOtherLangBtn.addEventListener('click', () => {
  const custom = els.modalOtherLangInput.value.trim();
  if (!custom) return;
  localStorage.setItem(STORAGE_KEY_UI_LANG, state.uiLang);
  setTargetLanguageValue(custom);
  if (state.welcomeFlow) {
    showWelcomeChoice();
  } else {
    closeLanguageModal();
  }
});

// Welcome choice: Watch starts the guide in the chosen language;
// Skip goes straight to the tool and the welcome never shows again.
els.welcomeWatchBtn.addEventListener('click', () => {
  markGuideDone();
  closeLanguageModal();
  openGuide();
});
els.welcomeSkipBtn.addEventListener('click', () => {
  dismissLanguageModal();
  els.takePhotoBtn.focus();
});
els.welcomeChangeLangBtn.addEventListener('click', () => {
  els.welcomeChoiceStep.classList.add('hidden');
  els.welcomeLangStep.classList.remove('hidden');
});

// "How to use" reopens the guide anytime in the current UI language;
// it does not reset the first-visit flag.
els.howToUseBtn.addEventListener('click', openGuide);
els.guideCloseBtn.addEventListener('click', () => closeGuide());
els.guideOverlay.addEventListener('click', (e) => {
  if (e.target === els.guideOverlay) closeGuide();
});
els.guidePlayPauseBtn.addEventListener('click', () => {
  if (guide.playing) {
    pauseGuide();
  } else {
    playGuide();
  }
});
els.guidePrevBtn.addEventListener('click', () => goToGuideScene(guide.scene - 1));
els.guideNextBtn.addEventListener('click', () => {
  if (guide.scene >= guideStrings().lines.length - 1) {
    endGuide();
  } else {
    goToGuideScene(guide.scene + 1);
  }
});
els.guideRestartBtn.addEventListener('click', () => {
  guide.playing = true;
  showGuideScene(0);
});
els.guideMuteBtn.addEventListener('click', () => {
  guide.muted = !guide.muted;
  updateGuideLabels();
  if (guide.playing && !guide.ended) {
    // Restart current scene: muted = timed captions, unmuted = narration.
    showGuideScene(guide.scene);
  }
});
els.guideStartBtn.addEventListener('click', () => closeGuide({ focusTool: true }));
els.guideAgainBtn.addEventListener('click', () => {
  guide.playing = !guideReducedMotion();
  showGuideScene(0);
  els.guidePlayPauseBtn.focus();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (guide.open) {
    closeGuide();
  } else if (!els.languageModal.classList.contains('hidden')) {
    dismissLanguageModal();
  }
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
