import {z} from 'zod';
import {findDuplicateCandidates} from '@/src/lib/lexicon/duplicates';
import type {
  Category,
  CreateEntryInput,
  Entry,
  EntryFormVariant,
  EntryType,
} from '@/src/lib/lexicon/types';
import {
  containsExampleMarker,
  foldForSearch,
  normalizeNFC,
} from '@/src/lib/lexicon/unicode';
import {createEntrySchema} from '@/src/lib/lexicon/validation';

export type ImportFieldKey =
  | 'headword'
  | 'entry_type'
  | 'ipa'
  | 'tone_notes'
  | 'part_of_speech'
  | 'translation_fr'
  | 'translation_en'
  | 'example_source'
  | 'example_fr'
  | 'example_en'
  | 'category_slug'
  | 'variant'
  | 'forms_json'
  | 'usage_notes'
  | 'notes';

export interface ImportFieldSpec {
  key: ImportFieldKey;
  labelFr: string;
  labelEn: string;
  required: boolean;
  aliases: string[];
}

export const IMPORT_FIELD_SPECS: ImportFieldSpec[] = [
  {
    key: 'headword',
    labelFr: 'Lemme / Mot cible *',
    labelEn: 'Headword *',
    required: true,
    aliases: ['headword', 'lemme', 'mot', 'word', 'expression', 'entree'],
  },
  {
    key: 'entry_type',
    labelFr: 'Type (word, phrase, expression, proverb)',
    labelEn: 'Entry type',
    required: false,
    aliases: ['entry_type', 'type', 'nature'],
  },
  {
    key: 'ipa',
    labelFr: 'Transcription API',
    labelEn: 'IPA transcription',
    required: false,
    aliases: ['ipa', 'api', 'phonetique', 'prononciation'],
  },
  {
    key: 'tone_notes',
    labelFr: 'Notes tonales',
    labelEn: 'Tone notes',
    required: false,
    aliases: ['tone_notes', 'tons', 'ton', 'tones'],
  },
  {
    key: 'part_of_speech',
    labelFr: 'Catégorie grammaticale (sens 1)',
    labelEn: 'Part of speech (sense 1)',
    required: false,
    aliases: ['part_of_speech', 'pos', 'classe', 'grammaire', 'categorie_grammaticale'],
  },
  {
    key: 'translation_fr',
    labelFr: 'Traduction française *',
    labelEn: 'French translation *',
    required: false,
    aliases: ['translation_fr', 'translations_fr', 'traduction_fr', 'fr', 'francais', 'sens_fr'],
  },
  {
    key: 'translation_en',
    labelFr: 'Traduction anglaise',
    labelEn: 'English translation',
    required: false,
    aliases: ['translation_en', 'translations_en', 'traduction_en', 'en', 'anglais', 'english'],
  },
  {
    key: 'example_source',
    labelFr: 'Exemple (langue cible)',
    labelEn: 'Example (target language)',
    required: false,
    aliases: ['example_source', 'exemple', 'exemple_source', 'phrase_exemple'],
  },
  {
    key: 'example_fr',
    labelFr: 'Traduction exemple (FR)',
    labelEn: 'Example translation (FR)',
    required: false,
    aliases: ['example_fr', 'exemple_fr', 'traduction_exemple'],
  },
  {
    key: 'example_en',
    labelFr: 'Traduction exemple (EN)',
    labelEn: 'Example translation (EN)',
    required: false,
    aliases: ['example_en', 'exemple_en'],
  },
  {
    key: 'category_slug',
    labelFr: 'Slug catégorie',
    labelEn: 'Category slug',
    required: false,
    aliases: ['category_slug', 'categorie', 'category', 'domaine'],
  },
  {
    key: 'variant',
    labelFr: 'Variante locale',
    labelEn: 'Local variant',
    required: false,
    aliases: ['variant', 'variante', 'dialecte'],
  },
  {
    key: 'forms_json',
    labelFr: 'Formes liées (JSON ou label:forme)',
    labelEn: 'Related forms (JSON or label:form)',
    required: false,
    aliases: ['forms_json', 'forms', 'formes', 'pluriel'],
  },
  {
    key: 'usage_notes',
    labelFr: 'Notes d’usage (sens 1)',
    labelEn: 'Usage notes (sense 1)',
    required: false,
    aliases: ['usage_notes', 'usage', 'registre'],
  },
  {
    key: 'notes',
    labelFr: 'Notes générales / cahier',
    labelEn: 'General / notebook notes',
    required: false,
    aliases: ['notes', 'note', 'remarque', 'cahier'],
  },
];

