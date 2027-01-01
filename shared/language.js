import { messages } from "../src/locales.js";
export const languages = {
  en: "English",
  fr: "Français",
  de: "Deutsch",
  es: "Español",
  pt: "Português",
  it: "Italiano",
};
export function supportedLanguage(value) {
  const code = String(value || "")
    .trim()
    .toLowerCase()
    .split(/[-_]/)[0];
  return Object.hasOwn(languages, code) ? code : null;
}
export function chooseLanguage({
  requested,
  remembered,
  browserLanguages = [],
} = {}) {
  return (
    supportedLanguage(requested) ||
    supportedLanguage(remembered) ||
    browserLanguages.map(supportedLanguage).find(Boolean) ||
    "en"
  );
}
export function translateUI(key, locale = "en", values = {}) {
  return (messages[locale]?.[key] || key).replace(
    /\{(\w+)\}/g,
    (match, name) =>
      Object.hasOwn(values, name) ? String(values[name]) : match,
  );
}

export function languageName(code, locale = "en") {
  try {
    return new Intl.DisplayNames([locale], { type: "language" }).of(
      supportedLanguage(code) || "en",
    );
  } catch {
    return languages[supportedLanguage(code) || "en"];
  }
}
