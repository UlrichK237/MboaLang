import type {Language} from './types';

export const CURRENT_LANGUAGE_STORAGE_KEY = 'mboalang-current-language';

export function getStoredCurrentLanguageId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(CURRENT_LANGUAGE_STORAGE_KEY);
    return value && value.trim().length > 0 ? value : null;
  } catch {
    return null;
  }
}

export function setStoredCurrentLanguageId(languageId: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (languageId.trim().length > 0) {
      window.localStorage.setItem(CURRENT_LANGUAGE_STORAGE_KEY, languageId);
    } else {
      window.localStorage.removeItem(CURRENT_LANGUAGE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors (private mode / quota)
  }
}

export function resolveCurrentLanguageId(
  languages: Pick<Language, 'id'>[],
  preferredId?: string | null,
): string {
  if (languages.length === 0) return '';
  if (preferredId && languages.some((l) => l.id === preferredId)) {
    return preferredId;
  }
  const stored = getStoredCurrentLanguageId();
  if (stored && languages.some((l) => l.id === stored)) {
    return stored;
  }
  return languages[0].id;
}

export function getLanguageMonogram(
  lang: Pick<Language, 'native_name' | 'name'>,
): string {
  const raw = (lang.native_name || lang.name || '')
    .replace(/^\[EXEMPLE\]\s*/i, '')
    .trim();
  const letters = Array.from(raw).filter((ch) => /[\p{L}\p{N}]/u.test(ch));
  if (letters.length >= 2) {
    return `${letters[0].toUpperCase()}${letters[1].toLowerCase()}`;
  }
  if (letters.length === 1) {
    return letters[0].toUpperCase();
  }
  return 'ML';
}
