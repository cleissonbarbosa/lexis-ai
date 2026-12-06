export const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
export const STORAGE_KEY = "lexis-ai-sign-language";
export const SETTINGS_STORAGE_KEY = "lexis-ai-settings";
export const PHRASES_STORAGE_KEY = "lexis-ai-saved-phrases";
export const MASTERY_STORAGE_KEY = "lexis-ai-practice-mastery";
export const FALLBACK_LOCALE = "en";

export const UI_LOCALES = [
  { id: "auto", label: "Auto (idioma da língua de sinais)" },
  { id: "pt-BR", label: "Português (Brasil)" },
  { id: "en", label: "English" },
  { id: "pt-PT", label: "Português (Portugal)" },
  { id: "ja", label: "日本語" },
  { id: "zh-CN", label: "简体中文" },
  { id: "ur", label: "اردو (RTL)" }
];

export const SETTING_PRESETS = {
  beginner: {
    holdDurationMs: 2000,
    minConfidence: 0.68,
    autoAddConfidence: 0.74,
    cooldownMs: 1200,
    detectionSmoothing: 5
  },
  balanced: {
    holdDurationMs: 1500,
    minConfidence: 0.65,
    autoAddConfidence: 0.70,
    cooldownMs: 900,
    detectionSmoothing: 3
  },
  fast: {
    holdDurationMs: 900,
    minConfidence: 0.60,
    autoAddConfidence: 0.66,
    cooldownMs: 500,
    detectionSmoothing: 2
  }
};

export const DEFAULT_SETTINGS = {
  holdDurationMs: 1500,
  minConfidence: 0.65,
  autoAddConfidence: 0.70,
  cooldownMs: 900,
  detectionSmoothing: 3,
  darkMode: false,
  highContrast: false,
  soundFeedback: true,
  hapticFeedback: true,
  uiLocale: "auto",
  dominantHand: "auto", // "auto" | "Right" | "Left"
  mirrorCamera: true,
  showSkeleton: true,
  showFramingGuide: true,
  cameraQuality: "balanced", // "eco" | "balanced" | "high"
  handsFreeSpaceMs: 0, // 0 = disabled, otherwise ms without hand to auto-insert space
  handsFreeGestures: false,
  autoSpeakWord: false,
  ttsVoice: "",
  ttsRate: 0.95,
  ttsPitch: 1.0,
  sentenceFontSize: 100, // percentage 85-160
  debugMode: false
};

export const SIGN_LANGUAGES = [
  {
    id: "libras",
    locale: "pt-BR",
    support: "core",
    available: true,
    label: "Libras (Língua Brasileira de Sinais)"
  },
  {
    id: "asl",
    locale: "en",
    support: "core",
    available: true,
    label: "ASL (American Sign Language)"
  },
  {
    id: "bsl",
    locale: "en",
    support: "experimental",
    available: true,
    label: "BSL (British Sign Language — 2 mãos)"
  },
  {
    id: "lgp",
    locale: "pt-PT",
    support: "experimental",
    available: true,
    label: "LGP (Língua Gestual Portuguesa)"
  },
  {
    id: "ipsl",
    locale: "ur",
    support: "experimental",
    available: false,
    label: "Indo-Pakistani Sign Language"
  },
  {
    id: "csl",
    locale: "zh-CN",
    support: "experimental",
    available: false,
    label: "Chinese Sign Language (Zhōngguó Shǒuyǔ)"
  },
  {
    id: "jsl",
    locale: "ja",
    support: "experimental",
    available: false,
    label: "Japanese Sign Language (Nihon Shūwa)"
  }
];
