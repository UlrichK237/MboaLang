import type {SupabaseClient} from '@supabase/supabase-js';
import type {
  LexiconRepository,
  ModerateAudioInput,
  ModerateEntryInput,
  SearchEntriesOptions,
  TranscribeEntryInput,
} from './repository';
import type {
  AdminDashboardStats,
  AudioRecording,
  Category,
  CreateCategoryInput,
  CreateEntryInput,
  CreateLanguageInput,
  CreateLanguagePromptInput,
  Entry,
  ImportBatchSummary,
  Language,
  LanguageMember,
  LanguageMemberRole,
  LanguagePrompt,
  Review,
  UpdateCategoryInput,
  UpdateLanguageInput,
} from './types';
import {
  assertNoExampleDataInProduction,
  foldForSearch,
  normalizeNFC,
} from './unicode';
import {
  createCategorySchema,
  createEntrySchema,
  createLanguagePromptSchema,
  createLanguageSchema,
  slugifyCategoryName,
  updateCategorySchema,
  updateLanguageSchema,
} from './validation';

const ENTRY_SELECT = `
  id, language_id, headword, headword_folded, needs_transcription, ipa, tone_notes,
  entry_type, category_id, prompt_id, variant, forms, notes, source, status,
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

function normalizeEntryRow(raw: Record<string, unknown>): Entry {
  const {needs_transcription, senses, forms, audio_recordings, ...rest} = raw;
  const typedSenses = Array.isArray(senses) ? (senses as Entry['senses']) : [];
  return {
    ...(rest as Omit<Entry, 'needsTranscription' | 'senses' | 'forms' | 'audio_recordings' | 'headword'>),
    headword: typeof rest.headword === 'string' ? rest.headword : null,
    needsTranscription: Boolean(needs_transcription),
    forms: Array.isArray(forms) ? (forms as Entry['forms']) : [],
    senses: [...typedSenses].sort((a, b) => a.position - b.position),
    audio_recordings: Array.isArray(audio_recordings)
      ? (audio_recordings as Entry['audio_recordings'])
      : [],
  };
}

const LANGUAGE_SELECT =
  'id, code, name, native_name, country, region, description, special_chars, search_folding, license, status, created_by';

export class SupabaseLexiconRepository implements LexiconRepository {
  public readonly mode = 'supabase' as const;

  constructor(private readonly client: SupabaseClient) {}

  async listLanguages(): Promise<Language[]> {
    const {data, error} = await this.client
      .from('languages')
      .select(LANGUAGE_SELECT)
      .eq('status', 'active')
      .order('name', {ascending: true});

    if (error) {
      throw new Error('Impossible de récupérer la liste des langues.');
    }
    return (data ?? []) as Language[];
  }

  async listManageableLanguages(): Promise<Language[]> {
    const {data, error} = await this.client
      .from('languages')
      .select(LANGUAGE_SELECT)
      .order('name', {ascending: true});

    if (error) {
      throw new Error('Impossible de récupérer la liste des langues.');
    }

    const languages = (data ?? []) as Language[];
    const creatorIds = Array.from(
      new Set(
        languages
          .map((l) => l.created_by)
          .filter((id): id is string => Boolean(id)),
      ),
    );

    if (creatorIds.length > 0) {
      try {
        const {data: profileRows} = await this.client
          .from('profiles')
          .select('id, display_name')
          .in('id', creatorIds);

        if (Array.isArray(profileRows) && profileRows.length > 0) {
          const nameById = new Map(
            (profileRows as Array<{id: string; display_name: string | null}>).map(
              (p) => [p.id, p.display_name],
            ),
          );
          return languages.map((lang) => ({
            ...lang,
            created_by_name: lang.created_by
              ? (nameById.get(lang.created_by) ?? null)
              : null,
          }));
        }
      } catch {
        // Ignore if profiles table is restricted for non-staff
      }
    }

    return languages;
  }

  async createLanguage(input: CreateLanguageInput): Promise<Language> {
    const parsed = createLanguageSchema.parse(input);
    assertNoExampleDataInProduction(parsed, 'supabase');

    const nativeName = normalizeNFC(parsed.native_name || '') || parsed.name;
    const {data, error} = await this.client
      .from('languages')
      .insert({
        code: parsed.code,
        name: parsed.name,
        native_name: nativeName,
        country: parsed.country,
        region: parsed.region,
        description: parsed.description ?? '',
        special_chars: parsed.special_chars ?? [],
        search_folding: parsed.search_folding ?? {},
        license: parsed.license ?? 'CC BY-SA 4.0',
        status: parsed.status ?? 'draft',
      })
      .select(LANGUAGE_SELECT)
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        throw new Error('Ce code est déjà utilisé par une autre langue.');
      }
      if (error?.code === '42501') {
        throw new Error('Droits insuffisants pour créer une langue.');
      }
      throw new Error(error?.message || 'Impossible de créer la langue.');
    }
    return data as Language;
  }

  async updateLanguage(
    id: string,
    input: UpdateLanguageInput,
  ): Promise<Language> {
    const parsed = updateLanguageSchema.parse(input);
    assertNoExampleDataInProduction(parsed, 'supabase');

    const patch: Record<string, unknown> = {};
    if (parsed.code !== undefined) patch.code = parsed.code;
    if (parsed.name !== undefined) patch.name = parsed.name;
    if (parsed.native_name !== undefined) {
      patch.native_name =
        normalizeNFC(parsed.native_name) || parsed.name || '';
    }
    if (parsed.country !== undefined) patch.country = parsed.country;
    if (parsed.region !== undefined) patch.region = parsed.region;
    if (parsed.description !== undefined) patch.description = parsed.description;
    if (parsed.special_chars !== undefined) {
      patch.special_chars = parsed.special_chars;
    }
    if (parsed.search_folding !== undefined) {
      patch.search_folding = parsed.search_folding;
    }
    if (parsed.license !== undefined) patch.license = parsed.license;
    if (parsed.status !== undefined) patch.status = parsed.status;

    const {data, error} = await this.client
      .from('languages')
      .update(patch)
      .eq('id', id)
      .select(LANGUAGE_SELECT)
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        throw new Error('Ce code est déjà utilisé par une autre langue.');
      }
      if (error?.code === '42501') {
        throw new Error('Droits insuffisants pour modifier cette langue.');
      }
      throw new Error(error?.message || 'Impossible de modifier la langue.');
    }
    return data as Language;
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

  async createCategory(input: CreateCategoryInput): Promise<Category> {
    const parsed = createCategorySchema.parse(input);
    const nameFr = normalizeNFC(parsed.name_fr);
    const nameEn = normalizeNFC(parsed.name_en ?? '') || nameFr;
    const slug = parsed.slug
      ? slugifyCategoryName(parsed.slug)
      : slugifyCategoryName(nameFr);

    assertNoExampleDataInProduction(
      {name_fr: nameFr, name_en: nameEn, slug},
      'supabase',
    );

    const {data, error} = await this.client
      .from('categories')
      .insert({
        language_id: parsed.language_id,
        slug,
        name_fr: nameFr,
        name_en: nameEn,
        parent_id: parsed.parent_id ?? null,
      })
      .select('id, language_id, slug, name_fr, name_en, parent_id')
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        throw new Error('Cette catégorie existe déjà pour cette langue.');
      }
      if (error?.code === '42501') {
        throw new Error('Droits insuffisants pour créer une catégorie.');
      }
      throw new Error(error?.message || 'Impossible de créer la catégorie.');
    }
    return data as Category;
  }

  async updateCategory(
    id: string,
    input: UpdateCategoryInput,
  ): Promise<Category> {
    const parsed = updateCategorySchema.parse(input);
    assertNoExampleDataInProduction(parsed, 'supabase');

    const patch: Record<string, unknown> = {};
    if (parsed.name_fr !== undefined) {
      patch.name_fr = normalizeNFC(parsed.name_fr);
    }
    if (parsed.name_en !== undefined) {
      const trimmedEn = normalizeNFC(parsed.name_en);
      patch.name_en =
        trimmedEn || (typeof patch.name_fr === 'string' ? patch.name_fr : '');
    }
    if (parsed.slug !== undefined) {
      patch.slug = slugifyCategoryName(parsed.slug);
    }
    if (parsed.parent_id !== undefined) {
      patch.parent_id = parsed.parent_id;
    }

    const {data, error} = await this.client
      .from('categories')
      .update(patch)
      .eq('id', id)
      .select('id, language_id, slug, name_fr, name_en, parent_id')
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        throw new Error('Une catégorie avec ce nom existe déjà.');
      }
      throw new Error(error?.message || 'Impossible de renommer la catégorie.');
    }
    return data as Category;
  }

  async countCategoryEntries(categoryId: string): Promise<number> {
    const {count, error} = await this.client
      .from('entries')
      .select('id', {count: 'exact', head: true})
      .eq('category_id', categoryId);

    if (error) {
      throw new Error('Impossible de compter les mots liés à cette catégorie.');
    }
    return count ?? 0;
  }

  async deleteCategory(id: string): Promise<void> {
    const {error} = await this.client.from('categories').delete().eq('id', id);
    if (error) {
      if (error.code === '42501') {
        throw new Error('Droits insuffisants pour supprimer cette catégorie.');
      }
      throw new Error(error.message || 'Impossible de supprimer la catégorie.');
    }
  }

  async listLanguagePrompts(languageId: string): Promise<LanguagePrompt[]> {
    const {data, error} = await this.client
      .from('language_prompts')
      .select('id, language_id, text_fr, text_en, category_id, position, created_at')
      .eq('language_id', languageId)
      .order('position', {ascending: true})
      .order('created_at', {ascending: true});

    if (error) {
      if (error.code === '42501') {
        throw new Error('Connexion requise pour consulter les invites.');
      }
      throw new Error('Impossible de charger les invites de cette langue.');
    }
    return (data ?? []) as LanguagePrompt[];
  }

  async importLanguagePrompts(
    languageId: string,
    rows: CreateLanguagePromptInput[],
  ): Promise<LanguagePrompt[]> {
    const payload = rows.map((row) => {
      const parsed = createLanguagePromptSchema.parse({
        ...row,
        language_id: languageId,
      });
      assertNoExampleDataInProduction(parsed, 'supabase');
      return {
        language_id: parsed.language_id,
        text_fr: parsed.text_fr,
        text_en: parsed.text_en ?? null,
        category_id: parsed.category_id ?? null,
        position: parsed.position,
      };
    });

    if (payload.length === 0) return [];

    const {data, error} = await this.client
      .from('language_prompts')
      .insert(payload)
      .select('id, language_id, text_fr, text_en, category_id, position, created_at');

    if (error) {
      if (error.code === '42501') {
        throw new Error(
          'Droits insuffisants pour importer des invites dans cette langue.',
        );
      }
      throw new Error(error.message || 'Impossible d’importer les invites.');
    }
    return (data ?? []) as LanguagePrompt[];
  }

  async deleteLanguagePrompt(id: string): Promise<void> {
    const {error} = await this.client
      .from('language_prompts')
      .delete()
      .eq('id', id);
    if (error) {
      if (error.code === '42501') {
        throw new Error('Droits insuffisants pour supprimer cette invite.');
      }
      throw new Error(error.message || 'Impossible de supprimer cette invite.');
    }
  }

  async listPromptAnswerCounts(
    languageId: string,
  ): Promise<Record<string, number>> {
    const {data, error} = await this.client.rpc('prompt_answer_counts', {
      p_language_id: languageId,
    });
    if (error) {
      throw new Error(
        error.message || 'Impossible de récupérer le comptage des réponses.',
      );
    }
    const counts: Record<string, number> = {};
    for (const row of (data ?? []) as Array<{
      prompt_id: string;
      answers: number | string;
    }>) {
      if (row.prompt_id) {
        counts[row.prompt_id] = Number(row.answers) || 0;
      }
    }
    return counts;
  }

  async listUserAnsweredPromptIds(
    languageId: string,
    userId: string,
  ): Promise<string[]> {
    const {data, error} = await this.client
      .from('entries')
      .select('prompt_id')
      .eq('language_id', languageId)
      .eq('created_by', userId)
      .not('prompt_id', 'is', null);

    if (error) {
      throw new Error(
        'Impossible de récupérer vos invites déjà enregistrées.',
      );
    }

    const ids = new Set<string>();
    for (const row of (data ?? []) as Array<{prompt_id: string | null}>) {
      if (row.prompt_id) {
        ids.add(row.prompt_id);
      }
    }
    return Array.from(ids);
  }

  async countUserEntriesToday(
    languageId: string,
    userId: string,
  ): Promise<number> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const {count, error} = await this.client
      .from('entries')
      .select('id', {count: 'exact', head: true})
      .eq('language_id', languageId)
      .eq('created_by', userId)
      .gte('created_at', startOfDay.toISOString());

    if (error) {
      throw new Error('Impossible de compter vos mots du jour.');
    }
    return count ?? 0;
  }

  async listLanguageMembers(languageId: string): Promise<LanguageMember[]> {
    const {data, error} = await this.client.rpc('list_language_members', {
      p_language_id: languageId,
    });
    if (error) {
      throw new Error(
        error.message || 'Impossible de charger les responsables de la langue.',
      );
    }
    return (data ?? []) as LanguageMember[];
  }

  async addLanguageMemberByEmail(
    languageId: string,
    email: string,
    role: LanguageMemberRole,
  ): Promise<void> {
    const {error} = await this.client.rpc('add_language_member_by_email', {
      p_language_id: languageId,
      p_email: email.trim(),
      p_role: role,
    });
    if (error) {
      throw new Error(error.message || 'Impossible d’ajouter ce membre.');
    }
  }

  async updateLanguageMemberRole(
    languageId: string,
    userId: string,
    role: LanguageMemberRole,
  ): Promise<void> {
    if (role !== 'steward') {
      const members = await this.listLanguageMembers(languageId);
      const target = members.find((m) => m.user_id === userId);
      const stewardCount = members.filter((m) => m.role === 'steward').length;
      if (target?.role === 'steward' && stewardCount <= 1) {
        throw new Error(
          'Impossible de retirer le dernier responsable de la langue.',
        );
      }
    }

    const {error} = await this.client
      .from('language_members')
      .update({role})
      .eq('language_id', languageId)
      .eq('user_id', userId);

    if (error) {
      throw new Error(error.message || 'Impossible de modifier le rôle.');
    }
  }

  async removeLanguageMember(languageId: string, userId: string): Promise<void> {
    const members = await this.listLanguageMembers(languageId);
    const target = members.find((m) => m.user_id === userId);
    const stewardCount = members.filter((m) => m.role === 'steward').length;
    if (target?.role === 'steward' && stewardCount <= 1) {
      throw new Error(
        'Impossible de retirer le dernier responsable de la langue.',
      );
    }

    const {error} = await this.client
      .from('language_members')
      .delete()
      .eq('language_id', languageId)
      .eq('user_id', userId);

    if (error) {
      throw new Error(error.message || 'Impossible de retirer ce membre.');
    }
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
          const normalizedRows = (fullRows as Array<Record<string, unknown>>)
            .map(normalizeEntryRow)
            .filter(
              (e) =>
                options.includeNonValidated ||
                (!e.needsTranscription && e.headword !== null),
            );
          const map = new Map(normalizedRows.map((e) => [e.id, e]));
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
      query = query
        .eq('status', 'validated')
        .eq('needs_transcription', false)
        .not('headword', 'is', null);
    }
    if (options.categoryId) {
      query = query.eq('category_id', options.categoryId);
    }

    const {data, error} = await query
      .order('headword', {ascending: true, nullsFirst: false})
      .limit(options.includeNonValidated ? 500 : 100);
    if (error) {
      throw new Error('Erreur lors de la recherche dans le dictionnaire.');
    }

    const entries = ((data ?? []) as Array<Record<string, unknown>>).map(
      normalizeEntryRow,
    );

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
            Boolean(entry.headword) &&
            foldForSearch(entry.headword!.slice(0, 1), folding) ===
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
    return data ? normalizeEntryRow(data as Record<string, unknown>) : null;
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
        needs_transcription: parsed.needsTranscription,
        ipa: parsed.ipa ?? null,
        tone_notes: parsed.tone_notes ?? null,
        entry_type: parsed.entry_type,
        category_id: parsed.category_id ?? null,
        prompt_id: parsed.prompt_id ?? null,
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

  async deleteEntry(id: string): Promise<void> {
    const {error} = await this.client.from('entries').delete().eq('id', id);
    if (error) {
      throw new Error('Impossible de supprimer l’entrée.');
    }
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
    const body = (await res.json()) as {
      error?: string;
      entry?: Record<string, unknown>;
    };
    if (!res.ok || !body.entry) {
      throw new Error(body.error ?? 'Échec de modération de l’entrée.');
    }

    const full = await this.getEntryById(input.entryId);
    return full ?? normalizeEntryRow(body.entry);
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

  async transcribeEntry(input: TranscribeEntryInput): Promise<Entry> {
    const {
      data: {session},
    } = await this.client.auth.getSession();
    const token = input.accessToken ?? session?.access_token;
    if (!token) {
      throw new Error('Authentification requise pour transcrire et valider.');
    }

    const res = await fetch('/api/moderation/transcribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        entry_id: input.entryId,
        headword: input.headword,
        tone_notes: input.toneNotes ?? null,
        ipa: input.ipa ?? null,
        comment: input.comment,
      }),
    });
    const body = (await res.json()) as {
      error?: string;
      entry?: Record<string, unknown>;
    };
    if (!res.ok || !body.entry) {
      throw new Error(
        body.error ?? 'Échec de transcription et validation de l’entrée.',
      );
    }

    const full = await this.getEntryById(input.entryId);
    return full ?? normalizeEntryRow(body.entry);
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
