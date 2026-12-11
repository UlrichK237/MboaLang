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

export const createEntrySchema = z.object({
  language_id: z.string().min(1),
  headword: nfcString.pipe(z.string().min(1, 'Le lemme est requis').max(200)),
  ipa: nfcString.pipe(z.string().max(200)).nullable().optional(),
  tone_notes: nfcString.pipe(z.string().max(300)).nullable().optional(),
  entry_type: z.enum(['word', 'phrase', 'expression', 'proverb']),
  category_id: z.string().nullable().optional(),
  variant: nfcString.pipe(z.string().max(120)).nullable().optional(),
  forms: z.array(entryFormVariantSchema).optional().default([]),
  notes: nfcString.pipe(z.string().max(1000)).nullable().optional(),
  source: z.enum(['cahier', 'communauté', 'import']),
  status: z.enum(['draft', 'pending', 'validated', 'rejected']).optional(),
  senses: z.array(senseInputSchema).min(1, 'Au moins un sens est requis'),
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
