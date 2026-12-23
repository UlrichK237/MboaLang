import {z} from 'zod';
import {normalizeNFC} from './unicode';

export const MAX_AUDIO_SIZE_BYTES = 1048576; // 1 Mo strict (sous la limite Vercel 4,5 Mo)
export const MAX_AUDIO_DURATION_MS = 30000; // 30 secondes max
export const ALLOWED_AUDIO_MIME_TYPES = [
  'audio/webm',
  'audio/webm;codecs=opus',
  'audio/ogg',
  'audio/ogg;codecs=opus',
  'audio/mp4',
  'audio/mpeg',
] as const;

const nfcString = z.string().transform((v) => normalizeNFC(v));

export const entryFormVariantSchema = z.object({
  label: nfcString.pipe(z.string().min(1).max(80)),
  form: nfcString.pipe(z.string().min(1).max(200)),
  notes: nfcString.pipe(z.string().max(300)).optional(),
});

export const translationInputSchema = z.object({
  lang_code: z.enum(['fr', 'en']),
  text: nfcString.pipe(z.string().min(1, 'La traduction est requise').max(400)),
  is_primary: z.boolean().default(false),
});

export const exampleInputSchema = z.object({
  text_source: nfcString.pipe(z.string().min(1).max(500)),
  text_fr: nfcString.pipe(z.string().min(1).max(500)),
  text_en: nfcString.pipe(z.string().max(500)).nullable().optional(),
});

export const senseInputSchema = z.object({
  position: z.number().int().min(1).max(50),
  part_of_speech: nfcString.pipe(z.string().max(60)).nullable().optional(),
  usage_notes: nfcString.pipe(z.string().max(400)).nullable().optional(),
  translations: z
    .array(translationInputSchema)
    .min(1, 'Au moins une traduction est requise par sens'),
  examples: z.array(exampleInputSchema).optional().default([]),
});

const optionalNfcHeadword = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (typeof val !== 'string') return null;
    const normalized = normalizeNFC(val);
    return normalized.length > 0 ? normalized : null;
  })
  .refine(
    (val) => val === null || val.length <= 200,
    'Le mot ne peut pas dépasser 200 caractères',
  );

export const createEntrySchema = z
  .object({
    language_id: z.string().min(1),
    headword: optionalNfcHeadword,
    needsTranscription: z.boolean().optional().default(false),
    ipa: nfcString.pipe(z.string().max(200)).nullable().optional(),
    tone_notes: nfcString.pipe(z.string().max(300)).nullable().optional(),
    entry_type: z.enum(['word', 'phrase', 'expression', 'proverb']),
    category_id: z.string().nullable().optional(),
    prompt_id: z.string().nullable().optional().default(null),
    variant: nfcString.pipe(z.string().max(120)).nullable().optional(),
    forms: z.array(entryFormVariantSchema).optional().default([]),
    notes: nfcString.pipe(z.string().max(1000)).nullable().optional(),
    source: z.enum(['cahier', 'communauté', 'import']),
    status: z.enum(['draft', 'pending', 'validated', 'rejected']).optional(),
    senses: z.array(senseInputSchema).min(1, 'Au moins un sens est requis'),
  })
  .superRefine((data, ctx) => {
    if (data.needsTranscription) {
      if (data.headword !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['headword'],
          message:
            'Une entrée déjà écrite ne doit pas être marquée à transcrire.',
        });
      }
      if (data.status === 'validated') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['status'],
          message: 'Impossible de publier une entrée sans mot écrit.',
        });
      }
    } else if (data.headword === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['headword'],
        message: 'Le mot est requis',
      });
    }
  });