export type ColumnMapping = Partial<Record<ImportFieldKey, string>>;

export interface ParsedSpreadsheet {
  filename: string;
  headers: string[];
  rows: Array<Record<string, string>>;
}

export interface ImportRowValidationResult {
  /** Numéro de ligne dans le fichier source (en-tête = 1, première donnée = 2) */
  rowNumber: number;
  headword: string;
  status: 'valid' | 'rejected';
  isDuplicate: boolean;
  reason?: string;
  entryInput?: CreateEntryInput;
}

export interface ImportSimulationSummary {
  totalRows: number;
  validCount: number;
  rejectedCount: number;
  duplicateCount: number;
  rows: ImportRowValidationResult[];
}

function normalizeHeaderKey(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_');
}

function detectCsvDelimiter(firstLine: string): ',' | ';' | '\t' {
  let commas = 0;
  let semis = 0;
  let tabs = 0;
  let inQuotes = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ',') commas += 1;
      if (ch === ';') semis += 1;
      if (ch === '\t') tabs += 1;
    }
  }
  if (semis > commas && semis >= tabs) return ';';
  if (tabs > commas && tabs > semis) return '\t';
  return ',';
}

export function parseCsvText(rawText: string): {
  headers: string[];
  rows: Array<Record<string, string>>;
} {
  const cleaned = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const firstNewline = cleaned.indexOf('\n');
  const firstLine = firstNewline >= 0 ? cleaned.slice(0, firstNewline) : cleaned;
  const delimiter = detectCsvDelimiter(firstLine);

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    matrix.push(row);
  }

  const nonEmptyRows = matrix.filter((r) => r.some((c) => c.trim().length > 0));
  if (nonEmptyRows.length === 0) {
    return {headers: [], rows: []};
  }

  const headers = nonEmptyRows[0].map((h) => h.trim()).filter(Boolean);
  const rows: Array<Record<string, string>> = [];

  for (let r = 1; r < nonEmptyRows.length; r++) {
    const line = nonEmptyRows[r];
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = normalizeNFC((line[idx] ?? '').trim());
    });
    rows.push(obj);
  }

  return {headers, rows};
}

export async function parseSpreadsheetFile(
  file: File,
): Promise<ParsedSpreadsheet> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || file.type === 'text/csv') {
    const text = await file.text();
    const {headers, rows} = parseCsvText(text);
    return {filename: file.name, headers, rows};
  }

  if (lower.endsWith('.xlsx')) {
    const {readSheet} = await import('read-excel-file/browser');
    const rawMatrix = await readSheet(file);
    const nonEmpty = rawMatrix.filter((r) =>
      r.some((c) => c !== null && c !== undefined && String(c).trim().length > 0),
    );
    if (nonEmpty.length === 0) {
      return {filename: file.name, headers: [], rows: []};
    }

    const headers = nonEmpty[0]
      .map((cell) => (cell === null || cell === undefined ? '' : String(cell).trim()))
      .filter(Boolean);

    const rows: Array<Record<string, string>> = [];
    for (let r = 1; r < nonEmpty.length; r++) {
      const line = nonEmpty[r];
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        const val = line[idx];
        obj[h] = val === null || val === undefined ? '' : normalizeNFC(String(val).trim());
      });
      rows.push(obj);
    }
    return {filename: file.name, headers, rows};
  }

  throw new Error('Format de fichier non supporté. Utilisez un fichier .csv ou .xlsx.');
}

export function autoMapColumns(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const normalizedHeaders = headers.map((h) => ({
    raw: h,
    norm: normalizeHeaderKey(h),
  }));

  for (const spec of IMPORT_FIELD_SPECS) {
    const found = normalizedHeaders.find((h) => spec.aliases.includes(h.norm));
    if (found) {
      mapping[spec.key] = found.raw;
    }
  }
  return mapping;
}

