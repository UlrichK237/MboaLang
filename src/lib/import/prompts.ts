import {parseCsvText} from '@/src/lib/import/bulk';
import type {
  Category,
  CreateLanguagePromptInput,
} from '@/src/lib/lexicon/types';
import {containsExampleMarker, normalizeNFC} from '@/src/lib/lexicon/unicode';
import {createLanguagePromptSchema} from '@/src/lib/lexicon/validation';

export interface ParsedPromptCsvRowResult {
  rowNumber: number;
  textFr: string;
  textEn: string | null;
  categoryLabel: string | null;
  position: number;
  status: 'valid' | 'rejected';
  reason?: string;
  promptInput?: CreateLanguagePromptInput;
}

export interface ParsedPromptCsvSummary {
  totalRows: number;
  validCount: number;
  rejectedCount: number;
  validRows: CreateLanguagePromptInput[];
  rows: ParsedPromptCsvRowResult[];
}

function normalizePromptHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_');
}

const FR_ALIASES = new Set([
  'text_fr',
  'texte_fr',
  'fr',
  'francais',
  'invite_fr',
  'invite',
  'prompt_fr',
  'prompt',
  'mot_fr',
  'phrase_fr',
]);

const EN_ALIASES = new Set([
  'text_en',
  'texte_en',
  'en',
  'anglais',
  'english',
  'invite_en',
  'prompt_en',
]);

const CATEGORY_ALIASES = new Set([
  'category_id',
  'category_slug',
  'category',
  'categorie',
  'theme',
  'domaine',
]);

const POSITION_ALIASES = new Set(['position', 'ordre', 'order', 'index', 'rang']);

export function buildPromptCsvHeaderTemplate(): string {
  return '\uFEFFtext_fr,text_en,category_slug,position\r\n';
}

export function parseAndValidatePromptsCsv(options: {
  rawCsv: string;
  languageId: string;
  categories?: Category[];
  rejectExampleMarkers: boolean;
  startPosition?: number;
}): ParsedPromptCsvSummary {
  const {headers, rows} = parseCsvText(options.rawCsv);
  if (headers.length === 0 || rows.length === 0) {
    return {
      totalRows: 0,
      validCount: 0,
      rejectedCount: 0,
      validRows: [],
      rows: [],
    };
  }

  const normalizedMap = new Map<string, string>();
  for (const h of headers) {
    normalizedMap.set(normalizePromptHeader(h), h);
  }

  const frCol = headers.find((h) => FR_ALIASES.has(normalizePromptHeader(h)));
  const enCol = headers.find((h) => EN_ALIASES.has(normalizePromptHeader(h)));
  const catCol = headers.find((h) =>
    CATEGORY_ALIASES.has(normalizePromptHeader(h)),
  );
  const posCol = headers.find((h) =>
    POSITION_ALIASES.has(normalizePromptHeader(h)),
  );

  const cats = options.categories ?? [];
  const catById = new Map(cats.map((c) => [c.id.toLowerCase(), c]));
  const catBySlug = new Map(cats.map((c) => [c.slug.toLowerCase(), c]));
  const catByNameFr = new Map(
    cats.map((c) => [normalizeNFC(c.name_fr).toLowerCase(), c]),
  );

  const startPos = options.startPosition ?? 1;
  const results: ParsedPromptCsvRowResult[] = [];
  const validRows: CreateLanguagePromptInput[] = [];

  rows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2;
    const rawFr = frCol ? normalizeNFC((rawRow[frCol] ?? '').trim()) : '';
    const rawEn = enCol ? normalizeNFC((rawRow[enCol] ?? '').trim()) : '';
    const rawCat = catCol ? normalizeNFC((rawRow[catCol] ?? '').trim()) : '';
    const rawPos = posCol ? (rawRow[posCol] ?? '').trim() : '';

    if (!frCol) {
      results.push({
        rowNumber,
        textFr: '—',
        textEn: rawEn || null,
        categoryLabel: rawCat || null,
        position: startPos + idx,
        status: 'rejected',
        reason: 'Colonne text_fr (ou fr) introuvable dans l’en-tête CSV.',
      });
      return;
    }

    if (!rawFr) {
      results.push({
        rowNumber,
        textFr: '—',
        textEn: rawEn || null,
        categoryLabel: rawCat || null,
        position: startPos + idx,
        status: 'rejected',
        reason: 'Le texte en français est vide.',
      });
      return;
    }

    if (
      options.rejectExampleMarkers &&
      (containsExampleMarker(rawFr) || (rawEn && containsExampleMarker(rawEn)))
    ) {
      results.push({
        rowNumber,
        textFr: rawFr,
        textEn: rawEn || null,
        categoryLabel: rawCat || null,
        position: startPos + idx,
        status: 'rejected',
        reason:
          'Texte factice [EXEMPLE] refusé : seules des invites réelles sont autorisées.',
      });
      return;
    }

    let resolvedCategory: Category | undefined;
    if (rawCat) {
      const catKey = rawCat.toLowerCase();
      resolvedCategory =
        catById.get(catKey) ?? catBySlug.get(catKey) ?? catByNameFr.get(catKey);
      if (!resolvedCategory) {
        results.push({
          rowNumber,
          textFr: rawFr,
          textEn: rawEn || null,
          categoryLabel: rawCat,
          position: startPos + idx,
          status: 'rejected',
          reason: `Catégorie inconnue « ${rawCat} » pour cette langue.`,
        });
        return;
      }
    }

    let position = startPos + idx;
    if (rawPos) {
      const parsedPos = Number(rawPos);
      if (!Number.isInteger(parsedPos) || parsedPos < 0) {
        results.push({
          rowNumber,
          textFr: rawFr,
          textEn: rawEn || null,
          categoryLabel: resolvedCategory?.name_fr ?? (rawCat || null),
          position: startPos + idx,
          status: 'rejected',
          reason: `Position invalide « ${rawPos} » (entier positif ou nul attendu).`,
        });
        return;
      }
      position = parsedPos;
    }

    const parsed = createLanguagePromptSchema.safeParse({
      language_id: options.languageId,
      text_fr: rawFr,
      text_en: rawEn || null,
      category_id: resolvedCategory?.id ?? null,
      position,
    });

    if (!parsed.success) {
      results.push({
        rowNumber,
        textFr: rawFr,
        textEn: rawEn || null,
        categoryLabel: resolvedCategory?.name_fr ?? (rawCat || null),
        position,
        status: 'rejected',
        reason: parsed.error.issues[0]?.message ?? 'Ligne invalide.',
      });
      return;
    }

    validRows.push(parsed.data);
    results.push({
      rowNumber,
      textFr: parsed.data.text_fr,
      textEn: parsed.data.text_en ?? null,
      categoryLabel: resolvedCategory?.name_fr ?? null,
      position: parsed.data.position,
      status: 'valid',
      promptInput: parsed.data,
    });
  });

  return {
    totalRows: results.length,
    validCount: validRows.length,
    rejectedCount: results.length - validRows.length,
    validRows,
    rows: results,
  };
}
