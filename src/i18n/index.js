import en from './locales/en';

export const SUPPORTED_LOCALES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
];

const LOADERS = {
  ta: () => import('./locales/ta'),
  hi: () => import('./locales/hi'),
  te: () => import('./locales/te'),
  ml: () => import('./locales/ml'),
  kn: () => import('./locales/kn'),
};

const loadedBundles = { en };

export function detectDeviceLocale() {
  try {
    const saved = localStorage.getItem('dobbypay_ui_locale');
    if (saved && (saved === 'en' || LOADERS[saved])) return saved;
    const nav = String(navigator.language || 'en').slice(0, 2).toLowerCase();
    return LOADERS[nav] ? nav : 'en';
  } catch {
    return 'en';
  }
}

export async function loadLocaleBundle(code) {
  if (code === 'en' || loadedBundles[code]) return loadedBundles[code] || en;
  const loader = LOADERS[code];
  if (!loader) return en;
  try {
    const mod = await loader();
    loadedBundles[code] = mod.default || mod;
    return loadedBundles[code];
  } catch {
    return en;
  }
}

export function translateKey(locale, key, fallback = '') {
  const bundle = loadedBundles[locale] || en;
  return bundle[key] || en[key] || fallback || key;
}

export function formatLocaleNumber(num, locale = 'en') {
  try {
    return new Intl.NumberFormat(locale).format(Number(num) || 0);
  } catch {
    return String(num);
  }
}

export function formatLocaleDate(dateInput, locale = 'en') {
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(dateInput));
  } catch {
    return String(dateInput || '');
  }
}

export async function auditMissingTranslations() {
  const baseKeys = Object.keys(en);
  const report = {};
  for (const loc of SUPPORTED_LOCALES) {
    if (loc.code === 'en') continue;
    const b = await loadLocaleBundle(loc.code);
    report[loc.code] = baseKeys.filter((k) => !b[k]);
  }
  return report;
}
