export const fr = {
  brand: 'MboaLang',
  nav: {
    home: 'Accueil',
    dictionary: 'Dictionnaire',
    contribute: 'Contribuer',
    quickEntry: 'Saisie rapide',
    bulkImport: 'Import',
    moderation: 'Modération',
    admin: 'Admin',
    typoTest: 'Test typo',
    about: 'À propos',
    legal: 'Mentions légales',
    login: 'Connexion',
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
    kicker: 'Plateforme lexicale multi-langues · V1',
    title: 'Documenter, préserver et transmettre chaque mot avec justesse.',
    subtitle:
      'MboaLang réunit le dictionnaire sonore collaboratif, la saisie rapide de terrain hors-ligne et l’import structuré pour les langues locales.',
    modePreviewLabel: 'Aperçu local actif — données marquées [EXEMPLE] uniquement',
    modeSupabaseLabel: 'Connecté à Supabase',
    storageTitle: 'Stockage hors-ligne du navigateur',
    storagePersisted:
      'Stockage persistant accordé. Vos futures saisies et audios hors-ligne sont protégés contre l’effacement automatique.',
    storageNotPersisted:
      'Attention : le navigateur n’a pas encore garanti la persistance du stockage local. Installez l’application ou autorisez la persistance pour protéger la file d’envoi (outbox).',
    storageUnsupported:
      'Ce navigateur ne prend pas en charge navigator.storage.persist(). Exportez régulièrement vos données en CSV/JSON.',
    offlineBanner: 'Hors connexion — mode lecture et mise en file locale actif.',
    sampleSectionTitle: 'Aperçu du modèle lexical [EXEMPLE]',
    sampleSectionDesc:
      'Les entrées ci-dessous sont des gabarits fictifs marqués [EXEMPLE] illustrant la structure multi-sens (senses, translations, examples, forms).',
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
    interactiveTitle: 'Banc d’essai interactif et normalisation NFC',
    interactivePlaceholder: 'Tapez ou insérez des caractères pour tester le rendu...',
    clear: 'Effacer',
    nfcCodepoints: 'Points de code Unicode (NFC)',
    nfdCodepoints: 'Points de code décomposés (NFD)',
    sizesTitle: 'Échelle de lisibilité (Charis SIL)',
  },
  iosGuide: {
    title: 'Installer MboaLang sur iPhone / iPad',
    step1: '1. Touchez le bouton Partager dans la barre Safari.',
    step2: '2. Faites défiler puis touchez « Sur l’écran d’accueil ».',
  },
  footer: {
    notice: 'MboaLang · V1 · Interface multilingue (FR/EN)',
    license: 'Contributions sous licence CC BY-SA 4.0',
  },
};

export type Messages = typeof fr;
