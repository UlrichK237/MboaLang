import type {SupabaseClient} from '@supabase/supabase-js';
import type {
  LexiconRepository,
  ModerateAudioInput,
  ModerateEntryInput,
  SearchEntriesOptions,
} from './repository';
import type {
  AdminDashboardStats,
  AudioRecording,
  Category,
  CreateEntryInput,
  Entry,
  ImportBatchSummary,
  Language,
  Review,
} from './types';
import {
  assertNoExampleDataInProduction,
  foldForSearch,
  normalizeNFC,
} from './unicode';
import {createEntrySchema} from './validation';

const ENTRY_SELECT = `
  id, language_id, headword, headword_folded, ipa, tone_notes,
  entry_type, category_id, variant, forms, notes, source, status,
  created_by, validated_by, created_at, updated_at,
  senses (
    id, entry_id, position, part_of_speech, usage_notes,
    translations (id, sense_id, lang_code, text, text_folded, is_primary),
    examples (id, sense_id, text_source, text_fr, text_en)
  ),
  audio_recordings (
    id, entry_id, bucket_name, storage_path, speaker_name,
    duration_ms, file_size_bytes, mime_type, consent_given,
    consent_at, consent_version, speaker_consent_confirmed,
    status, created_by, created_at
  )
`;

export class SupabaseLexiconRepository implements LexiconRepository {
  public readonly mode = 'supabase' as const;

  constructor(private readonly client: SupabaseClient) {}

  async listLanguages(): Promise<Language[]> {
    const {data, error} = await this.client
      .from('languages')
      .select(
        'id, code, name, native_name, country, region, description, special_chars, search_folding, license, status',
      )
      .eq('status', 'active')
      .order('name', {ascending: true});

    if (error) {
      throw new Error('Impossible de récupérer la liste des langues.');
    }
    return (data ?? []) as Language[];
  }

  async listCategories(languageId: string): Promise<Category[]> {
    const {data, error} = await this.client
      .from('categories')
      .select('id, language_id, slug, name_fr, name_en, parent_id')
      .eq('language_id', languageId)
      .order('name_fr', {ascending: true});

    if (error) {
      throw new Error('Impossible de récupérer les catégories.');
    }
    return (data ?? []) as Category[];
  }

  async searchEntries(options: SearchEntriesOptions): Promise<Entry[]> {
    if (!options.includeNonValidated && (options.query || options.letter)) {
      const {data: rpcRows, error: rpcErr} = await this.client.rpc(
        'search_dictionary',
        {
          p_language_id: options.languageId,
          p_query: options.query ? normalizeNFC(options.query) : null,
          p_category_id: options.categoryId ?? null,
          p_letter: options.letter ? normalizeNFC(options.letter) : null,
          p_limit: 80,
        },
      );

      if (!rpcErr && Array.isArray(rpcRows)) {
        const orderedIds = (rpcRows as Array<{entry_id: string}>).map(
          (r) => r.entry_id,
        );
        if (orderedIds.length === 0) return [];
        const {data: fullRows, error: fullErr} = await this.client
          .from('entries')
          .select(ENTRY_SELECT)
          .in('id', orderedIds);
        if (!fullErr && Array.isArray(fullRows)) {
          const map = new Map(
            (fullRows as Entry[]).map((e) => [
              e.id,
              {
                ...e,
                senses: [...(e.senses ?? [])].sort(
                  (a, b) => a.position - b.position,
                ),
              },
            ]),
          );
          return orderedIds
            .map((id) => map.get(id))
            .filter((e): e is Entry => Boolean(e));
        }
      }
    }

    let query = this.client
      .from('entries')
      .select(ENTRY_SELECT)
      .eq('language_id', options.languageId);

    if (!options.includeNonValidated) {
      query = query.eq('status', 'validated');
    }
    if (options.categoryId) {
      query = query.eq('category_id', options.categoryId);
    }

    const {data, error} = await query.order('headword', {ascending: true}).limit(100);
    if (error) {
      throw new Error('Erreur lors de la recherche dans le dictionnaire.');
    }

    const entries = ((data ?? []) as Entry[]).map((entry) => ({
      ...entry,
      senses: [...(entry.senses ?? [])].sort((a, b) => a.position - b.position),
    }));

    const qRaw = options.query ? normalizeNFC(options.query) : '';
    if (!qRaw && !options.letter) {
      return entries;
    }

    const {data: langRow} = await this.client
      .from('languages')
      .select('search_folding')
      .eq('id', options.languageId)
      .maybeSingle();

    const folding = (langRow?.search_folding as Record<string, string>) ?? {};
    const byLetter = options.letter
      ? entries.filter(
          (entry) =>
            foldForSearch(entry.headword.slice(0, 1), folding) ===
            foldForSearch(options.letter!, folding),
        )
      : entries;

    if (!qRaw) return byLetter;

    const {rankAndFilterEntries} = await import('./search');
    return rankAndFilterEntries(byLetter, qRaw, folding);
  }

