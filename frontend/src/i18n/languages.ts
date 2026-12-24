/** Every language Rahal speaks, with its own name and direction. */
export const LANGUAGES = {
  ar: { name: "العربية", dir: "rtl" },
  ur: { name: "اردو", dir: "rtl" },
  fa: { name: "فارسی", dir: "rtl" },
  en: { name: "English", dir: "ltr" },
  es: { name: "Español", dir: "ltr" },
  tr: { name: "Türkçe", dir: "ltr" },
  fr: { name: "Français", dir: "ltr" },
  id: { name: "Indonesia", dir: "ltr" },
} as const;

export type Locale = keyof typeof LANGUAGES;
export const locales = Object.keys(LANGUAGES) as Locale[];
