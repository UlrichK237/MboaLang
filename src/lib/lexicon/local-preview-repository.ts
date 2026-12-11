import type {
  LexiconRepository,
  ModerateAudioInput,
  ModerateEntryInput,
  SearchEntriesOptions,
} from './repository';
import type {
  AdminDashboardStats,
  AttachAudioInput,
  AudioRecording,
  Category,
  CreateEntryInput,
  Entry,
  Language,
  Review,
} from './types';
import {foldForSearch, normalizeNFC} from './unicode';
import {audioUploadMetadataSchema, createEntrySchema} from './validation';

const EXAMPLE_LANGUAGES: Language[] = [
  {
    id: 'lang-exemple-1',
    code: 'ex-1',
    name: '[EXEMPLE] Langue de démonstration',
    native_name: '[EXEMPLE] Parler local',
    country: '[EXEMPLE] Pays',
    region: '[EXEMPLE] Région',
    description:
      '[EXEMPLE] Fiche factice utilisée uniquement tant que Supabase n’est pas configuré. Aucune donnée linguistique réelle n’est stockée ici.',
    special_chars: ['ɛ', 'ɔ', 'ŋ', 'ɓ', 'ɗ', 'ə', 'ʉ', '́', '̀', '̂', '̌', '̄'],
    search_folding: {},
    license: 'CC BY-SA 4.0',
    status: 'active',
  },
];

const EXAMPLE_CATEGORIES: Category[] = [
  {
    id: 'cat-exemple-1',
    language_id: 'lang-exemple-1',
    slug: 'exemple-categorie-1',
    name_fr: '[EXEMPLE] Catégorie 1',
    name_en: '[EXEMPLE] Category 1',
    parent_id: null,
  },
];

const INITIAL_EXAMPLE_ENTRIES: Entry[] = [
  {
    id: 'entry-exemple-1',
    language_id: 'lang-exemple-1',
    headword: normalizeNFC('[EXEMPLE] mot-1'),
    headword_folded: foldForSearch('[EXEMPLE] mot-1'),
    ipa: null,
    tone_notes: '[EXEMPLE] note tonale fictive',
    entry_type: 'word',
    category_id: 'cat-exemple-1',
    variant: '[EXEMPLE] variante locale',
    forms: [{label: '[EXEMPLE] pluriel', form: '[EXEMPLE] mots-1'}],
    notes: '[EXEMPLE] Entrée de démonstration pour valider le modèle multi-sens.',
    source: 'cahier',
    status: 'validated',
    created_by: 'local-preview-user',
    validated_by: 'local-preview-user',
    senses: [
      {
        id: 'sense-exemple-1',
        entry_id: 'entry-exemple-1',
        position: 1,
        part_of_speech: '[EXEMPLE] nom',
        usage_notes: null,
        translations: [
          {
            id: 'tr-exemple-1',
            sense_id: 'sense-exemple-1',
            lang_code: 'fr',
            text: '[EXEMPLE] traduction française 1',
            is_primary: true,
          },
          {
            id: 'tr-exemple-2',
            sense_id: 'sense-exemple-1',
            lang_code: 'en',
            text: '[EXEMPLE] english translation 1',
            is_primary: false,
          },
        ],
        examples: [
          {
            id: 'ex-exemple-1',
            sense_id: 'sense-exemple-1',
            text_source: '[EXEMPLE] phrase exemple 1',
            text_fr: '[EXEMPLE] traduction phrase 1',
            text_en: null,
          },
        ],
      },
    ],
    audio_recordings: [],
    created_at: '2026-12-10T00:00:00.000Z',
    updated_at: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'entry-exemple-pending-1',
    language_id: 'lang-exemple-1',
    headword: normalizeNFC('[EXEMPLE] proposition-1'),
    headword_folded: foldForSearch('[EXEMPLE] proposition-1'),
    ipa: null,
    tone_notes: '[EXEMPLE] à relire par un modérateur',
    entry_type: 'word',
    category_id: 'cat-exemple-1',
    variant: null,
    forms: [],
    notes: '[EXEMPLE] Contribution communautaire en attente de validation.',
    source: 'communauté',
    status: 'pending',
    created_by: 'local-preview-contributor',
    validated_by: null,
    senses: [
      {
        id: 'sense-exemple-pending-1',
        entry_id: 'entry-exemple-pending-1',
        position: 1,
        part_of_speech: '[EXEMPLE] verbe',
        usage_notes: null,
        translations: [
          {
            id: 'tr-exemple-pending-1',
            sense_id: 'sense-exemple-pending-1',
            lang_code: 'fr',
            text: '[EXEMPLE] action proposée 1',
            is_primary: true,
          },
        ],
        examples: [],
      },
    ],
    audio_recordings: [],
    created_at: '2026-12-10T01:00:00.000Z',
    updated_at: '2026-12-10T01:00:00.000Z',
  },
];