  async getEntryById(id: string): Promise<Entry | null> {
    const {data, error} = await this.client
      .from('entries')
      .select(ENTRY_SELECT)
      .eq('id', id)
      .maybeSingle();

    if (error) {
      throw new Error('Impossible de charger l’entrée.');
    }
    return (data as Entry | null) ?? null;
  }

  async createEntry(input: CreateEntryInput): Promise<Entry> {
    const parsed = createEntrySchema.parse(input);
    assertNoExampleDataInProduction(parsed, 'supabase');

    const {
      data: {user},
      error: authErr,
    } = await this.client.auth.getUser();
    if (authErr || !user) {
      throw new Error('Authentification requise pour créer une entrée.');
    }

    const {data: insertedEntry, error: entryError} = await this.client
      .from('entries')
      .insert({
        language_id: parsed.language_id,
        headword: parsed.headword,
        ipa: parsed.ipa ?? null,
        tone_notes: parsed.tone_notes ?? null,
        entry_type: parsed.entry_type,
        category_id: parsed.category_id ?? null,
        variant: parsed.variant ?? null,
        forms: parsed.forms ?? [],
        notes: parsed.notes ?? null,
        source: parsed.source,
        status: parsed.status ?? 'pending',
        created_by: user.id,
      })
      .select('id')
      .single();

    if (entryError || !insertedEntry) {
      throw new Error('Échec de création de l’entrée lexicale.');
    }

    for (const sense of parsed.senses) {
      const {data: insertedSense, error: senseErr} = await this.client
        .from('senses')
        .insert({
          entry_id: insertedEntry.id,
          position: sense.position,
          part_of_speech: sense.part_of_speech ?? null,
          usage_notes: sense.usage_notes ?? null,
        })
        .select('id')
        .single();

      if (senseErr || !insertedSense) {
        throw new Error('Échec de création d’un sens.');
      }

      if (sense.translations.length > 0) {
        const {error: trErr} = await this.client.from('translations').insert(
          sense.translations.map((tr) => ({
            sense_id: insertedSense.id,
            lang_code: tr.lang_code,
            text: tr.text,
            is_primary: tr.is_primary,
          })),
        );
        if (trErr) {
          throw new Error('Échec d’enregistrement des traductions.');
        }
      }

      if (sense.examples && sense.examples.length > 0) {
        const {error: exErr} = await this.client.from('examples').insert(
          sense.examples.map((ex) => ({
            sense_id: insertedSense.id,
            text_source: ex.text_source,
            text_fr: ex.text_fr,
            text_en: ex.text_en ?? null,
          })),
        );
        if (exErr) {
          throw new Error('Échec d’enregistrement des exemples.');
        }
      }
    }

    const created = await this.getEntryById(insertedEntry.id);
    if (!created) {
      throw new Error('Entrée créée introuvable après insertion.');
    }
    return created;
  }