export function parseFormsCell(raw: string): EntryFormVariant[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed)) {
      throw new Error('forms_json doit être un tableau JSON');
    }
    return parsed.map((item) => {
      if (
        !item ||
        typeof item !== 'object' ||
        typeof (item as {label?: unknown}).label !== 'string' ||
        typeof (item as {form?: unknown}).form !== 'string'
      ) {
        throw new Error('Chaque forme JSON doit contenir "label" et "form"');
      }
      const typed = item as {label: string; form: string; notes?: string};
      return {
        label: normalizeNFC(typed.label.trim()),
        form: normalizeNFC(typed.form.trim()),
        notes: typed.notes ? normalizeNFC(typed.notes.trim()) : undefined,
      };
    });
  }

  // Raccourci pratique pour le cahier : "pluriel:mots ; duel:mot-2"
  return trimmed
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((pair) => {
      const colonIdx = pair.indexOf(':');
      if (colonIdx <= 0) {
        throw new Error(`Forme invalide "${pair}" (attendu JSON ou label:forme)`);
      }
      const label = normalizeNFC(pair.slice(0, colonIdx).trim());
      const form = normalizeNFC(pair.slice(colonIdx + 1).trim());
      if (!label || !form) {
        throw new Error(`Forme incomplète "${pair}"`);
      }
      return {label, form};
    });
}

