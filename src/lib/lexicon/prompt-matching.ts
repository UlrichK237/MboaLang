/**
 * Normalise un libellé français (invite ou traduction) pour comparer "Bonjour (le matin)" et "bonjour",
 * "L'eau" et "eau", etc. Cette logique doit rester identique à la fonction SQL normalize_prompt_label.
 */
const LEADING_ARTICLE =
  /^(de la|de l|du|des|de|d|le|la|les|l|un|une|mon|ma|mes|ton|ta|tes|son|sa|ses) /;

export function normalizePromptLabel(input: string | null | undefined): string {
  const base = (input ?? '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return base.replace(LEADING_ARTICLE, '').trim();
}
