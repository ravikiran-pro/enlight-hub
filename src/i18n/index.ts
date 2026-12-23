import { TA } from './ta';

/**
 * Interface languages. The English sentence is the key, so screens stay readable
 * and a missing translation falls back to English instead of showing a code.
 * Pure TypeScript: domain code may use it.
 */
export type Language = 'en' | 'ta';

export const LANGUAGES: Array<{ id: Language; label: string }> = [
  { id: 'en', label: 'English' },
  { id: 'ta', label: 'தமிழ்' },
];

const TABLES: Record<Language, Record<string, string>> = { en: {}, ta: TA };

let current: Language = 'en';

export function setLanguage(lang: Language): void {
  current = lang;
}

export function getLanguage(): Language {
  return current;
}

/** Translate a sentence. `{name}` parts are filled from `vars` after translation. */
export function t(text: string, vars?: Record<string, string | number>): string {
  const base = TABLES[current][text] ?? text;
  if (!vars) return base;
  return base.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? String(vars[key]) : whole));
}