export class LocalPreviewRepository implements LexiconRepository {
  public readonly mode = 'local-preview' as const;
  private languages: Language[];
  private categories: Category[];
  private entries: Entry[];
  private reviews: Review[] = [];

  constructor(seedEntries: Entry[] = INITIAL_EXAMPLE_ENTRIES) {
    this.languages = [...EXAMPLE_LANGUAGES];
    this.categories = [...EXAMPLE_CATEGORIES];
    this.entries = seedEntries.map((entry) => structuredClone(entry));
  }

  async listLanguages(): Promise<Language[]> {
    return structuredClone(this.languages);
  }

  async listCategories(languageId: string): Promise<Category[]> {
    return structuredClone(
      this.categories.filter((cat) => cat.language_id === languageId),
    );
  }

  async searchEntries(options: SearchEntriesOptions): Promise<Entry[]> {
    const lang = this.languages.find((l) => l.id === options.languageId);
    const folding = lang?.search_folding ?? {};
    const qRaw = options.query ? normalizeNFC(options.query) : '';
    const qFolded = qRaw ? foldForSearch(qRaw, folding) : '';

    const filtered = this.entries.filter((entry) => {
      if (entry.language_id !== options.languageId) return false;
      if (!options.includeNonValidated && entry.status !== 'validated') {
        return false;
      }
      if (options.categoryId && entry.category_id !== options.categoryId) {
        return false;
      }
      if (options.letter) {
        const first = foldForSearch(entry.headword.slice(0, 1), folding);
        if (first !== foldForSearch(options.letter, folding)) return false;
      }
      return true;
    });

    const {rankAndFilterEntries} = await import('./search');
    return structuredClone(
      options.query
        ? rankAndFilterEntries(filtered, options.query, folding)
        : filtered.sort((a, b) => a.headword.localeCompare(b.headword)),
    );
  }

  async getEntryById(id: string): Promise<Entry | null> {
    const found = this.entries.find((e) => e.id === id) ?? null;
    return found ? structuredClone(found) : null;
  }

  async createEntry(input: CreateEntryInput): Promise<Entry> {
    const parsed = createEntrySchema.parse(input);
    const lang = this.languages.find((l) => l.id === parsed.language_id);
    const folding = lang?.search_folding ?? {};
    const now = new Date().toISOString();
    const entryId = `entry-${crypto.randomUUID()}`;

    const entry: Entry = {
      id: entryId,
      language_id: parsed.language_id,
      headword: parsed.headword,
      headword_folded: foldForSearch(parsed.headword, folding),
      ipa: parsed.ipa ?? null,
      tone_notes: parsed.tone_notes ?? null,
      entry_type: parsed.entry_type,
      category_id: parsed.category_id ?? null,
      variant: parsed.variant ?? null,
      forms: parsed.forms ?? [],
      notes: parsed.notes ?? null,
      source: parsed.source,
      status: parsed.status ?? 'pending',
      created_by: 'local-preview-user',
      validated_by: parsed.status === 'validated' ? 'local-preview-user' : null,
      senses: parsed.senses.map((sense, idx) => {
        const senseId = `sense-${entryId}-${idx + 1}`;
        return {
          id: senseId,
          entry_id: entryId,
          position: sense.position,
          part_of_speech: sense.part_of_speech ?? null,
          usage_notes: sense.usage_notes ?? null,
          translations: sense.translations.map((tr, tIdx) => ({
            id: `tr-${senseId}-${tIdx + 1}`,
            sense_id: senseId,
            lang_code: tr.lang_code,
            text: tr.text,
            text_folded: foldForSearch(tr.text, folding),
            is_primary: tr.is_primary,
          })),
          examples: (sense.examples ?? []).map((ex, eIdx) => ({
            id: `ex-${senseId}-${eIdx + 1}`,
            sense_id: senseId,
            text_source: ex.text_source,
            text_fr: ex.text_fr,
            text_en: ex.text_en ?? null,
          })),
        };
      }),
      audio_recordings: [],
      created_at: now,
      updated_at: now,
    };

    this.entries.unshift(entry);
    return structuredClone(entry);
  }

