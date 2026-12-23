export type GlobalRole = 'visitor' | 'contributor' | 'moderator' | 'admin';
export type LanguageMemberRole = 'contributor' | 'moderator' | 'steward';
export type LanguageStatus = 'draft' | 'active' | 'archived';
export type EntryType = 'word' | 'phrase' | 'expression' | 'proverb';
export type EntrySource = 'cahier' | 'communauté' | 'import';
export type EntryStatus = 'draft' | 'pending' | 'validated' | 'rejected';
export type AudioStatus = 'pending' | 'validated' | 'rejected';
export type AudioBucket = 'audio-pending' | 'audio-validated';
export type OutboxSyncState = 'pending' | 'synced' | 'error';

export interface EntryFormVariant {
  label: string;
  form: string;
  notes?: string;
}

export interface Language {
  id: string;
  code: string;
  name: string;
  native_name: string;
  country: string;
  region: string;
  description: string;
  special_chars: string[];
  /** Configurable per-language folding table, empty {} unless explicitly provided by steward/admin */
  search_folding: Record<string, string>;
  license: string;
  status: LanguageStatus;
  created_by?: string | null;
  created_by_name?: string | null;
}

export interface Category {
  id: string;
  language_id: string;
  slug: string;
  name_fr: string;
  name_en: string;
  parent_id: string | null;
}

export interface LanguagePrompt {
  id: string;
  language_id: string;
  text_fr: string;
  text_en: string | null;
  category_id: string | null;
  position: number;
  created_at?: string;
}

export interface CreateLanguagePromptInput {
  language_id: string;
  text_fr: string;
  text_en?: string | null;
  category_id?: string | null;
  position?: number;
}

export interface PromptAnswerCount {
  prompt_id: string;
  answers: number;
}

export interface Translation {
  id: string;
  sense_id: string;
  lang_code: 'fr' | 'en';
  text: string;
  text_folded?: string;
  is_primary: boolean;
}

export interface Example {
  id: string;
  sense_id: string;
  text_source: string;
  text_fr: string;
  text_en: string | null;
}

export interface Sense {
  id: string;
  entry_id: string;
  position: number;
  part_of_speech: string | null;
  usage_notes: string | null;
  translations: Translation[];
  examples: Example[];
}

export interface AudioRecording {
  id: string;
  entry_id: string;
  bucket_name: AudioBucket;
  storage_path: string;
  speaker_name: string | null;
  duration_ms: number;
  file_size_bytes: number;
  mime_type: string;
  consent_given: true;
  consent_at: string;
  consent_version: string;
  speaker_consent_confirmed: true;
  status: AudioStatus;
  created_by: string;
  created_at: string;
  /** URL locale temporaire uniquement en aperçu local avant synchronisation */
  preview_url?: string;
}

export interface AttachAudioInput {
  entry_id: string;
  blob: Blob;
  mime_type: string;
  duration_ms: number;
  speaker_name?: string | null;
  consent_given: true;
  speaker_consent_confirmed: true;
  consent_at: string;
  consent_version: string;
  publish_directly?: boolean;
  access_token?: string | null;
}

export interface Entry {
  id: string;
  language_id: string;
  headword: string | null;
  headword_folded?: string;
  needsTranscription: boolean;
  ipa: string | null;
  tone_notes: string | null;
  entry_type: EntryType;
  category_id: string | null;
  prompt_id?: string | null;
  variant: string | null;
  forms: EntryFormVariant[];
  notes: string | null;
  source: EntrySource;
  status: EntryStatus;
  created_by: string;
  validated_by: string | null;
  senses: Sense[];
  audio_recordings: AudioRecording[];
  created_at: string;
  updated_at: string;
}

