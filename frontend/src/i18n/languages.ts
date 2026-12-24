/** Every language Rahal speaks, with its own name and direction. */
export const LANGUAGES = {
  ar: { name: "العربية", dir: "rtl" },
  en: { name: "English", dir: "ltr" },
} as const;

export type Locale = keyof typeof LANGUAGES;
export const locales = Object.keys(LANGUAGES) as Locale[];