  async attachAudio(input: AttachAudioInput): Promise<AudioRecording> {
    const validated = audioUploadMetadataSchema.parse({
      entry_id: input.entry_id,
      speaker_name: input.speaker_name ?? null,
      duration_ms: input.duration_ms,
      file_size_bytes: input.blob.size,
      mime_type: input.mime_type,
      consent_given: input.consent_given,
      speaker_consent_confirmed: input.speaker_consent_confirmed,
      consent_at: input.consent_at,
      consent_version: input.consent_version,
    });

    const target = this.entries.find((e) => e.id === validated.entry_id);
    if (!target) {
      throw new Error('Entrée introuvable pour y attacher cet audio.');
    }

    const publishDirectly = Boolean(input.publish_directly);
    const recording: AudioRecording = {
      id: `audio-${crypto.randomUUID()}`,
      entry_id: validated.entry_id,
      bucket_name: publishDirectly ? 'audio-validated' : 'audio-pending',
      storage_path: `local-preview/${validated.entry_id}/${Date.now()}.webm`,
      speaker_name: validated.speaker_name ?? null,
      duration_ms: validated.duration_ms,
      file_size_bytes: validated.file_size_bytes,
      mime_type: validated.mime_type,
      consent_given: true,
      consent_at: validated.consent_at ?? new Date().toISOString(),
      consent_version: validated.consent_version ?? 'v1.0-speaker-consent',
      speaker_consent_confirmed: true,
      status: publishDirectly ? 'validated' : 'pending',
      created_by: 'local-preview-user',
      created_at: new Date().toISOString(),
      preview_url:
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(input.blob)
          : undefined,
    };

    target.audio_recordings.push(recording);
    return structuredClone(recording);
  }

  async moderateEntry(input: ModerateEntryInput): Promise<Entry> {
    if (
      input.decision === 'rejected' &&
      (!input.comment || input.comment.trim().length < 3)
    ) {
      throw new Error(
        'Un commentaire explicatif (3 caractères minimum) est requis pour un rejet.',
      );
    }

    const target = this.entries.find((e) => e.id === input.entryId);
    if (!target) {
      throw new Error('Entrée introuvable.');
    }

    target.status = input.decision === 'approved' ? 'validated' : 'rejected';
    target.validated_by =
      input.decision === 'approved' ? 'local-preview-moderator' : null;
    target.updated_at = new Date().toISOString();

    this.reviews.unshift({
      id: `rev-${crypto.randomUUID()}`,
      target_type: 'entry',
      target_id: target.id,
      reviewer_id: 'local-preview-moderator',
      decision: input.decision,
      comment: input.comment?.trim() || null,
      created_at: new Date().toISOString(),
    });

    return structuredClone(target);
  }

  async moderateAudio(input: ModerateAudioInput): Promise<AudioRecording> {
    if (
      input.decision === 'rejected' &&
      (!input.comment || input.comment.trim().length < 3)
    ) {
      throw new Error(
        'Un motif de rejet (3 caractères minimum) est requis pour un audio.',
      );
    }

    for (const entry of this.entries) {
      const rec = entry.audio_recordings.find((a) => a.id === input.audioId);
      if (rec) {
        rec.status = input.decision === 'approved' ? 'validated' : 'rejected';
        if (input.decision === 'approved') {
          rec.bucket_name = 'audio-validated';
        }
        this.reviews.unshift({
          id: `rev-${crypto.randomUUID()}`,
          target_type: 'audio',
          target_id: rec.id,
          reviewer_id: 'local-preview-moderator',
          decision: input.decision,
          comment: input.comment?.trim() || null,
          created_at: new Date().toISOString(),
        });
        return structuredClone(rec);
      }
    }

    throw new Error('Enregistrement audio introuvable.');
  }

  async getAdminStats(languageId?: string): Promise<AdminDashboardStats> {
    const scoped = languageId
      ? this.entries.filter((e) => e.language_id === languageId)
      : this.entries;

    const validatedEntries = scoped.filter(
      (e) => e.status === 'validated',
    ).length;
    const pendingEntries = scoped.filter((e) => e.status === 'pending').length;
    const rejectedEntries = scoped.filter(
      (e) => e.status === 'rejected',
    ).length;
    const entriesWithAudio = scoped.filter((e) =>
      e.audio_recordings.some((a) => a.status === 'validated'),
    ).length;

    let pendingAudioCount = 0;
    let validatedAudioCount = 0;
    for (const entry of scoped) {
      for (const rec of entry.audio_recordings) {
        if (rec.status === 'pending') pendingAudioCount += 1;
        if (rec.status === 'validated') validatedAudioCount += 1;
      }
    }

    return {
      totalEntries: scoped.length,
      validatedEntries,
      pendingEntries,
      rejectedEntries,
      entriesWithAudio,
      pendingAudioCount,
      validatedAudioCount,
      recentBatches: [],
      recentReviews: structuredClone(this.reviews.slice(0, 20)),
    };
  }
}