export interface CreateEntryInput {
  language_id: string;
  headword: string | null;
  needsTranscription?: boolean;
  ipa?: string | null;
  tone_notes?: string | null;
  entry_type: EntryType;
  category_id?: string | null;
  prompt_id?: string | null;
  variant?: string | null;
  forms?: EntryFormVariant[];
  notes?: string | null;
  source: EntrySource;
  status?: EntryStatus;
  senses: Array<{
    position: number;
    part_of_speech?: string | null;
    usage_notes?: string | null;
    translations: Array<{
      lang_code: 'fr' | 'en';
      text: string;
      is_primary: boolean;
    }>;
    examples?: Array<{
      text_source: string;
      text_fr: string;
      text_en?: string | null;
    }>;
  }>;
}

export type ModerationDecision = 'approved' | 'rejected';

export interface Review {
  id: string;
  target_type: 'entry' | 'audio';
  target_id: string;
  reviewer_id: string;
  decision: ModerationDecision;
  comment: string | null;
  created_at: string;
}

export interface ImportBatchSummary {
  id: string;
  language_id: string;
  filename: string;
  total_rows: number;
  imported: number;
  rejected: number;
  target_status: 'pending' | 'validated';
  created_by: string;
  created_at: string;
}

export interface AdminDashboardStats {
  totalEntries: number;
  validatedEntries: number;
  pendingEntries: number;
  rejectedEntries: number;
  entriesWithAudio: number;
  pendingAudioCount: number;
  validatedAudioCount: number;
  recentBatches: ImportBatchSummary[];
  recentReviews: Review[];
}

export interface CreateLanguageInput {
  code: string;
  name: string;
  native_name?: string;
  country: string;
  region: string;
  description?: string;
  special_chars?: string[];
  search_folding?: Record<string, string>;
  license?: string;
  status?: 'draft' | 'active';
}

export interface UpdateLanguageInput {
  code?: string;
  name?: string;
  native_name?: string;
  country?: string;
  region?: string;
  description?: string;
  special_chars?: string[];
  search_folding?: Record<string, string>;
  license?: string;
  status?: LanguageStatus;
}

export interface CreateCategoryInput {
  language_id: string;
  slug?: string;
  name_fr: string;
  name_en?: string;
  parent_id?: string | null;
}

export interface UpdateCategoryInput {
  name_fr?: string;
  name_en?: string;
  slug?: string;
  parent_id?: string | null;
}

export interface LanguageMember {
  user_id: string;
  display_name: string;
  email_masked: string;
  role: LanguageMemberRole;
}

export interface SuggestedTheme {
  slug: string;
  name_fr: string;
  name_en: string;
}

export const SUGGESTED_THEMES: readonly SuggestedTheme[] = [
  {slug: 'salutations', name_fr: 'Salutations', name_en: 'Greetings'},
  {slug: 'famille', name_fr: 'Famille', name_en: 'Family'},
  {slug: 'nombres', name_fr: 'Nombres', name_en: 'Numbers'},
  {slug: 'couleurs', name_fr: 'Couleurs', name_en: 'Colors'},
  {slug: 'animaux', name_fr: 'Animaux', name_en: 'Animals'},
  {slug: 'corps-humain', name_fr: 'Corps humain', name_en: 'Human body'},
  {slug: 'nourriture', name_fr: 'Nourriture', name_en: 'Food'},
  {slug: 'maison', name_fr: 'Maison', name_en: 'Home'},
  {slug: 'nature', name_fr: 'Nature', name_en: 'Nature'},
  {slug: 'temps', name_fr: 'Temps', name_en: 'Time'},
] as const;

export const LANGUAGE_LICENSES = [
  'CC BY-SA 4.0',
  'CC BY 4.0',
  'CC BY-NC-SA 4.0',
] as const;

export const COMMON_AFRICAN_SPECIAL_CHARS = [
  'ɛ',
  'ɔ',
  'ŋ',
  'ɓ',
  'ɗ',
  'ə',
  'ʉ',
  'ɑ',
  'ɩ',
  'ʋ',
  'ɲ',
  'ɣ',
  'ʔ',
  '́',
  '̀',
  '̂',
  '̌',
  '̄',
] as const;


