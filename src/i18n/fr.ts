export const fr = {
  brand: 'MboaLang',
  nav: {
    home: 'Accueil',
    dictionary: 'Dictionnaire',
    contribute: 'Contribuer',
    sayIt: 'Dis-le',
    proposeLanguage: 'Proposer une langue',
    myLanguages: 'Mes langues',
    quickEntry: 'Saisie rapide',
    bulkImport: 'Import',
    moderation: 'Modération',
    admin: 'Administration',
    manage: 'Gérer',
    myAccount: 'Mon compte',
    signOut: 'Se déconnecter',
    menu: 'Menu',
    navigationGroup: 'Navigation',
    accountGroup: 'Compte',
    typoTest: 'Test typo',
    about: 'À propos',
    legal: 'Mentions légales',
    contact: 'Contact',
    login: 'Se connecter',
  },
  actions: {
    installApp: 'Installer',
    installIOS: 'Installer sur iOS',
    close: 'Fermer',
    toggleThemeDark: 'Mode sombre',
    toggleThemeLight: 'Mode clair',
    switchLang: 'EN',
    openTypoTest: 'Ouvrir le test typographique',
    requestPersist: 'Activer le stockage persistant',
  },
  home: {
    kicker: 'LES LANGUES DU CAMEROUN',
    title: 'Les langues du Cameroun, à portée de voix.',
    subtitle:
      'Cherchez un mot dans nos dictionnaires communautaires, écoutez sa prononciation et ajoutez ceux utilisés autour de vous.',
    searchLabel: 'Rechercher un mot',
    searchPlaceholder: 'En français ou dans une langue du Cameroun',
    searchButton: 'Chercher',
    contributeButton: 'Apporter ma voix',
    sayItCta: "Pas d'idée ? Laisse-toi guider",
    statsEntriesLabel: 'Entrées validées',
    statsAudiosLabel: 'Voix',
    chooseLanguageTitle: 'Choisis une langue',
    proposeTitle: "Ta langue n'est pas là ?",
    proposeAction: 'Propose-la',
    wordOfDayTitle: 'Mot du jour',
    wordOfDayListen: 'Écouter la prononciation',
    wordOfDayViewEntry: 'Voir la fiche',
    modePreviewLabel: 'Aperçu local actif — données marquées [EXEMPLE] uniquement',
    modeSupabaseLabel: 'En ligne — synchronisation active',
    storageTitle: 'Stockage hors ligne du navigateur',
    storagePersisted:
      'Enregistrement durable activé. Vos futures saisies et voix hors ligne sont protégées contre l’effacement automatique.',
    storageNotPersisted:
      'Attention : le navigateur n’a pas encore garanti la conservation des données locales. Installez l’application ou autorisez la conservation pour protéger vos envois hors ligne.',
    storageUnsupported:
      'Ce navigateur ne garantit pas la conservation automatique des données hors ligne. Exportez régulièrement vos données.',
    offlineBanner: 'Hors connexion — mode lecture et mise en file locale actif.',
    sampleSectionTitle: 'Aperçu du modèle lexical [EXEMPLE]',
    sampleSectionDesc:
      'Les entrées ci-dessous sont des gabarits fictifs marqués [EXEMPLE] illustrant la structure des fiches (sens, traductions, exemples et variantes).',
    typoCardTitle: 'Vérification des glyphes et diacritiques tonals',
    typoCardDesc:
      'Inspectez ɛ, ɔ, ŋ, ɓ, ɗ, ə, ʉ et les tons combinants en clair et en sombre sur votre téléphone avant toute saisie du cahier.',
    roadmapTitle: 'Espaces de travail V1',
    roadmapM1: 'Saisie rapide · Numériser votre cahier hors-ligne et exporter',
    roadmapM2: 'Import en masse · Charger des lots CSV ou Excel (.xlsx)',
    roadmapM3: 'Modération · Valider les contributions et audios en attente',
  },
  typo: {
    kicker: 'Validation typographique · Charis SIL',
    title: 'Test des caractères spéciaux et tons combinants',
    subtitle:
      'Vérifiez sur votre téléphone que chaque voyelle ouverte, consonne implosive et accent tonal combinant s’aligne correctement en mode clair et en mode sombre.',
    fontNotice:
      'Politique stricte (3 polices max) : Fraunces est réservée aux titres FR/EN ; tout texte en langue cible utilise Charis SIL.',
    baseCharsTitle: 'Caractères de base (minuscules et majuscules)',
    tonesTitle: 'Diacritiques combinants sur voyelles et nasales',
    interactiveTitle: 'Banc d’essai interactif des caractères',
    interactivePlaceholder: 'Tapez ou insérez des caractères pour tester le rendu...',
    clear: 'Effacer',
    nfcCodepoints: 'Codes des caractères assemblés',
    nfdCodepoints: 'Codes des caractères séparés',
    sizesTitle: 'Échelle de lisibilité (Charis SIL)',
  },
  iosGuide: {
    title: 'Installer MboaLang sur iPhone / iPad',
    step1: '1. Touchez le bouton Partager dans la barre Safari.',
    step2: '2. Faites défiler puis touchez « Sur l’écran d’accueil ».',
  },
  footer: {
    notice: 'Plateforme collaborative des langues du Cameroun (FR/EN)',
    license: 'Contributions sous licence CC BY-SA 4.0',
  },
  lexicon: {
    word: 'Mot',
    ipa: 'Prononciation (alphabet phonétique)',
    entryTypeWord: 'Mot',
    entryTypePhrase: 'Expression courte',
    entryTypeExpression: 'Expression',
    entryTypeProverb: 'Proverbe',
  },
  contribute: {
    kicker: 'Contribution ouverte',
    title: 'Apporter un mot ou une voix',
    subtitle:
      'Partagez un mot utilisé dans votre communauté. L’équipe le relira avant sa publication dans le dictionnaire.',
    languageLabel: 'Langue',
    changeLanguage: 'Changer',
    wordInLanguage: (languageName?: string) =>
      languageName ? `Le mot en ${languageName}` : 'Le mot dans votre langue',
    optionalWordBadge: 'facultatif',
    wordOptionalHelper: "Si tu sais l'écrire, écris-le ici",
    wordPlaceholder: "Si tu sais l'écrire, écris-le ici…",
    frenchMeaningLabel: 'Ce que ça veut dire en français',
    frenchMeaningPlaceholder: 'Ex. eau, bonjour, arbre…',
    voiceButton: 'Dire le mot à voix haute',
    voiceStopButton: 'Arrêter l’enregistrement',
    voiceRetryButton: 'Ré-enregistrer',
    voiceOptionalHint: 'Enregistre ta voix · 30 secondes maximum',
    voiceImportButton: 'Ou choisir un fichier audio',
    voiceConsentSummary:
      'En enregistrant, vous confirmez que la personne qui parle accepte de partager sa voix publiquement dans ce dictionnaire ouvert.',
    voiceConsentCheckbox:
      'Je confirme que la personne qui parle est d’accord pour partager cet enregistrement dans le dictionnaire.',
    voiceConsentReminder:
      'Cochez la case ci-dessus pour joindre votre voix à ce mot.',
    voiceSpeakerLabel: 'Prénom ou nom de la personne qui parle (facultatif)',
    deleteAudio: 'Supprimer',
    deleteAudioAria: 'Supprimer l’enregistrement',
    detailsToggle: 'Ajouter des détails (facultatif)',
    englishLabel: 'Traduction en anglais',
    partOfSpeechLabel: 'Catégorie grammaticale (nom, verbe…)',
    ipaLabel: 'Prononciation (alphabet phonétique)',
    toneNotesLabel: 'Notes tonales (ton haut, ton bas…)',
    variantLabel: 'Variante ou village',
    exampleSourceLabel: 'Phrase d’exemple dans la langue',
    exampleFrenchLabel: 'Ce que veut dire cette phrase en français',
    notesLabel: 'Notes de terrain ou contexte',
    exampleFieldLabel: 'Phrase d’exemple',
    submitButton: 'Envoyer le mot',
    submittingButton: 'Envoi en cours…',
    thankYouTitle: 'Merci pour votre mot !',
    thankYouSynced:
      'Votre proposition a bien été envoyée pour relecture avant publication.',
    thankYouVoiceOnly:
      "Merci ! Ton mot est enregistré, l'équipe l'écrira avant de le publier.",
    thankYouOffline:
      'Votre proposition est enregistrée sur votre appareil et sera envoyée automatiquement dès le retour de la connexion.',
    addAnotherButton: 'Ajouter un autre mot',
    missingRequired:
      'Enregistrez votre voix ou écrivez le mot, puis indiquez ce que ça veut dire en français.',
    missingVoiceOrWord:
      'Enregistrez votre voix ou écrivez le mot dans la langue.',
    missingFrenchMeaning:
      'Veuillez indiquer ce que ça veut dire en français.',
    audioUploadFailed:
      'L’envoi de l’enregistrement vocal a échoué. Votre mot n’a pas été créé ; réessayez.',
    examplePairRequired:
      'Pour ajouter un exemple, remplissez la phrase dans la langue et sa traduction en français.',
    signInRequired: 'Connectez-vous pour pouvoir envoyer votre mot.',
    duplicateWarning: (words: string) =>
      `Un mot proche existe déjà : ${words}`,
    browseDictionary: 'Voir le dictionnaire',
    signInPromptPreview:
      'Pour tester l’envoi en aperçu local, choisissez un profil contributeur sur la page Connexion.',
    signInPromptSupabase:
      'Connectez-vous pour pouvoir envoyer un mot ou un enregistrement vocal.',
    guideTitle: 'Comment ça marche ?',
    guideStep1:
      '1. Appuyez sur le micro pour dire le mot à voix haute (ou écrivez-le si vous savez l’écrire).',
    guideStep2: '2. Indiquez ce que le mot veut dire en français.',
    guideStep3:
      '3. Votre envoi fonctionne même sans réseau et part dès que vous êtes connecté.',
  },
  sayIt: {
    kicker: 'Mode guidé à la voix',
    titleForLanguage: (languageName?: string) =>
      languageName ? `Dis-le en ${languageName}` : 'Dis-le dans ta langue',
    subtitle:
      'Lisez le mot en français puis dites-le dans votre langue à voix haute. Vous pouvez aussi l\'écrire si vous préférez.',
    recordHint: 'Appuyez sur le micro et dites-le à voix haute · 30 s max',
    orWrite: 'ou',
    writeLabel: (languageName?: string) =>
      languageName ? `Écrivez-le en ${languageName}` : 'Écrivez-le dans votre langue',
    writeHelper:
      'Si vous préférez écrire, ou si vous savez l\'écrire, tapez le mot ici. La voix et l\'écriture sont toutes deux acceptées.',
    writePlaceholder: 'Écrivez le mot ici…',
    answerRequired: 'Enregistrez votre voix ou écrivez le mot.',
    nextButton: 'Suivant',
    submittingButton: 'Enregistrement…',
    skipButton: 'Je ne sais pas',
    progressLabel: (current: number, total: number) =>
      `Invite ${current} sur ${total}`,
    emptyTitle: 'Aucune invite disponible pour le moment',
    emptyDescription:
      'Aucune invite n’a encore été ajoutée pour cette langue. Demandez à un responsable d’importer une liste d’invites ou ajoutez un mot librement.',
    managePromptsLink: 'Importer des invites (Administration)',
    freeContributeLink: 'Apporter un mot librement',
    signInRequired:
      'Connectez-vous pour enregistrer vos réponses vocales dans le mode guidé.',
    completedTitle: 'Merci pour votre participation !',
    completedSummary: (recorded: number, skipped: number) =>
      `${recorded} réponse(s) vocale(s) enregistrée(s) et ${skipped} passée(s). L’équipe les écrira avant publication dans le dictionnaire.`,
    completedOfflineNote:
      'Certaines réponses sont en attente sur votre appareil et seront envoyées automatiquement dès le retour du réseau.',
    restartButton: 'Recommencer la série',
    browseDictionary: 'Voir le dictionnaire',
    guideTitle: 'Comment ça marche ?',
    guideStep1: '1. Lisez le mot ou la phrase en français.',
    guideStep2: '2. Enregistrez votre voix puis touchez « Suivant ».',
    guideStep3:
      '3. Si vous ne savez pas comment le dire, touchez simplement « Je ne sais pas ».',
    themesTitle: 'Choisis un thème',
    themesSubtitle:
      'Les mots les moins enregistrés par la communauté arrivent en premier.',
    startButton: 'Commencer',
    recommendedLabel: 'Conseillé',
    changeThemeButton: 'Changer de thème',
    generalThemeName: 'Autres mots',
    remainingLabel: (remaining: number) =>
      remaining === 0
        ? 'Terminé'
        : remaining === 1
          ? '1 mot restant'
          : `${remaining} mots restants`,
    themeProgressCounts: (done: number, total: number) => `${done} / ${total}`,
    todayCountBanner: (count: number) =>
      count === 1
        ? "1 mot enregistré aujourd'hui"
        : `${count} mots enregistrés aujourd'hui`,
    themeCompletedTitle: (themeName: string) =>
      `Bravo ! Thème « ${themeName} » terminé`,
    themeCompletedDescription:
      'Merci pour votre voix ! Vous avez parcouru toutes les invites disponibles de ce thème.',
    nextThemeButton: 'Passer au thème suivant',
    allThemesCompletedTitle: 'Bravo ! Toutes les invites sont traitées',
    allThemesCompletedDescription:
      'Vous avez répondu à ou passé toutes les invites disponibles pour cette langue. Merci pour votre contribution !',
    resetSkippedButton: 'Revoir les invites passées',
    themeRemainingProgress: (remaining: number) =>
      remaining === 1 ? '1 mot restant' : `${remaining} mots restants`,
  },
};

export type Messages = typeof fr;
