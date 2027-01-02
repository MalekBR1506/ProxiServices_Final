export const LANGUAGES = ['fr', 'ar', 'en'] as const;
export type AppLanguage = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: AppLanguage = 'fr';

// 'ar' -> 'ar', 'en' -> 'en', 'fr', anything else, null or undefined -> 'fr'.
export function pickLanguage(code: string | null | undefined): AppLanguage {
  const language = (code ?? '').toLowerCase().split(/[-_]/)[0];
  return LANGUAGES.find((candidate) => candidate === language) ?? DEFAULT_LANGUAGE;
}

// Each language written in itself, in the picker: never translated, so a person can always find theirs.
export const LANGUAGE_NAMES: Record<AppLanguage, string> = {
  fr: 'Français',
  ar: 'العربية',
  en: 'English',
};
