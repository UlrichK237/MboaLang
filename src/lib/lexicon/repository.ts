import type {
  AdminDashboardStats,
  AttachAudioInput,
  AudioRecording,
  Category,
  CreateCategoryInput,
  CreateEntryInput,
  CreateLanguageInput,
  Entry,
  Language,
  LanguageMember,
  LanguageMemberRole,
  ModerationDecision,
  UpdateCategoryInput,
  UpdateLanguageInput,
} from './types';

export interface SearchEntriesOptions {
  languageId: string;
  query?: string;
  categoryId?: string;
  letter?: string;
  includeNonValidated?: boolean;
}

export interface ModerateEntryInput {
  entryId: string;
  decision: ModerationDecision;
  comment?: string;
  accessToken?: string | null;
}

export interface ModerateAudioInput {
  audioId: string;
  decision: ModerationDecision;
  comment?: string;
  accessToken?: string | null;
}

/**
 * Unified data repository interface shared across:
 * - LocalPreviewRepository (`[EXEMPLE]` placeholder data only)
 * - SupabaseLexiconRepository
 * Both implementations share the same validation and unit test suite.
 */
export interface LexiconRepository {
  readonly mode: 'local-preview' | 'supabase';
  listLanguages(): Promise<Language[]>;
  listManageableLanguages(): Promise<Language[]>;
  createLanguage(input: CreateLanguageInput): Promise<Language>;
  updateLanguage(id: string, input: UpdateLanguageInput): Promise<Language>;
  listCategories(languageId: string): Promise<Category[]>;
  createCategory(input: CreateCategoryInput): Promise<Category>;
  updateCategory(id: string, input: UpdateCategoryInput): Promise<Category>;
  deleteCategory(id: string): Promise<void>;
  countCategoryEntries(categoryId: string): Promise<number>;
  listLanguageMembers(languageId: string): Promise<LanguageMember[]>;
  addLanguageMemberByEmail(
    languageId: string,
    email: string,
    role: LanguageMemberRole,
  ): Promise<void>;
  updateLanguageMemberRole(
    languageId: string,
    userId: string,
    role: LanguageMemberRole,
  ): Promise<void>;
  removeLanguageMember(languageId: string, userId: string): Promise<void>;
  searchEntries(options: SearchEntriesOptions): Promise<Entry[]>;
  getEntryById(id: string): Promise<Entry | null>;
  createEntry(input: CreateEntryInput): Promise<Entry>;
  attachAudio(input: AttachAudioInput): Promise<AudioRecording>;
  moderateEntry(input: ModerateEntryInput): Promise<Entry>;
  moderateAudio(input: ModerateAudioInput): Promise<AudioRecording>;
  getAdminStats(languageId?: string): Promise<AdminDashboardStats>;
}
