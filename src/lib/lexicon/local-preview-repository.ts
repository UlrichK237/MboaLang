import {normalizePromptLabel} from './prompt-matching';
import type {
  LexiconRepository,
  ModerateAudioInput,
  ModerateEntryInput,
  SearchEntriesOptions,
  TranscribeEntryInput,
} from './repository';
import type {
  AdminDashboardStats,
  AttachAudioInput,
  AudioRecording,
  Category,
  CreateCategoryInput,
  CreateEntryInput,
  CreateLanguageInput,
  CreateLanguagePromptInput,
  Entry,
  GlobalRole,
  Language,
  LanguageMember,
  LanguageMemberRole,
  LanguagePrompt,
  Review,
  UpdateCategoryInput,
  UpdateLanguageInput,
} from './types';
import {foldForSearch, normalizeNFC} from './unicode';
import {
  audioUploadMetadataSchema,
  createCategorySchema,
  createEntrySchema,
  createLanguagePromptSchema,
  createLanguageSchema,
  slugifyCategoryName,
  updateCategorySchema,
  updateLanguageSchema,
} from './validation';

const EXAMPLE_LANGUAGES: Language[] = [
  {
    id: 'lang-exemple-1',
    code: 'ex-1',
    name: '[EXEMPLE] Langue de démonstration',
    native_name: '[EXEMPLE] Parler local',
    country: '[EXEMPLE] Pays',
    region: '[EXEMPLE] Région',
    description:
      '[EXEMPLE] Fiche factice utilisée uniquement en mode démonstration locale. Aucune donnée linguistique réelle n’est stockée ici.',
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
    needsTranscription: false,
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
    needsTranscription: false,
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

interface PreviewUserAccount {
  user_id: string;
  display_name: string;
  email: string;
}

const PREVIEW_ACCOUNTS: PreviewUserAccount[] = [
  {
    user_id: 'local-preview-user',
    display_name: 'Responsable [EXEMPLE]',
    email: 'admin@exemple.local',
  },
  {
    user_id: 'local-preview-moderator',
    display_name: 'Modérateur [EXEMPLE]',
    email: 'moderateur@exemple.local',
  },
  {
    user_id: 'local-preview-contributor',
    display_name: 'Contributeur [EXEMPLE]',
    email: 'contributeur@exemple.local',
  },
];

function maskEmail(email: string): string {
  const [localPart, domainPart] = email.split('@');
  if (!localPart || !domainPart) return '***';
  return `${localPart.slice(0, 1)}***@${domainPart}`;
}

export interface PreviewActor {
  userId: string | null;
  globalRole: GlobalRole;
  displayName: string;
}

export class LocalPreviewRepository implements LexiconRepository {
  public readonly mode = 'local-preview' as const;
  private languages: Language[];
  private categories: Category[];
  private entries: Entry[];
  private prompts: LanguagePrompt[] = [];
  private reviews: Review[] = [];
  private actor: PreviewActor = {
    userId: 'local-preview-user',
    globalRole: 'admin',
    displayName: 'Responsable [EXEMPLE]',
  };
  private membersByLanguage: Map<
    string,
    Array<{user_id: string; display_name: string; email_masked: string; role: LanguageMemberRole}>
  >;

  constructor(seedEntries: Entry[] = INITIAL_EXAMPLE_ENTRIES) {
    this.languages = [...EXAMPLE_LANGUAGES];
    this.categories = [...EXAMPLE_CATEGORIES];
    this.entries = seedEntries.map((entry) => structuredClone(entry));
    this.membersByLanguage = new Map([
      [
        'lang-exemple-1',
        [
          {
            user_id: 'local-preview-user',
            display_name: 'Responsable [EXEMPLE]',
            email_masked: maskEmail('admin@exemple.local'),
            role: 'steward',
          },
        ],
      ],
    ]);
  }

  setPreviewActor(actor: PreviewActor): void {
    this.actor = {...actor};
  }

  getPreviewActor(): PreviewActor {
    return {...this.actor};
  }

  async listLanguages(): Promise<Language[]> {
    return structuredClone(
      this.languages.filter((lang) => lang.status === 'active'),
    );
  }

  async listManageableLanguages(): Promise<Language[]> {
    return structuredClone(
      [...this.languages].sort((a, b) => a.name.localeCompare(b.name)),
    );
  }

  async createLanguage(input: CreateLanguageInput): Promise<Language> {
    if (!this.actor.userId || this.actor.globalRole === 'visitor') {
      throw new Error('Authentification requise pour proposer une langue.');
    }

    const parsed = createLanguageSchema.parse(input);
    const targetStatus = parsed.status ?? 'draft';

    if (this.actor.globalRole !== 'admin') {
      if (targetStatus !== 'draft') {
        throw new Error(
          "Une nouvelle langue est d'abord envoyée en validation : seul un administrateur peut la publier",
        );
      }
      const userDraftCount = this.languages.filter(
        (l) => l.created_by === this.actor.userId && l.status === 'draft',
      ).length;
      if (userDraftCount >= 3) {
        throw new Error('Tu as déjà 3 langues en attente de validation');
      }
    }

    const duplicate = this.languages.some(
      (l) => l.code.toLowerCase() === parsed.code.toLowerCase(),
    );
    if (duplicate) {
      throw new Error('Ce code est déjà utilisé par une autre langue.');
    }

    const account = PREVIEW_ACCOUNTS.find(
      (a) => a.user_id === this.actor.userId,
    );
    const creatorName = account?.display_name ?? this.actor.displayName;
    const creatorEmailMasked = account
      ? maskEmail(account.email)
      : 'u***@exemple.local';

    const lang: Language = {
      id: `lang-${crypto.randomUUID()}`,
      code: parsed.code,
      name: parsed.name,
      native_name: normalizeNFC(parsed.native_name || '') || parsed.name,
      country: parsed.country,
      region: parsed.region,
      description: parsed.description ?? '',
      special_chars: parsed.special_chars ?? [],
      search_folding: parsed.search_folding ?? {},
      license: parsed.license ?? 'CC BY-SA 4.0',
      status: targetStatus,
      created_by: this.actor.userId,
      created_by_name: creatorName,
    };
    this.languages.push(lang);
    this.membersByLanguage.set(lang.id, [
      {
        user_id: this.actor.userId,
        display_name: creatorName,
        email_masked: creatorEmailMasked,
        role: 'steward',
      },
    ]);
    return structuredClone(lang);
  }

  async updateLanguage(
    id: string,
    input: UpdateLanguageInput,
  ): Promise<Language> {
    const parsed = updateLanguageSchema.parse(input);
    const idx = this.languages.findIndex((l) => l.id === id);
    if (idx < 0) {
      throw new Error('Langue introuvable.');
    }

    const current = this.languages[idx];
    if (this.actor.globalRole !== 'admin') {
      if (!this.actor.userId || this.actor.globalRole === 'visitor') {
        throw new Error('Droits insuffisants pour modifier cette langue.');
      }
      if (parsed.status === 'active' && current.status !== 'active') {
        throw new Error('Seul un administrateur peut publier une langue');
      }
    }

    if (
      parsed.code !== undefined &&
      this.languages.some(
        (l) => l.id !== id && l.code.toLowerCase() === parsed.code!.toLowerCase(),
      )
    ) {
      throw new Error('Ce code est déjà utilisé par une autre langue.');
    }

    const nextFolding = parsed.search_folding ?? current.search_folding;
    const updated: Language = {
      ...current,
      code: parsed.code ?? current.code,
      name: parsed.name ?? current.name,
      native_name:
        parsed.native_name !== undefined
          ? normalizeNFC(parsed.native_name) || parsed.name || current.name
          : current.native_name,
      country: parsed.country ?? current.country,
      region: parsed.region ?? current.region,
      description: parsed.description ?? current.description,
      special_chars: parsed.special_chars ?? current.special_chars,
      search_folding: nextFolding,
      license: parsed.license ?? current.license,
      status: parsed.status ?? current.status,
    };
    this.languages[idx] = updated;

    if (parsed.search_folding !== undefined) {
      for (const entry of this.entries) {
        if (entry.language_id !== id) continue;
        entry.headword_folded = entry.headword
          ? foldForSearch(entry.headword, nextFolding)
          : '';
        for (const sense of entry.senses) {
          for (const tr of sense.translations) {
            tr.text_folded = foldForSearch(tr.text, nextFolding);
          }
        }
      }
    }

    return structuredClone(updated);
  }

  async listCategories(languageId: string): Promise<Category[]> {
    return structuredClone(
      this.categories
        .filter((cat) => cat.language_id === languageId)
        .sort((a, b) => a.name_fr.localeCompare(b.name_fr)),
    );
  }

  async createCategory(input: CreateCategoryInput): Promise<Category> {
    const parsed = createCategorySchema.parse(input);
    const nameFr = normalizeNFC(parsed.name_fr);
    const nameEn = normalizeNFC(parsed.name_en ?? '') || nameFr;
    const slug = parsed.slug
      ? slugifyCategoryName(parsed.slug)
      : slugifyCategoryName(nameFr);

    const duplicate = this.categories.some(
      (c) => c.language_id === parsed.language_id && c.slug === slug,
    );
    if (duplicate) {
      throw new Error('Cette catégorie existe déjà pour cette langue.');
    }

    const created: Category = {
      id: `cat-${crypto.randomUUID()}`,
      language_id: parsed.language_id,
      slug,
      name_fr: nameFr,
      name_en: nameEn,
      parent_id: parsed.parent_id ?? null,
    };
    this.categories.push(created);
    return structuredClone(created);
  }

  async updateCategory(
    id: string,
    input: UpdateCategoryInput,
  ): Promise<Category> {
    const parsed = updateCategorySchema.parse(input);
    const idx = this.categories.findIndex((c) => c.id === id);
    if (idx < 0) {
      throw new Error('Catégorie introuvable.');
    }
    const current = this.categories[idx];
    const nextFr =
      parsed.name_fr !== undefined ? normalizeNFC(parsed.name_fr) : current.name_fr;
    const nextEn =
      parsed.name_en !== undefined
        ? normalizeNFC(parsed.name_en) || nextFr
        : current.name_en;
    const nextSlug =
      parsed.slug !== undefined
        ? slugifyCategoryName(parsed.slug)
        : current.slug;

    const updated: Category = {
      ...current,
      name_fr: nextFr,
      name_en: nextEn,
      slug: nextSlug,
      parent_id:
        parsed.parent_id !== undefined ? parsed.parent_id : current.parent_id,
    };
    this.categories[idx] = updated;
    return structuredClone(updated);
  }

  async countCategoryEntries(categoryId: string): Promise<number> {
    return this.entries.filter((e) => e.category_id === categoryId).length;
  }

  async deleteCategory(id: string): Promise<void> {
    this.categories = this.categories.filter((c) => c.id !== id);
    for (const entry of this.entries) {
      if (entry.category_id === id) {
        entry.category_id = null;
      }
    }
    for (const prompt of this.prompts) {
      if (prompt.category_id === id) {
        prompt.category_id = null;
      }
    }
  }

  private canManageLanguagePrompts(languageId: string): boolean {
    if (!this.actor.userId || this.actor.globalRole === 'visitor') {
      return false;
    }
    if (this.actor.globalRole === 'admin') {
      return true;
    }
    const members = this.membersByLanguage.get(languageId) ?? [];
    return members.some(
      (m) => m.user_id === this.actor.userId && m.role === 'steward',
    );
  }

  async listLanguagePrompts(languageId: string): Promise<LanguagePrompt[]> {
    if (!this.actor.userId || this.actor.globalRole === 'visitor') {
      throw new Error('Connexion requise pour consulter les invites.');
    }
    return structuredClone(
      this.prompts
        .filter((p) => p.language_id === languageId)
        .sort((a, b) => a.position - b.position),
    );
  }

  async importLanguagePrompts(
    languageId: string,
    rows: CreateLanguagePromptInput[],
  ): Promise<LanguagePrompt[]> {
    if (!this.canManageLanguagePrompts(languageId)) {
      throw new Error(
        'Droits insuffisants : seuls les responsables de la langue et les administrateurs peuvent importer des invites.',
      );
    }

    const created: LanguagePrompt[] = [];
    const now = new Date().toISOString();
    for (const raw of rows) {
      const parsed = createLanguagePromptSchema.parse({
        ...raw,
        language_id: languageId,
      });
      const prompt: LanguagePrompt = {
        id: `prompt-${crypto.randomUUID()}`,
        language_id: parsed.language_id,
        text_fr: parsed.text_fr,
        text_en: parsed.text_en ?? null,
        category_id: parsed.category_id ?? null,
        position: parsed.position,
        created_at: now,
      };
      this.prompts.push(prompt);
      created.push(prompt);
    }

    return structuredClone(created);
  }

  async deleteLanguagePrompt(id: string): Promise<void> {
    const target = this.prompts.find((p) => p.id === id);
    if (!target) return;
    if (!this.canManageLanguagePrompts(target.language_id)) {
      throw new Error('Droits insuffisants pour supprimer cette invite.');
    }
    this.prompts = this.prompts.filter((p) => p.id !== id);
    for (const entry of this.entries) {
      if (entry.prompt_id === id) {
        entry.prompt_id = null;
      }
    }
  }

  async listPromptAnswerCounts(
    languageId: string,
  ): Promise<Record<string, number>> {
    // Une entrée répond à une invite si elle y est rattachée (Dis-le) OU si sa traduction française
    // correspond au texte de l'invite (Contribuer, Saisie rapide, import en masse). Les rejets ne comptent pas.
    const promptIdsByLabel = new Map<string, string[]>();
    for (const prompt of this.prompts) {
      if (prompt.language_id !== languageId) continue;
      const label = normalizePromptLabel(prompt.text_fr);
      if (!label) continue;
      promptIdsByLabel.set(label, [
        ...(promptIdsByLabel.get(label) ?? []),
        prompt.id,
      ]);
    }
    const counts: Record<string, number> = {};
    for (const entry of this.entries) {
      if (entry.language_id !== languageId || entry.status === 'rejected') {
        continue;
      }
      const matched = new Set<string>();
      if (entry.prompt_id) matched.add(entry.prompt_id);
      for (const sense of entry.senses) {
        for (const translation of sense.translations) {
          if (translation.lang_code !== 'fr') continue;
          for (const promptId of promptIdsByLabel.get(
            normalizePromptLabel(translation.text),
          ) ?? []) {
            matched.add(promptId);
          }
        }
      }
      for (const promptId of matched) {
        counts[promptId] = (counts[promptId] ?? 0) + 1;
      }
    }
    return counts;
  }

  async listUserAnsweredPromptIds(
    languageId: string,
    userId: string,
  ): Promise<string[]> {
    const ids = new Set<string>();
    for (const entry of this.entries) {
      if (
        entry.language_id === languageId &&
        entry.created_by === userId &&
        entry.prompt_id
      ) {
        ids.add(entry.prompt_id);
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
    const startMs = startOfDay.getTime();
    return this.entries.filter((entry) => {
      if (entry.language_id !== languageId || entry.created_by !== userId) {
        return false;
      }
      const createdMs = Date.parse(entry.created_at);
      return Number.isFinite(createdMs) && createdMs >= startMs;
    }).length;
  }

  async listLanguageMembers(languageId: string): Promise<LanguageMember[]> {
    return structuredClone(this.membersByLanguage.get(languageId) ?? []);
  }

  async addLanguageMemberByEmail(
    languageId: string,
    email: string,
    role: LanguageMemberRole,
  ): Promise<void> {
    const normalized = email.trim().toLowerCase();
    const account = PREVIEW_ACCOUNTS.find(
      (a) => a.email.toLowerCase() === normalized,
    );
    if (!account) {
      throw new Error(
        "Aucun compte pour cet e-mail : la personne doit d'abord s'inscrire",
      );
    }

    const list = this.membersByLanguage.get(languageId) ?? [];
    const existingIdx = list.findIndex((m) => m.user_id === account.user_id);
    const nextMember: LanguageMember = {
      user_id: account.user_id,
      display_name: account.display_name,
      email_masked: maskEmail(account.email),
      role,
    };
    if (existingIdx >= 0) {
      list[existingIdx] = nextMember;
    } else {
      list.push(nextMember);
    }
    this.membersByLanguage.set(languageId, list);
  }

  async updateLanguageMemberRole(
    languageId: string,
    userId: string,
    role: LanguageMemberRole,
  ): Promise<void> {
    const list = this.membersByLanguage.get(languageId) ?? [];
    const idx = list.findIndex((m) => m.user_id === userId);
    if (idx < 0) {
      throw new Error('Membre introuvable.');
    }
    if (list[idx].role === 'steward' && role !== 'steward') {
      const stewardCount = list.filter((m) => m.role === 'steward').length;
      if (stewardCount <= 1) {
        throw new Error(
          'Impossible de retirer le dernier responsable de la langue.',
        );
      }
    }
    list[idx] = {...list[idx], role};
    this.membersByLanguage.set(languageId, list);
  }

  async removeLanguageMember(languageId: string, userId: string): Promise<void> {
    const list = this.membersByLanguage.get(languageId) ?? [];
    const target = list.find((m) => m.user_id === userId);
    if (target?.role === 'steward') {
      const stewardCount = list.filter((m) => m.role === 'steward').length;
      if (stewardCount <= 1) {
        throw new Error(
          'Impossible de retirer le dernier responsable de la langue.',
        );
      }
    }
    this.membersByLanguage.set(
      languageId,
      list.filter((m) => m.user_id !== userId),
    );
  }

  async searchEntries(options: SearchEntriesOptions): Promise<Entry[]> {
    const lang = this.languages.find((l) => l.id === options.languageId);
    const folding = lang?.search_folding ?? {};

    const filtered = this.entries.filter((entry) => {
      if (entry.language_id !== options.languageId) return false;
      if (
        !options.includeNonValidated &&
        (entry.status !== 'validated' ||
          entry.needsTranscription ||
          entry.headword === null)
      ) {
        return false;
      }
      if (options.categoryId && entry.category_id !== options.categoryId) {
        return false;
      }
      if (options.letter) {
        if (!entry.headword) return false;
        const first = foldForSearch(entry.headword.slice(0, 1), folding);
        if (first !== foldForSearch(options.letter, folding)) return false;
      }
      return true;
    });

    const {rankAndFilterEntries} = await import('./search');
    return structuredClone(
      options.query
        ? rankAndFilterEntries(filtered, options.query, folding)
        : filtered.sort((a, b) =>
            (a.headword ?? '').localeCompare(b.headword ?? ''),
          ),
    );
  }

  async getEntryById(id: string): Promise<Entry | null> {
    const found = this.entries.find((e) => e.id === id) ?? null;
    return found ? structuredClone(found) : null;
  }

  async createEntry(input: CreateEntryInput): Promise<Entry> {
    const parsed = createEntrySchema.parse(input);
    const lang = this.languages.find((l) => l.id === parsed.language_id);
    if (
      parsed.status === 'validated' &&
      (parsed.needsTranscription || parsed.headword === null)
    ) {
      throw new Error('Impossible de publier une entrée sans mot écrit.');
    }
    if (
      parsed.status === 'validated' &&
      this.actor.globalRole !== 'admin' &&
      lang?.status !== 'active'
    ) {
      throw new Error(
        "Une langue en attente de validation ne peut pas recevoir d'entrées publiées directement par un non-administrateur.",
      );
    }
    const folding = lang?.search_folding ?? {};
    const now = new Date().toISOString();
    const entryId = `entry-${crypto.randomUUID()}`;

    const entry: Entry = {
      id: entryId,
      language_id: parsed.language_id,
      headword: parsed.headword,
      headword_folded: parsed.headword
        ? foldForSearch(parsed.headword, folding)
        : '',
      needsTranscription: parsed.needsTranscription,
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
      created_by: this.actor.userId ?? 'local-preview-user',
      validated_by:
        parsed.status === 'validated'
          ? (this.actor.userId ?? 'local-preview-user')
          : null,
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

  async deleteEntry(id: string): Promise<void> {
    this.entries = this.entries.filter((e) => e.id !== id);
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
    if (
      input.decision === 'approved' &&
      (target.needsTranscription || target.headword === null)
    ) {
      throw new Error('Impossible de publier une entrée sans mot écrit.');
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

  async transcribeEntry(input: TranscribeEntryInput): Promise<Entry> {
    const normalizedHeadword = normalizeNFC(input.headword ?? '');
    if (!normalizedHeadword) {
      throw new Error('L’écriture du mot est requise.');
    }

    const target = this.entries.find((e) => e.id === input.entryId);
    if (!target) {
      throw new Error('Entrée introuvable.');
    }
    if (target.audio_recordings.length === 0) {
      throw new Error(
        'Au moins un enregistrement audio est requis pour transcrire cette entrée.',
      );
    }

    const reviewComment = input.comment?.trim() || 'Transcription et validation';
    for (const rec of target.audio_recordings) {
      if (rec.status === 'pending') {
        await this.moderateAudio({
          audioId: rec.id,
          decision: 'approved',
          comment: reviewComment,
        });
      }
    }

    const lang = this.languages.find((l) => l.id === target.language_id);
    const folding = lang?.search_folding ?? {};

    target.headword = normalizedHeadword;
    target.headword_folded = foldForSearch(normalizedHeadword, folding);
    target.needsTranscription = false;
    target.status = 'validated';
    target.validated_by = 'local-preview-moderator';
    if (input.toneNotes !== undefined) {
      target.tone_notes = input.toneNotes?.trim()
        ? normalizeNFC(input.toneNotes)
        : null;
    }
    if (input.ipa !== undefined) {
      target.ipa = input.ipa?.trim() ? normalizeNFC(input.ipa) : null;
    }
    target.updated_at = new Date().toISOString();

    this.reviews.unshift({
      id: `rev-${crypto.randomUUID()}`,
      target_type: 'entry',
      target_id: target.id,
      reviewer_id: 'local-preview-moderator',
      decision: 'approved',
      comment: reviewComment,
      created_at: new Date().toISOString(),
    });

    return structuredClone(target);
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
