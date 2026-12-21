import type {Entry} from './types';
import {foldForSearch, normalizeNFC} from './unicode';

function trigramSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const makeGrams = (str: string) => {
    const padded = `  ${str} `;
    const grams = new Set<string>();
    for (let i = 0; i <= padded.length - 3; i++) {
      grams.add(padded.slice(i, i + 3));
    }
    return grams;
  };
  const gA = makeGrams(a);
  const gB = makeGrams(b);
  let intersection = 0;
  for (const g of gA) {
    if (gB.has(g)) intersection += 1;
  }
  const union = gA.size + gB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export interface ScoredEntry {
  entry: Entry;
  rank: 1 | 2 | 3 | 4;
  similarity: number;
}

/**
 * Moteur de classement partagé :
 * 1) Correspondance exacte NFC (lemme ou traduction)
 * 2) Préfixe exact NFC
 * 3) Correspondance exacte tolérante (search_folding + NFD sans tons)
 * 4) Inclusion tolérante ou similarité trigramme
 */
export function rankAndFilterEntries(
  entries: Entry[],
  rawQuery: string,
  searchFolding: Record<string, string> = {},
): Entry[] {
  const qRaw = normalizeNFC(rawQuery);
  if (!qRaw) {
    return [...entries].sort((a, b) =>
      (a.headword ?? '').localeCompare(b.headword ?? ''),
    );
  }
  const qLower = qRaw.toLowerCase();
  const qFolded = foldForSearch(qRaw, searchFolding);

  const scored: ScoredEntry[] = [];

  for (const entry of entries) {
    const hwNfc = entry.headword ? normalizeNFC(entry.headword) : '';
    const hwLower = hwNfc.toLowerCase();
    const hwFolded =
      entry.headword_folded || (hwNfc ? foldForSearch(hwNfc, searchFolding) : '');

    const translations = entry.senses.flatMap((s) => s.translations);
    const trNfcs = translations.map((tr) => normalizeNFC(tr.text));
    const trLowers = trNfcs.map((t) => t.toLowerCase());
    const trFoldeds = translations.map(
      (tr) => tr.text_folded || foldForSearch(tr.text, searchFolding),
    );

    const exactNfc = (hwNfc !== '' && hwNfc === qRaw) || trNfcs.includes(qRaw);
    const exactCaseFolded =
      (hwLower !== '' && hwLower === qLower) || trLowers.includes(qLower);

    let rank: 1 | 2 | 3 | 4 | null = null;
    if (exactNfc || exactCaseFolded) {
      rank = 1;
    } else if (
      (hwLower !== '' && hwLower.startsWith(qLower)) ||
      trLowers.some((t) => t.startsWith(qLower))
    ) {
      rank = 2;
    } else if (
      (hwFolded !== '' && hwFolded === qFolded) ||
      trFoldeds.includes(qFolded)
    ) {
      rank = 3;
    } else if (
      (hwFolded !== '' && qFolded !== '' && hwFolded.includes(qFolded)) ||
      trFoldeds.some((t) => t.includes(qFolded))
    ) {
      rank = 4;
    }

    const stripExampleTag = (val: string) =>
      val.replace(/\[exemple\]\s*/gi, '').trim();
    const qFuzzy = stripExampleTag(qFolded);

    const sim = qFuzzy
      ? Math.max(
          hwFolded ? trigramSimilarity(stripExampleTag(hwFolded), qFuzzy) : 0,
          ...trFoldeds.map((t) =>
            trigramSimilarity(stripExampleTag(t), qFuzzy),
          ),
          0,
        )
      : 0;

    if (rank === null && sim >= 0.35) {
      rank = 4;
    }

    if (rank !== null) {
      scored.push({entry, rank, similarity: sim});
    }
  }

  return scored
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (Math.abs(a.similarity - b.similarity) > 0.001) {
        return b.similarity - a.similarity;
      }
      return (a.entry.headword ?? '').localeCompare(b.entry.headword ?? '');
    })
    .map((s) => s.entry);
}
