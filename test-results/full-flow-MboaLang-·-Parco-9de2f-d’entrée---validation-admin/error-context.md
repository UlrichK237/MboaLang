# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: full-flow.spec.ts >> MboaLang · Parcours E2E complet >> connexion/compte -> proposition de langue -> soumission d’entrée -> validation admin
- Location: e2e/full-flow.spec.ts:4:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByTestId('role-matrix-card')
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByTestId('role-matrix-card') with timeout 10000ms
  - waiting for getByTestId('role-matrix-card')

```

```yaml
- link "Aller au contenu principal":
  - /url: "#main-content"
- banner:
  - link "MboaLang":
    - /url: /
  - navigation "Navigation principale":
    - link "Dictionnaire":
      - /url: /dictionnaire
    - link "Contribuer":
      - /url: /contribuer
    - link "Dis-le":
      - /url: /dis-le
    - link "À propos":
      - /url: /a-propos
  - button "Mon compte"
- main:
  - heading "Mon compte" [level=1]
  - text: Session active
  - heading "Contributeur [EXEMPLE]" [level=3]
  - paragraph: Contributeur
  - term: Rôle
  - definition: Contributeur
  - term: E-mail
  - definition: Aperçu local (aucun e-mail)
  - link "Contribuer":
    - /url: /contribuer
    - button "Contribuer"
  - link "Mes langues":
    - /url: /mes-langues
    - button "Mes langues"
  - button "Se déconnecter"
  - text: Langues dont je suis membre ou responsable
  - heading "Mes responsabilités linguistiques" [level=3]
  - list:
    - listitem: "[EXEMPLE] Langue de démonstration([EXEMPLE] Parler local) Contributeur"
  - heading "Ce que tu peux faire" [level=3]
  - paragraph: "Rôle : Contributeur"
  - paragraph: En tant que Contributeur, tu enrichis le dictionnaire en proposant des mots, des voix et de nouvelles langues.
  - list:
    - listitem: Proposer de nouveaux mots, traductions et exemples (relus avant publication).
    - listitem: Enregistrer ta voix ou celle d’un proche avec son accord explicite.
    - listitem: Suggérer l’ajout d’une nouvelle langue depuis la plateforme.
  - button "Stockage hors ligne du navigateur"
  - complementary:
    - heading "Raccourcis utiles" [level=3]
    - paragraph: Contributeur · 1 langue rattachée
    - link "Explorer le dictionnaire":
      - /url: /dictionnaire
    - link "Proposer un mot":
      - /url: /contribuer
    - link "Proposer une langue":
      - /url: /langues/proposer
    - link "Mentions légales et confidentialité":
      - /url: /legal
- contentinfo:
  - img "MboaLang"
  - text: Plateforme collaborative des langues du Cameroun (FR/EN) Contributions sous licence CC BY-SA 4.0
  - link "À propos":
    - /url: /a-propos
  - link "Mentions légales":
    - /url: /legal
  - button "Mode sombre"
  - button "EN"
