import type {Category, LanguagePrompt} from './types';

export const UNASSIGNED_THEME_ID = '__general__';

export interface SayItThemeSummary {
  id: string;
  name: string;
  totalPrompts: number;
  doneCount: number;
  remainingCount: number;
  answerCount: number;
  progressPercent: number;
  completed: boolean;
  /** Prompts that nobody has answered yet and that this user has not skipped, by position. */
  remainingPrompts: LanguagePrompt[];
}

function skippedStorageKey(userId: string, languageId: string): string {
  return `mboalang:sayit:skipped:${userId}:${languageId}`;
}

export function getSkippedPromptIds(
  userId: string,
  languageId: string,
): string[] {
  if (typeof window === 'undefined' || !userId || !languageId) return [];
  try {
    const raw = window.localStorage.getItem(
      skippedStorageKey(userId, languageId),
    );
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export function saveSkippedPromptIds(
  userId: string,
  languageId: string,
  ids: string[],
): void {
  if (typeof window === 'undefined' || !userId || !languageId) return;
  try {
    const unique = Array.from(new Set(ids));
    window.localStorage.setItem(
      skippedStorageKey(userId, languageId),
      JSON.stringify(unique),
    );
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function addSkippedPromptId(
  userId: string,
  languageId: string,
  promptId: string,
): string[] {
  const existing = getSkippedPromptIds(userId, languageId);
  if (existing.includes(promptId)) return existing;
  const next = [...existing, promptId];
  saveSkippedPromptIds(userId, languageId, next);
  return next;
}

export function clearSkippedPromptIds(
  userId: string,
  languageId: string,
): void {
  if (typeof window === 'undefined' || !userId || !languageId) return;
  try {
    window.localStorage.removeItem(skippedStorageKey(userId, languageId));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Trie les invites en privilégiant celles qui ont le moins de réponses
 * non rejetées, puis par position croissante, puis par identifiant.
 */
export function sortPromptsByNeed(
  prompts: LanguagePrompt[],
  answerCounts: Record<string, number>,
): LanguagePrompt[] {
  return [...prompts].sort((a, b) => {
    const countDiff = (answerCounts[a.id] ?? 0) - (answerCounts[b.id] ?? 0);
    if (countDiff !== 0) return countDiff;
    const posDiff = a.position - b.position;
    if (posDiff !== 0) return posDiff;
    return a.id.localeCompare(b.id);
  });
}

export function buildThemeSummaries(options: {
  prompts: LanguagePrompt[];
  categories: Category[];
  answeredIds: Set<string>;
  skippedIds: Set<string>;
  answerCounts: Record<string, number>;
  locale: 'fr' | 'en';
  generalLabel: string;
}): SayItThemeSummary[] {
  const {
    prompts,
    categories,
    answeredIds,
    skippedIds,
    answerCounts,
    locale,
    generalLabel,
  } = options;

  const grouped = new Map<string, LanguagePrompt[]>();
  for (const prompt of prompts) {
    const key = prompt.category_id ?? UNASSIGNED_THEME_ID;
    const list = grouped.get(key) ?? [];
    list.push(prompt);
    grouped.set(key, list);
  }

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const summaries: SayItThemeSummary[] = [];

  for (const [themeId, themePrompts] of grouped.entries()) {
    const cat =
      themeId === UNASSIGNED_THEME_ID ? undefined : categoryById.get(themeId);
    const name = cat
      ? locale === 'en'
        ? cat.name_en || cat.name_fr
        : cat.name_fr
      : generalLabel;

    const totalPrompts = themePrompts.length;
    const remainingPrompts = sortPromptsByNeed(
      themePrompts.filter(
        (p) =>
          !answeredIds.has(p.id) &&
          !skippedIds.has(p.id) &&
          // Déjà traitée par quelqu'un (Dis-le, Contribuer, Saisie rapide ou import en masse) : on ne la repose pas
          (answerCounts[p.id] ?? 0) === 0,
      ),
      answerCounts,
    );
    const remainingCount = remainingPrompts.length;
    const doneCount = Math.max(0, totalPrompts - remainingCount);
    const answerCount = themePrompts.reduce(
      (sum, p) => sum + (answerCounts[p.id] ?? 0),
      0,
    );
    const progressPercent =
      totalPrompts > 0 ? Math.round((doneCount / totalPrompts) * 100) : 0;

    summaries.push({
      id: themeId,
      name,
      totalPrompts,
      doneCount,
      remainingCount,
      answerCount,
      progressPercent,
      completed: remainingCount === 0,
      remainingPrompts,
    });
  }

  return summaries.sort((a, b) => {
    if (a.id === UNASSIGNED_THEME_ID && b.id !== UNASSIGNED_THEME_ID) return 1;
    if (b.id === UNASSIGNED_THEME_ID && a.id !== UNASSIGNED_THEME_ID) return -1;
    return a.name.localeCompare(b.name, locale);
  });
}

export function buildPromptsCsvExport(
  prompts: LanguagePrompt[],
  categories: Category[],
): string {
  const categorySlugById = new Map(categories.map((c) => [c.id, c.slug]));
  const escapeCell = (value: string): string => {
    const normalized = value.normalize('NFC');
    const safe = /^[=+\-@\t\r]/.test(normalized)
      ? `'${normalized}`
      : normalized;
    if (/[",\n\r]/.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };

  const sorted = [...prompts].sort((a, b) => a.position - b.position);
  const lines = ['\uFEFFtext_fr,text_en,category_slug,position'];
  for (const prompt of sorted) {
    const slug = prompt.category_id
      ? (categorySlugById.get(prompt.category_id) ?? '')
      : '';
    lines.push(
      [
        prompt.text_fr,
        prompt.text_en ?? '',
        slug,
        String(prompt.position),
      ]
        .map(escapeCell)
        .join(','),
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}