  async attachAudio(
    input: import('./types').AttachAudioInput,
  ): Promise<import('./types').AudioRecording> {
    assertNoExampleDataInProduction(
      {speaker_name: input.speaker_name ?? null},
      'supabase',
    );

    const {
      data: {session},
    } = await this.client.auth.getSession();
    const token = input.access_token ?? session?.access_token;
    if (!token) {
      throw new Error('Authentification requise pour téléverser un audio.');
    }

    const meta = {
      entry_id: input.entry_id,
      speaker_name: input.speaker_name ?? null,
      duration_ms: input.duration_ms,
      file_size_bytes: input.blob.size,
      mime_type: input.mime_type,
      consent_given: input.consent_given,
      speaker_consent_confirmed: input.speaker_consent_confirmed,
      consent_at: input.consent_at,
      consent_version: input.consent_version,
      publish_directly: Boolean(input.publish_directly),
    };

    const res = await fetch('/api/audio/upload', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': input.mime_type.split(';')[0].trim(),
        'X-Audio-Meta': encodeURIComponent(JSON.stringify(meta)),
      },
      body: input.blob,
    });

    const data = (await res.json()) as {
      recording?: import('./types').AudioRecording;
      error?: string;
    };

    if (!res.ok || !data.recording) {
      throw new Error(data.error ?? 'Échec de l’envoi audio.');
    }
    return data.recording;
  }

  async moderateEntry(input: ModerateEntryInput): Promise<Entry> {
    const {
      data: {session},
    } = await this.client.auth.getSession();
    const token = input.accessToken ?? session?.access_token;
    if (!token) {
      throw new Error('Authentification requise pour modérer.');
    }

    const res = await fetch('/api/moderation/entry', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        entry_id: input.entryId,
        decision: input.decision,
        comment: input.comment,
      }),
    });
    const body = (await res.json()) as {error?: string; entry?: Entry};
    if (!res.ok || !body.entry) {
      throw new Error(body.error ?? 'Échec de modération de l’entrée.');
    }

    const full = await this.getEntryById(input.entryId);
    return full ?? body.entry;
  }

  async moderateAudio(input: ModerateAudioInput): Promise<AudioRecording> {
    const {
      data: {session},
    } = await this.client.auth.getSession();
    const token = input.accessToken ?? session?.access_token;
    if (!token) {
      throw new Error('Authentification requise pour modérer un audio.');
    }

    const res = await fetch('/api/moderation/audio', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        audio_id: input.audioId,
        decision: input.decision,
        comment: input.comment,
      }),
    });
    const body = (await res.json()) as {
      error?: string;
      recording?: AudioRecording;
    };
    if (!res.ok || !body.recording) {
      throw new Error(body.error ?? 'Échec de modération audio.');
    }
    return body.recording;
  }

  async getAdminStats(languageId?: string): Promise<AdminDashboardStats> {
    let entriesQuery = this.client
      .from('entries')
      .select('id, status, audio_recordings(id, status)');
    if (languageId) {
      entriesQuery = entriesQuery.eq('language_id', languageId);
    }

    let batchesQuery = this.client
      .from('import_batches')
      .select(
        'id, language_id, filename, total_rows, imported, rejected, target_status, created_by, created_at',
      )
      .order('created_at', {ascending: false})
      .limit(10);
    if (languageId) {
      batchesQuery = batchesQuery.eq('language_id', languageId);
    }

    const reviewsQuery = this.client
      .from('reviews')
      .select('id, target_type, target_id, reviewer_id, decision, comment, created_at')
      .order('created_at', {ascending: false})
      .limit(20);

    const [{data: entryRows}, {data: batchRows}, {data: reviewRows}] =
      await Promise.all([entriesQuery, batchesQuery, reviewsQuery]);

    const rows = (entryRows ?? []) as Array<{
      id: string;
      status: string;
      audio_recordings?: Array<{id: string; status: string}>;
    }>;

    let validatedEntries = 0;
    let pendingEntries = 0;
    let rejectedEntries = 0;
    let entriesWithAudio = 0;
    let pendingAudioCount = 0;
    let validatedAudioCount = 0;

    for (const row of rows) {
      if (row.status === 'validated') validatedEntries += 1;
      if (row.status === 'pending') pendingEntries += 1;
      if (row.status === 'rejected') rejectedEntries += 1;
      const recs = row.audio_recordings ?? [];
      if (recs.some((r) => r.status === 'validated')) {
        entriesWithAudio += 1;
      }
      for (const r of recs) {
        if (r.status === 'pending') pendingAudioCount += 1;
        if (r.status === 'validated') validatedAudioCount += 1;
      }
    }

    return {
      totalEntries: rows.length,
      validatedEntries,
      pendingEntries,
      rejectedEntries,
      entriesWithAudio,
      pendingAudioCount,
      validatedAudioCount,
      recentBatches: (batchRows as ImportBatchSummary[] | null) ?? [],
      recentReviews: (reviewRows as Review[] | null) ?? [],
    };
  }
}