```

# Test source

```ts
  1   | import {expect, test} from '@playwright/test';
  2   | 
  3   | test.describe('MboaLang · Parcours E2E complet', () => {
  4   |   test('connexion/compte -> proposition de langue -> soumission d’entrée -> validation admin', async ({
  5   |     page,
  6   |   }) => {
  7   |     const suffix = Date.now().toString().slice(-5);
  8   |     const proposedLangName = `[EXEMPLE] Bafia E2E ${suffix}`;
  9   |     const submittedHeadword = `[EXEMPLE] e2e-mot-${suffix}`;
  10  |     const submittedTranslation = `[EXEMPLE] e2e signification ${suffix}`;
  11  | 
  12  |     // 1. Page de connexion (S2)
  13  |     await page.goto('/connexion');
  14  |     await expect(page.getByRole('heading', {name: 'Se connecter'})).toBeVisible();
  15  |     await expect(page.getByRole('tab', {name: 'Connexion'})).toBeVisible();
  16  |     await expect(page.getByRole('tab', {name: 'Créer un compte'})).toBeVisible();
  17  |     await expect(page.getByText('Continuer avec Google')).toBeVisible();
  18  |     await expect(page.getByText('Mot de passe oublié ?')).toBeVisible();
  19  | 
  20  |     // Vérification du basculement Créer un compte + afficher/masquer mot de passe
  21  |     await page.getByRole('tab', {name: 'Créer un compte'}).click();
  22  |     await expect(page.locator('#displayName')).toBeVisible();
  23  |     const passwordInput = page.locator('#password');
  24  |     await expect(passwordInput).toHaveAttribute('type', 'password');
  25  |     await page
  26  |       .getByRole('button', {name: 'Afficher le mot de passe'})
  27  |       .click();
  28  |     await expect(passwordInput).toHaveAttribute('type', 'text');
  29  | 
  30  |     // Passage au rôle contributeur en aperçu local (dans le même navigateur SPA)
  31  |     const devSwitcher = page.getByTestId('dev-preview-role-switcher');
  32  |     await expect(devSwitcher).toBeVisible();
  33  |     await devSwitcher.getByRole('button', {name: 'contributor'}).click();
  34  | 
  35  |     // Navigation vers /mon-compte (S2) via lien UI
  36  |     await page.getByRole('link', {name: 'Mon compte'}).first().click();
  37  |     await expect(page).toHaveURL(/\/mon-compte/);
  38  |     await expect(page.getByTestId('active-session-card')).toBeVisible();
> 39  |     await expect(page.getByTestId('role-matrix-card')).toBeVisible();
      |                                                        ^ Error: expect(locator).toBeVisible() failed
  40  | 
  41  |     // 2. Proposition de langue (P0/P1) via Mes langues -> Proposer une langue
  42  |     await page
  43  |       .getByTestId('active-session-card')
  44  |       .getByRole('link', {name: 'Mes langues'})
  45  |       .click();
  46  |     await expect(page).toHaveURL(/\/mes-langues/);
  47  |     await page.getByRole('link', {name: 'Proposer une langue'}).first().click();
  48  |     await expect(page).toHaveURL(/\/langues\/proposer/);
  49  | 
  50  |     await page.locator('#lang-name').fill(proposedLangName);
  51  |     await page.locator('#lang-country').fill('Cameroun');
  52  |     await page.locator('#lang-region').fill('Centre');
  53  |     await page.getByRole('button', {name: 'Suivant'}).click();
  54  |     await page.getByRole('button', {name: 'Suivant'}).click();
  55  |     await page.getByRole('button', {name: 'Envoyer pour validation'}).click();
  56  |     await expect(
  57  |       page.getByText(new RegExp(`${proposedLangName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)).first(),
  58  |     ).toBeVisible();
  59  | 
  60  |     // 3. Soumission d'une entrée lexicale par le contributeur
  61  |     await page.locator('header a[href="/contribuer"]').first().click();
  62  |     await expect(page).toHaveURL(/\/contribuer/);
  63  |     await page.locator('#contrib-headword').fill(submittedHeadword);
  64  |     await page.locator('#contrib-tr-fr').fill(submittedTranslation);
  65  |     await page.locator('form button[type="submit"]').click();
  66  |     await expect(page.getByText(/Ajouter un autre mot/i)).toBeVisible();
  67  | 
  68  |     // 4. Passage au compte Admin et validation (langue + entrée)
  69  |     await page.getByTestId('nav-account-trigger').click();
  70  |     await page.locator('#desktop-account-menu a[href="/mon-compte"]').click();
  71  |     await expect(page).toHaveURL(/\/mon-compte/);
  72  |     await page.getByRole('button', {name: 'Se déconnecter'}).click();
  73  |     await expect(page).toHaveURL(/\/connexion/);
  74  | 
  75  |     await page
  76  |       .getByTestId('dev-preview-role-switcher')
  77  |       .getByRole('button', {name: 'admin'})
  78  |       .click();
  79  | 
  80  |     await page.locator('footer a[href="/admin"]').first().click();
  81  |     await expect(page).toHaveURL(/\/admin/);
  82  | 
  83  |     // Publication de la langue proposée (onglet À valider par défaut sur /admin)
  84  |     await expect(page.locator('#admin-tab-valider')).toHaveAttribute(
  85  |       'aria-selected',
  86  |       'true',
  87  |     );
  88  |     const pendingLangCard = page
  89  |       .locator('[data-testid^="pending-language-"]')
  90  |       .filter({hasText: proposedLangName})
  91  |       .first();
  92  |     await expect(pendingLangCard).toBeVisible();
  93  |     await pendingLangCard.getByRole('button', {name: 'Publier'}).click();
  94  |     await expect(
  95  |       page.getByText(`« ${proposedLangName} » a été publiée`),
  96  |     ).toBeVisible();
  97  | 
  98  |     // Vérification des autres onglets Admin (D2)
  99  |     await page.locator('#admin-tab-langues').click();
  100 |     await expect(page.locator('#admin-tab-langues')).toHaveAttribute(
  101 |       'aria-selected',
  102 |       'true',
  103 |     );
  104 |     await expect(
  105 |       page.getByRole('button', {name: 'Ajouter une langue'}),
  106 |     ).toBeVisible();
  107 | 
  108 |     // Tiroir Boîte d'envoi sur Saisie rapide (D3)
  109 |     await page.getByTestId('nav-manage-trigger').click();
  110 |     await page.locator('#desktop-manage-menu a[href="/saisie-rapide"]').click();
  111 |     await expect(page).toHaveURL(/\/saisie-rapide/);
  112 |     await page.getByTestId('qe-outbox-drawer-trigger').click();
  113 |     await expect(page.locator('#qe-outbox-drawer')).toBeVisible();
  114 |     await page.keyboard.press('Escape');
  115 |     await expect(page.locator('#qe-outbox-drawer')).toHaveCount(0);
  116 | 
  117 |     // Approbation de l'entrée en attente dans /moderation avec onglets (D4)
  118 |     await page.getByTestId('nav-manage-trigger').click();
  119 |     await page.locator('#desktop-manage-menu a[href="/moderation"]').click();
  120 |     await expect(page).toHaveURL(/\/moderation/);
  121 |     await expect(page.locator('#mod-tab-entrees')).toHaveAttribute(
  122 |       'aria-selected',
  123 |       'true',
  124 |     );
  125 |     await page.locator('#mod-lang').selectOption('lang-exemple-1');
  126 |     const pendingEntryCard = page
  127 |       .locator('div.rounded-xl.border')
  128 |       .filter({hasText: submittedHeadword})
  129 |       .first();
  130 |     await expect(pendingEntryCard).toBeVisible();
  131 |     await pendingEntryCard.getByRole('button', {name: 'Valider'}).click();
  132 |     await expect(
  133 |       page.locator('div.rounded-xl.border').filter({hasText: submittedHeadword}),
  134 |     ).toHaveCount(0);
  135 | 
  136 |     await page.locator('#mod-tab-historique').click();
  137 |     await expect(page.locator('#mod-tab-historique')).toHaveAttribute(
  138 |       'aria-selected',
  139 |       'true',
```