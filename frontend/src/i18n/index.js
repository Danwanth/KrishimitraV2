// Interface language (English / Malayalam). Text from the API (schemes, advisories, news) is not translated here.
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import ml from "./ml.json";

export const LANGUAGES = [
  { code: "en", label: "English", short: "EN" },
  { code: "ml", label: "മലയാളം", short: "മല" },
];
const STORAGE_KEY = "km_lang";

function savedLanguage() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return LANGUAGES.some((l) => l.code === v) ? v : "en";
  } catch {
    return "en";
  }
}

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ml: { translation: ml } },
  lng: savedLanguage(),
  fallbackLng: "en",                 // a missing Malayalam line shows in English
  interpolation: { escapeValue: false },
  returnNull: false,
});

const applyHtmlLang = (lng) => { document.documentElement.lang = lng; };
applyHtmlLang(i18n.language);
i18n.on("languageChanged", (lng) => {
  applyHtmlLang(lng);
  try { localStorage.setItem(STORAGE_KEY, lng); } catch { /* private mode: keep for this visit only */ }
});

// Locale for dates and numbers: Malayalam month names, normal digits.
export const dateLocale = () => (i18n.language === "ml" ? "ml-IN" : "en-IN");
export const formatDate = (value, options) => new Date(value).toLocaleDateString(dateLocale(), options);
export const formatDateTime = (value, options) => new Date(value).toLocaleString(dateLocale(), options);

export default i18n;
