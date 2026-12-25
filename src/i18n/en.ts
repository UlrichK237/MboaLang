import type {Messages} from './fr';

export const en: Messages = {
  brand: 'MboaLang',
  nav: {
    home: 'Home',
    dictionary: 'Dictionary',
    contribute: 'Contribute',
    sayIt: 'Say it',
    proposeLanguage: 'Propose a language',
    myLanguages: 'My languages',
    quickEntry: 'Quick entry',
    bulkImport: 'Import',
    moderation: 'Moderation',
    admin: 'Administration',
    manage: 'Manage',
    myAccount: 'My account',
    signOut: 'Sign out',
    menu: 'Menu',
    navigationGroup: 'Navigation',
    accountGroup: 'Account',
    typoTest: 'Typo test',
    about: 'About',
    legal: 'Legal',
    contact: 'Contact',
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
    kicker: 'LANGUAGES OF CAMEROON',
    title: 'Cameroon’s languages, within reach of every voice.',
    subtitle:
      'Search a word across our community dictionaries, listen to its pronunciation, and add words spoken around you.',
    searchLabel: 'Search for a word',
    searchPlaceholder: 'In French or in a language of Cameroon',
    searchButton: 'Search',
    contributeButton: 'Contribute my voice',
    sayItCta: 'No idea? Let us guide you',
    statsEntriesLabel: 'Validated entries',
    statsAudiosLabel: 'Voices',
    chooseLanguageTitle: 'Choose a language',
    proposeTitle: 'Your language is missing?',
    proposeAction: 'Propose it',
    wordOfDayTitle: 'Word of the day',
    wordOfDayListen: 'Listen to pronunciation',
    wordOfDayViewEntry: 'View entry',
    modePreviewLabel: 'Local preview active — [EXEMPLE] placeholder data only',
    modeSupabaseLabel: 'Online — sync active',
    storageTitle: 'Browser offline storage',
    storagePersisted:
      'Durable storage enabled. Future offline entries and voice recordings are protected from automatic removal.',
    storageNotPersisted:
      'Warning: the browser has not guaranteed local storage persistence yet. Install the app or allow persistence to protect your offline submissions.',
    storageUnsupported:
      'This browser does not guarantee automatic offline storage persistence. Export your data regularly.',
    offlineBanner: 'Offline — cached view and local queue active.',
    sampleSectionTitle: 'Lexical model preview [EXEMPLE]',
    sampleSectionDesc:
      'Entries below are clearly marked [EXEMPLE] placeholders illustrating the multi-meaning entry structure (meanings, translations, examples, variants).',
    typoCardTitle: 'Glyph and combining tone diacritic check',
    typoCardDesc:
      'Inspect ɛ, ɔ, ŋ, ɓ, ɗ, ə, ʉ and combining tone marks in light and dark mode on your phone before notebook digitization.',
    roadmapTitle: 'V1 Workspaces',
    roadmapM1: 'Quick entry · Digitize your notebook offline and export',
    roadmapM2: 'Bulk import · Upload CSV or Excel (.xlsx) batches',
    roadmapM3: 'Moderation · Review awaiting contributions and audio clips',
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
    interactiveTitle: 'Interactive character test pad',
    interactivePlaceholder: 'Type or tap characters to test rendering...',
    clear: 'Clear',
    nfcCodepoints: 'Composed character codes',
    nfdCodepoints: 'Decomposed character codes',
    sizesTitle: 'Readability scale (Charis SIL)',
  },
  iosGuide: {
    title: 'Install MboaLang on iPhone / iPad',
    step1: '1. Tap the Share button in Safari toolbar.',
    step2: '2. Scroll down and tap "Add to Home Screen".',
  },
  footer: {
    notice: 'Collaborative platform for Cameroon’s languages (FR/EN)',
    license: 'Contributions under CC BY-SA 4.0',
  },
  lexicon: {
    word: 'Word',
    ipa: 'Pronunciation (phonetic alphabet)',
    entryTypeWord: 'Word',
    entryTypePhrase: 'Short phrase',
    entryTypeExpression: 'Expression',
    entryTypeProverb: 'Proverb',
  },
  contribute: {
    kicker: 'Open contribution',
    title: 'Contribute a word or voice',
    subtitle:
      'Share a word used in your community. The team will review it before publishing to the dictionary.',
    languageLabel: 'Language',
    changeLanguage: 'Change',
    wordInLanguage: (languageName?: string) =>
      languageName ? `The word in ${languageName}` : 'The word in your language',
    optionalWordBadge: 'optional',
    wordOptionalHelper: 'If you know how to write it, write it here',
    wordPlaceholder: 'If you know how to write it, write it here…',
    frenchMeaningLabel: 'What it means in French',
    frenchMeaningPlaceholder: 'E.g. eau, bonjour, arbre…',
    voiceButton: 'Say the word out loud',
    voiceStopButton: 'Stop recording',
    voiceRetryButton: 'Record again',
    voiceOptionalHint: 'Record your voice · 30 seconds max',
    voiceImportButton: 'Or choose an audio file',
    voiceConsentSummary:
      'By recording, you confirm that the speaker agrees to share their voice publicly in this open dictionary.',
    voiceConsentCheckbox:
      'I confirm that the speaker agrees to share this recording in the dictionary.',
    voiceConsentReminder:
      'Tick the box above to attach your voice to this word.',
    voiceSpeakerLabel: 'Speaker name (optional)',
    deleteAudio: 'Remove',
    deleteAudioAria: 'Remove recording',
    detailsToggle: 'Add details (optional)',
    englishLabel: 'English translation',
    partOfSpeechLabel: 'Part of speech (noun, verb…)',
    ipaLabel: 'Pronunciation (phonetic alphabet)',
    toneNotesLabel: 'Tone notes (high, low…)',
    variantLabel: 'Variant or village',
    exampleSourceLabel: 'Example sentence in the language',
    exampleFrenchLabel: 'What this sentence means in French',
    notesLabel: 'Field notes or context',
    exampleFieldLabel: 'Example sentence',
    submitButton: 'Send word',
    submittingButton: 'Sending…',
    thankYouTitle: 'Thank you for your contribution!',
    thankYouSynced:
      'Your submission has been sent for review before publication.',
    thankYouVoiceOnly:
      'Thank you! Your word is recorded, and the team will transcribe it before publishing.',
    thankYouOffline:
      'Your submission is saved on your device and will upload automatically when connected.',
    addAnotherButton: 'Add another word',
    missingRequired:
      'Record your voice or type the word, and enter its French meaning.',
    missingVoiceOrWord:
      'Please record your voice or type the word in the language.',
    missingFrenchMeaning: 'Please enter what it means in French.',
    audioUploadFailed:
      'Voice recording upload failed. Your entry was not saved; please try again.',
    examplePairRequired:
      'To add an example, fill in both the sentence and its French translation.',
    signInRequired: 'Please sign in to send your word.',
    duplicateWarning: (words: string) =>
      `A similar word already exists: ${words}`,
    browseDictionary: 'Browse dictionary',
    signInPromptPreview:
      'To test submissions in local preview, pick a contributor role on the Sign in page.',
    signInPromptSupabase:
      'Sign in to submit a word or voice recording.',
    guideTitle: 'How it works',
    guideStep1:
      '1. Tap the microphone to say the word out loud (or write it if you know how).',
    guideStep2: '2. Enter what the word means in French.',
    guideStep3:
      '3. Your submission works offline too and syncs as soon as you reconnect.',
  },
  sayIt: {
    kicker: 'Guided voice mode',
    titleForLanguage: (languageName?: string) =>
      languageName ? `Say it in ${languageName}` : 'Say it in your language',
    subtitle:
      'Read the French prompt and say it out loud in your language. You can also write it if you prefer.',
    recordHint: 'Tap the microphone and say it out loud · 30s max',
    orWrite: 'or',
    writeLabel: (languageName?: string) =>
      languageName ? `Write it in ${languageName}` : 'Write it in your language',
    writeHelper:
      'If you prefer writing, or if you know how to write it, type the word here. Voice and writing are both accepted.',
    writePlaceholder: 'Write the word here…',
    answerRequired: 'Record your voice or write the word.',
    nextButton: 'Next',
    submittingButton: 'Saving…',
    skipButton: "I don't know",
    progressLabel: (current: number, total: number) =>
      `Prompt ${current} of ${total}`,
    emptyTitle: 'No prompts available yet',
    emptyDescription:
      'No prompts have been added for this language yet. Ask a steward to import a prompt list or contribute a word freely.',
    managePromptsLink: 'Import prompts (Administration)',
    freeContributeLink: 'Contribute a word freely',
    signInRequired:
      'Sign in to record your spoken answers in guided voice mode.',
    completedTitle: 'Thank you for participating!',
    completedSummary: (recorded: number, skipped: number) =>
      `${recorded} voice response(s) saved and ${skipped} skipped. The team will transcribe them before publishing.`,
    completedOfflineNote:
      'Some responses are saved on your device and will upload automatically when connected.',
    restartButton: 'Start over',
    browseDictionary: 'Browse dictionary',
    guideTitle: 'How it works',
    guideStep1: '1. Read the French word or phrase shown on screen.',
    guideStep2: '2. Record your voice and tap "Next".',
    guideStep3:
      '3. If you are not sure how to say it, simply tap "I don\'t know".',
    themesTitle: 'Choose a theme',
    themesSubtitle:
      'Words with the fewest community recordings appear first.',
    startButton: 'Start',
    recommendedLabel: 'Recommended',
    changeThemeButton: 'Change theme',
    generalThemeName: 'Other words',
    remainingLabel: (remaining: number) =>
      remaining === 0
        ? 'Done'
        : remaining === 1
          ? '1 word left'
          : `${remaining} words left`,
    themeProgressCounts: (done: number, total: number) => `${done} / ${total}`,
    todayCountBanner: (count: number) =>
      count === 1 ? '1 word recorded today' : `${count} words recorded today`,
    themeCompletedTitle: (themeName: string) =>
      `Well done! Theme "${themeName}" complete`,
    themeCompletedDescription:
      'Thank you for your voice! You went through every available prompt in this theme.',
    nextThemeButton: 'Move to next theme',
    allThemesCompletedTitle: 'Well done! All prompts are done',
    allThemesCompletedDescription:
      'You have answered or skipped every available prompt for this language. Thank you for contributing!',
    resetSkippedButton: 'Review skipped prompts',
    themeRemainingProgress: (remaining: number) =>
      remaining === 1 ? '1 word left' : `${remaining} words left`,
  },
};