function normalizeEntryType(raw: string): EntryType | null {
  const clean = raw.trim().toLowerCase();
  if (!clean || clean === 'mot' || clean === 'word') return 'word';
  if (clean === 'phrase') return 'phrase';
  if (clean === 'expression') return 'expression';
  if (clean === 'proverb' || clean === 'proverbe') return 'proverb';
  return null;
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsvImportTemplate(): string {
  const headers = IMPORT_FIELD_SPECS.map((s) => s.key);
  const exampleRow = [
    '[EXEMPLE] mot-1',
    'word',
    '',
    '[EXEMPLE] ton haut',
    '[EXEMPLE] nom',
    '[EXEMPLE] traduction française 1',
    '[EXEMPLE] english translation 1',
    '[EXEMPLE] phrase exemple 1',
    '[EXEMPLE] traduction phrase 1',
    '',
    '',
    '[EXEMPLE] variante locale',
    '[{"label":"[EXEMPLE] pluriel","form":"[EXEMPLE] mots-1"}]',
    '',
    '[EXEMPLE] Remplacez cette ligne factice par vos données réelles avant import',
  ];

  return (
    '\uFEFF' +
    [
      headers.map(escapeCsvCell).join(','),
      exampleRow.map(escapeCsvCell).join(','),
    ].join('\r\n')
  );
}

export interface ValidateImportOptions {
  rawRows: Array<Record<string, string>>;
  mapping: ColumnMapping;
  languageId: string;
  searchFolding?: Record<string, string>;
  categories?: Category[];
  existingEntries?: Entry[];
  targetStatus: 'pending' | 'validated';
  rejectExampleMarkers: boolean;
  skipDuplicates?: boolean;
}

export function validateAndPrepareImportRows(
  opts: ValidateImportOptions,
): ImportSimulationSummary {
  const categoriesBySlug = new Map<string, Category>(
    (opts.categories ?? []).map((c) => [c.slug.toLowerCase(), c]),
  );
  const folding = opts.searchFolding ?? {};
  const seenFoldedInBatch = new Set<string>();
  const results: ImportRowValidationResult[] = [];

  const getCell = (row: Record<string, string>, key: ImportFieldKey): string => {
    const col = opts.mapping[key];
    if (!col) return '';
    return normalizeNFC((row[col] ?? '').trim());
  };

  opts.rawRows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2;
    const headword = getCell(rawRow, 'headword');

    if (!headword) {
      results.push({
        rowNumber,
        headword: '—',
        status: 'rejected',
        isDuplicate: false,
        reason: 'Le lemme (headword) est manquant.',
      });
      return;
    }

    const entryType = normalizeEntryType(getCell(rawRow, 'entry_type'));
    if (!entryType) {
      results.push({
        rowNumber,
        headword,
        status: 'rejected',
        isDuplicate: false,
        reason: `Type d'entrée invalide "${getCell(rawRow, 'entry_type')}" (attendu : word, phrase, expression, proverb).`,
      });
      return;
    }

    const trFr = getCell(rawRow, 'translation_fr');
    const trEn = getCell(rawRow, 'translation_en');
    const translations: Array<{
      lang_code: 'fr' | 'en';
      text: string;
      is_primary: boolean;
    }> = [];
    if (trFr) {
      translations.push({lang_code: 'fr', text: trFr, is_primary: true});
    }
    if (trEn) {
      translations.push({
        lang_code: 'en',
        text: trEn,
        is_primary: !trFr,
      });
    }

    if (translations.length === 0) {
      results.push({
        rowNumber,
        headword,
        status: 'rejected',
        isDuplicate: false,
        reason: 'Au moins une traduction (FR ou EN) est requise.',
      });
      return;
    }

    const exSource = getCell(rawRow, 'example_source');
    const exFr = getCell(rawRow, 'example_fr');
    const exEn = getCell(rawRow, 'example_en');
    if ((exSource && !exFr) || (!exSource && exFr)) {
      results.push({
        rowNumber,
        headword,
        status: 'rejected',
        isDuplicate: false,
        reason: 'Un exemple nécessite à la fois le texte cible et sa traduction française.',
      });
      return;
    }

    let forms: EntryFormVariant[] = [];
    const formsRaw = getCell(rawRow, 'forms_json');
    if (formsRaw) {
      try {
        forms = parseFormsCell(formsRaw);
      } catch (err) {
        results.push({
          rowNumber,
          headword,
          status: 'rejected',
          isDuplicate: false,
          reason:
            err instanceof Error
              ? err.message
              : 'Format des formes liées invalide.',
        });
        return;
      }
    }

    const catSlug = getCell(rawRow, 'category_slug').toLowerCase();
    let categoryId: string | null = null;
    if (catSlug) {
      const cat = categoriesBySlug.get(catSlug);
      if (!cat) {
        results.push({
          rowNumber,
          headword,
          status: 'rejected',
          isDuplicate: false,
          reason: `Catégorie inconnue "${catSlug}" pour cette langue.`,
        });
        return;
      }
      categoryId = cat.id;
    }

    const candidate: CreateEntryInput = {
      language_id: opts.languageId,
      headword,
      ipa: getCell(rawRow, 'ipa') || null,
      tone_notes: getCell(rawRow, 'tone_notes') || null,
      entry_type: entryType,
      category_id: categoryId,
      variant: getCell(rawRow, 'variant') || null,
      forms,
      notes: getCell(rawRow, 'notes') || null,
      source: 'import',
      status: opts.targetStatus,
      senses: [
        {
          position: 1,
          part_of_speech: getCell(rawRow, 'part_of_speech') || null,
          usage_notes: getCell(rawRow, 'usage_notes') || null,
          translations,
          examples:
            exSource && exFr
              ? [
                  {
                    text_source: exSource,
                    text_fr: exFr,
                    text_en: exEn || null,
                  },
                ]
              : [],
        },
      ],
    };

    const hasExampleMarker = (node: unknown): boolean => {
      if (typeof node === 'string') return containsExampleMarker(node);
      if (Array.isArray(node)) return node.some(hasExampleMarker);
      if (node && typeof node === 'object') {
        return Object.values(node).some(hasExampleMarker);
      }
      return false;
    };

    if (opts.rejectExampleMarkers && hasExampleMarker(candidate)) {
      results.push({
        rowNumber,
        headword,
        status: 'rejected',
        isDuplicate: false,
        reason:
          'Entrée factice [EXEMPLE] refusée : seules les données linguistiques réelles sont autorisées en base Supabase.',
      });
      return;
    }

    const parsed = createEntrySchema.safeParse(candidate);
    if (!parsed.success) {
      results.push({
        rowNumber,
        headword,
        status: 'rejected',
        isDuplicate: false,
        reason: parsed.error.issues[0]?.message ?? 'Ligne invalide.',
      });
      return;
    }

    const foldedKey = foldForSearch(headword, folding);
    const existingDupes = findDuplicateCandidates(
      headword,
      opts.existingEntries ?? [],
      folding,
    );
    const isDuplicate =
      existingDupes.length > 0 || seenFoldedInBatch.has(foldedKey);
    seenFoldedInBatch.add(foldedKey);

    if (isDuplicate && opts.skipDuplicates) {
      results.push({
        rowNumber,
        headword,
        status: 'rejected',
        isDuplicate: true,
        reason: 'Doublon détecté (ignoré selon l’option choisie).',
      });
      return;
    }

    results.push({
      rowNumber,
      headword,
      status: 'valid',
      isDuplicate,
      entryInput: parsed.data,
    });
  });

  const validCount = results.filter((r) => r.status === 'valid').length;
  const rejectedCount = results.length - validCount;
  const duplicateCount = results.filter((r) => r.isDuplicate).length;

  return {
    totalRows: results.length,
    validCount,
    rejectedCount,
    duplicateCount,
    rows: results,
  };
}

export const bulkImportRequestSchema = z.object({
  language_id: z.string().min(1),
  filename: z.string().min(1).max(200),
  target_status: z.enum(['pending', 'validated']),
  dry_run: z.boolean().default(true),
  skip_duplicates: z.boolean().default(false),
  mapping: z.record(z.string(), z.string().optional()),
  rows: z.array(z.record(z.string(), z.string())).min(1).max(1000),
});