export const audioUploadMetadataSchema = z.object({
  entry_id: z.string().min(1),
  speaker_name: nfcString.pipe(z.string().max(120)).nullable().optional(),
  duration_ms: z
    .number()
    .int()
    .min(1, 'Durée audio invalide')
    .max(MAX_AUDIO_DURATION_MS, 'Durée maximale de 30 secondes dépassée'),
  file_size_bytes: z
    .number()
    .int()
    .min(1, 'Fichier audio vide')
    .max(MAX_AUDIO_SIZE_BYTES, 'Fichier audio supérieur à 1 Mo'),
  mime_type: z
    .string()
    .refine(
      (val) =>
        ALLOWED_AUDIO_MIME_TYPES.some(
          (allowed) => val.toLowerCase() === allowed,
        ),
      'Format audio non pris en charge',
    ),
  consent_given: z.literal(true, {
    message: 'Le consentement explicite est obligatoire',
  }),
  speaker_consent_confirmed: z.literal(true, {
    message: 'La confirmation du consentement du locuteur est obligatoire',
  }),
  consent_at: z.string().datetime().optional(),
  consent_version: z.string().min(1).max(32).optional(),
});

export const LANGUAGE_CODE_REGEX = /^[a-z0-9][a-z0-9-]{1,30}$/;

function slugifyAscii(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

export function generateLanguageCode(frenchName: string): string {
  const cleaned = slugifyAscii(frenchName).slice(0, 31).replace(/-+$/g, '');
  if (!cleaned) return '';
  if (cleaned.length === 1) return `${cleaned}-1`;
  return cleaned;
}

export function slugifyCategoryName(nameFr: string): string {
  const cleaned = slugifyAscii(nameFr).slice(0, 60).replace(/-+$/g, '');
  return cleaned || 'theme';
}

export function validateLanguageCode(
  code: string,
  existingLanguages: Array<{id?: string; code: string}>,
  currentId?: string,
): string | null {
  const normalized = code.trim();
  if (!LANGUAGE_CODE_REGEX.test(normalized)) {
    return 'Le code doit contenir entre 2 et 31 caractères (lettres minuscules sans accent, chiffres ou tirets).';
  }
  const duplicate = existingLanguages.some(
    (l) => l.id !== currentId && l.code.toLowerCase() === normalized.toLowerCase(),
  );
  if (duplicate) {
    return 'Ce code est déjà utilisé par une autre langue.';
  }
  return null;
}

export function normalizeSpecialCharsList(chars: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const ch of chars) {
    const normalized = ch.trim().normalize('NFC');
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

export function validateSingleCharacterOrMark(
  input: string,
): {ok: true; value: string} | {ok: false; error: string} {
  const normalized = input.trim().normalize('NFC');
  if (!normalized) {
    return {ok: false, error: 'Saisissez un caractère ou un signe tonal.'};
  }
  if (/\s/.test(normalized)) {
    return {
      ok: false,
      error: 'Un seul caractère sans espace est autorisé.',
    };
  }

  // Standalone combining mark (e.g. U+0301)
  if (/^[\p{Mn}\p{Mc}]$/u.test(normalized)) {
    return {ok: true, value: normalized};
  }

  // Check single grapheme cluster using Intl.Segmenter when available
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter('fr', {granularity: 'grapheme'});
    const segments = Array.from(segmenter.segment(normalized));
    if (segments.length !== 1) {
      return {
        ok: false,
        error:
          'Entrez un seul caractère (ou une lettre avec son accent) à la fois.',
      };
    }
    return {ok: true, value: normalized};
  }

  const codepoints = Array.from(normalized);
  if (codepoints.length === 1) {
    return {ok: true, value: normalized};
  }
  if (
    codepoints.length >= 2 &&
    codepoints.slice(1).every((cp) => /\p{Mn}|\p{Mc}/u.test(cp))
  ) {
    return {ok: true, value: normalized};
  }
  return {
    ok: false,
    error:
      'Entrez un seul caractère (ou une lettre avec son accent) à la fois.',
  };
}

export function validateSearchFoldingPairs(
  pairs: Array<{from: string; to: string}>,
): {ok: true; table: Record<string, string>} | {ok: false; error: string} {
  const table: Record<string, string> = {};
  for (const pair of pairs) {
    const from = pair.from.trim().normalize('NFC');
    const to = pair.to.trim().normalize('NFC');
    if (!from && !to) continue;
    if (!from || !to) {
      return {
        ok: false,
        error:
          'Chaque règle doit indiquer la lettre spéciale ET la lettre simple correspondante.',
      };
    }
    if (Object.prototype.hasOwnProperty.call(table, from)) {
      return {
        ok: false,
        error: `La lettre « ${from} » est déjà définie dans la liste.`,
      };
    }
    table[from] = to;
  }
  return {ok: true, table};
}

export const createLanguageSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(
      LANGUAGE_CODE_REGEX,
      'Code invalide (2 à 31 caractères : minuscules sans accent, chiffres, tirets).',
    ),
  name: nfcString.pipe(
    z.string().min(1, 'Le nom en français est obligatoire.').max(120),
  ),
  native_name: nfcString.pipe(z.string().max(120)).optional().default(''),
  country: nfcString.pipe(
    z.string().min(1, 'Le pays est obligatoire.').max(120),
  ),
  region: nfcString.pipe(
    z.string().min(1, 'La région ou zone est obligatoire.').max(160),
  ),
  description: nfcString.pipe(z.string().max(500)).optional().default(''),
  special_chars: z
    .array(z.string())
    .optional()
    .default([])
    .transform((arr) => normalizeSpecialCharsList(arr)),
  search_folding: z.record(z.string(), z.string()).optional().default({}),
  license: z.string().trim().min(1).max(80).optional().default('CC BY-SA 4.0'),
  status: z.enum(['draft', 'active']).optional().default('draft'),
});

