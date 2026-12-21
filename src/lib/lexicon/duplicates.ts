import type {Entry} from './types';
import {foldForSearch, normalizeNFC} from './unicode';

export interface DuplicateCandidate {
  entry: Entry;
  matchType: 'exact' | 'folded';
}

export function findDuplicateCandidates(
  headword: string,
  entries: Entry[],
  searchFolding: Record<string, string> = {},
): DuplicateCandidate[] {
  const normalized = normalizeNFC(headword);
  if (!normalized) return [];
  const folded = foldForSearch(normalized, searchFolding);

  const results: DuplicateCandidate[] = [];
  for (const entry of entries) {
    if (!entry.headword) continue;
    if (normalizeNFC(entry.headword) === normalized) {
      results.push({entry, matchType: 'exact'});
      continue;
    }
    const entryFolded =
      entry.headword_folded || foldForSearch(entry.headword, searchFolding);
    if (folded.length > 0 && entryFolded === folded) {
      results.push({entry, matchType: 'folded'});
    }
  }

  return results;
}
