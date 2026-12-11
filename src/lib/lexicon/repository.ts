import type {
  AdminDashboardStats,
  AttachAudioInput,
  AudioRecording,
  Category,
  CreateEntryInput,
  Entry,
  Language,
  ModerationDecision,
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
  listCategories(languageId: string): Promise<Category[]>;
  searchEntries(options: SearchEntriesOptions): Promise<Entry[]>;
  getEntryById(id: string): Promise<Entry | null>;
  createEntry(input: CreateEntryInput): Promise<Entry>;
  attachAudio(input: AttachAudioInput): Promise<AudioRecording>;
  moderateEntry(input: ModerateEntryInput): Promise<Entry>;
  moderateAudio(input: ModerateAudioInput): Promise<AudioRecording>;
  getAdminStats(languageId?: string): Promise<AdminDashboardStats>;
}
