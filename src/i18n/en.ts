import type {Messages} from './fr';

export const en: Messages = {
  brand: 'MboaLang',
  nav: {
    home: 'Home',
    dictionary: 'Dictionary',
    contribute: 'Contribute',
    quickEntry: 'Quick entry',
    bulkImport: 'Import',
    moderation: 'Moderation',
    admin: 'Admin',
    typoTest: 'Typo test',
    about: 'About',
    legal: 'Legal',
    login: 'Sign in',
  },
  actions: {
    installApp: 'Install',
    installIOS: 'Install on iOS',
    close: 'Close',
    toggleThemeDark: 'Dark mode',
    toggleThemeLight: 'Light mode',
    switchLang: 'FR',
    openTypoTest: 'Open typographic test',
    requestPersist: 'Request persistent storage',
  },
  home: {
    kicker: 'Multilingual lexical platform · V1',
    title: 'Document, preserve, and share every word with precision.',
    subtitle:
      'MboaLang brings together the collaborative audio dictionary, offline-first field entry desk, and structured bulk import for local languages.',
    modePreviewLabel: 'Local preview active — [EXEMPLE] placeholder data only',
    modeSupabaseLabel: 'Connected to Supabase',
    storageTitle: 'Browser offline storage',
    storagePersisted:
      'Persistent storage granted. Future offline entries and audio recordings are protected from automatic eviction.',
    storageNotPersisted:
      'Warning: the browser has not guaranteed persistent storage yet. Install the app or grant persistence to safeguard the outbox queue.',
    storageUnsupported:
      'This browser does not support navigator.storage.persist(). Export your data regularly in CSV/JSON.',
    offlineBanner: 'Offline — cached view and local queue active.',
    sampleSectionTitle: 'Lexical model preview [EXEMPLE]',
    sampleSectionDesc:
      'Entries below are clearly marked [EXEMPLE] placeholders illustrating the multi-sense structure (senses, translations, examples, forms).',
    typoCardTitle: 'Glyph and combining tone diacritic check',
    typoCardDesc:
      'Inspect ɛ, ɔ, ŋ, ɓ, ɗ, ə, ʉ and combining tone marks in light and dark mode on your phone before notebook digitization.',
    roadmapTitle: 'V1 Workspaces',
    roadmapM1: 'Quick entry · Digitize your notebook offline and export',
    roadmapM2: 'Bulk import · Upload CSV or Excel (.xlsx) batches',
    roadmapM3: 'Moderation · Review pending contributions and audio clips',
  },
  typo: {
    kicker: 'Typographic verification · Charis SIL',
    title: 'Special characters and combining tones test',
    subtitle:
      'Verify on your phone that every special vowel, implosive consonant, and combining tone diacritic renders cleanly in both light and dark mode.',
    fontNotice:
      'Strict 3-font policy: Fraunces is reserved for FR/EN headings; all target-language text uses Charis SIL.',
    baseCharsTitle: 'Base characters (lowercase and uppercase)',
    tonesTitle: 'Combining diacritics on vowels and nasals',
    interactiveTitle: 'Interactive test pad and NFC normalization',
    interactivePlaceholder: 'Type or tap characters to test rendering...',
    clear: 'Clear',
    nfcCodepoints: 'Unicode codepoints (NFC)',
    nfdCodepoints: 'Decomposed codepoints (NFD)',
    sizesTitle: 'Readability scale (Charis SIL)',
  },
  iosGuide: {
    title: 'Install MboaLang on iPhone / iPad',
    step1: '1. Tap the Share button in Safari toolbar.',
    step2: '2. Scroll down and tap "Add to Home Screen".',
  },
  footer: {
    notice: 'MboaLang · V1 · Multilingual UI (FR/EN)',
    license: 'Contributions under CC BY-SA 4.0',
  },
};
