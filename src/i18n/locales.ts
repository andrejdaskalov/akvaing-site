// Single source of truth for the site languages.
// To add a language: add it here, add src/i18n/translations.<code>.json (+ register it in intl.js),
// and fill in the new language group on projects in /admin. Pages and the Tina form pick it up from here.
export const LOCALES = ["mk", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "mk";

// Label shown above each language group in the CMS.
export const LOCALE_LABELS: Record<Locale, string> = {
  mk: "Македонски (mk)",
  en: "English (en)",
};