export const updateLanguageSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(
      LANGUAGE_CODE_REGEX,
      'Code invalide (2 à 31 caractères : minuscules sans accent, chiffres, tirets).',
    )
    .optional(),
  name: nfcString.pipe(
    z.string().min(1, 'Le nom en français est obligatoire.').max(120),
  ).optional(),
  native_name: nfcString.pipe(z.string().max(120)).optional(),
  country: nfcString.pipe(
    z.string().min(1, 'Le pays est obligatoire.').max(120),
  ).optional(),
  region: nfcString.pipe(
    z.string().min(1, 'La région ou zone est obligatoire.').max(160),
  ).optional(),
  description: nfcString.pipe(z.string().max(500)).optional(),
  special_chars: z
    .array(z.string())
    .transform((arr) => normalizeSpecialCharsList(arr))
    .optional(),
  search_folding: z.record(z.string(), z.string()).optional(),
  license: z.string().trim().min(1).max(80).optional(),
  status: z.enum(['draft', 'active', 'archived']).optional(),
});

export const createCategorySchema = z.object({
  language_id: z.string().min(1),
  slug: z.string().trim().max(80).optional(),
  name_fr: nfcString.pipe(
    z.string().min(1, 'Le nom en français est obligatoire.').max(120),
  ),
  name_en: nfcString.pipe(z.string().max(120)).optional(),
  parent_id: z.string().nullable().optional().default(null),
});

export const updateCategorySchema = z.object({
  slug: z.string().trim().max(80).optional(),
  name_fr: nfcString.pipe(
    z.string().min(1, 'Le nom en français est obligatoire.').max(120),
  ).optional(),
  name_en: nfcString.pipe(z.string().max(120)).optional(),
  parent_id: z.string().nullable().optional(),
});

export const createLanguagePromptSchema = z.object({
  language_id: z.string().min(1),
  text_fr: nfcString.pipe(
    z.string().min(1, 'Le texte en français est obligatoire.').max(400),
  ),
  text_en: nfcString
    .pipe(z.string().max(400))
    .nullable()
    .optional()
    .transform((v) => (v && v.trim().length > 0 ? v : null)),
  category_id: z.string().nullable().optional().default(null),
  position: z.number().int().min(0).max(100000).optional().default(0),
});

