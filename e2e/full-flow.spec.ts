import {expect, test} from '@playwright/test';

test.describe('MboaLang · Parcours E2E complet', () => {
  test('connexion/compte -> proposition de langue -> soumission d’entrée -> validation admin', async ({
    page,
  }) => {
    const suffix = Date.now().toString().slice(-5);
    const proposedLangName = `[EXEMPLE] Bafia E2E ${suffix}`;
    const submittedHeadword = `[EXEMPLE] e2e-mot-${suffix}`;
    const submittedTranslation = `[EXEMPLE] e2e signification ${suffix}`;

    // 1. Page de connexion (S2)
    await page.goto('/connexion');
    await expect(page.getByRole('heading', {name: 'Se connecter'})).toBeVisible();
    await expect(page.getByRole('tab', {name: 'Connexion'})).toBeVisible();
    await expect(page.getByRole('tab', {name: 'Créer un compte'})).toBeVisible();
    await expect(page.getByText('Continuer avec Google')).toBeVisible();
    await expect(page.getByText('Mot de passe oublié ?')).toBeVisible();

    // Vérification du basculement Créer un compte + afficher/masquer mot de passe
    await page.getByRole('tab', {name: 'Créer un compte'}).click();
    await expect(page.locator('#displayName')).toBeVisible();
    const passwordInput = page.locator('#password');
    await expect(passwordInput).toHaveAttribute('type', 'password');
    await page
      .getByRole('button', {name: 'Afficher le mot de passe'})
      .click();
    await expect(passwordInput).toHaveAttribute('type', 'text');

    // Passage au rôle contributeur en aperçu local (dans le même navigateur SPA)
    const devSwitcher = page.getByTestId('dev-preview-role-switcher');
    await expect(devSwitcher).toBeVisible();
    await devSwitcher.getByRole('button', {name: 'contributor'}).click();

    // Navigation vers /mon-compte (S2) via lien UI
    await page.getByRole('link', {name: 'Mon compte'}).first().click();
    await expect(page).toHaveURL(/\/mon-compte/);
    await expect(page.getByTestId('active-session-card')).toBeVisible();
    await expect(page.getByTestId('role-matrix-card')).toBeVisible();

    // 2. Proposition de langue (P0/P1) via Mes langues -> Proposer une langue
    await page
      .getByTestId('active-session-card')
      .getByRole('link', {name: 'Mes langues'})
      .click();
    await expect(page).toHaveURL(/\/mes-langues/);
    await page.getByRole('link', {name: 'Proposer une langue'}).first().click();
    await expect(page).toHaveURL(/\/langues\/proposer/);

    await page.locator('#lang-name').fill(proposedLangName);
    await page.locator('#lang-country').fill('Cameroun');
    await page.locator('#lang-region').fill('Centre');
    await page.getByRole('button', {name: 'Suivant'}).click();
    await page.getByRole('button', {name: 'Suivant'}).click();
    await page.getByRole('button', {name: 'Envoyer pour validation'}).click();
    await expect(
      page.getByText(new RegExp(`${proposedLangName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)).first(),
    ).toBeVisible();

    // 3. Soumission d'une entrée lexicale par le contributeur
    await page.locator('header a[href="/contribuer"]').first().click();
    await expect(page).toHaveURL(/\/contribuer/);
    await page.locator('#contrib-headword').fill(submittedHeadword);
    await page.locator('#contrib-tr-fr').fill(submittedTranslation);
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText(/Ajouter un autre mot/i)).toBeVisible();

    // 4. Passage au compte Admin et validation (langue + entrée)
    await page.locator('header a[href="/mon-compte"]').first().click();
    await expect(page).toHaveURL(/\/mon-compte/);
    await page.getByRole('button', {name: 'Se déconnecter'}).click();
    await expect(page).toHaveURL(/\/connexion/);

    await page
      .getByTestId('dev-preview-role-switcher')
      .getByRole('button', {name: 'admin'})
      .click();

    await page.locator('footer a[href="/admin"]').first().click();
    await expect(page).toHaveURL(/\/admin/);

    // Publication de la langue proposée
    const pendingLangCard = page
      .locator('[data-testid^="pending-language-"]')
      .filter({hasText: proposedLangName})
      .first();
    await expect(pendingLangCard).toBeVisible();
    await pendingLangCard.getByRole('button', {name: 'Publier'}).click();
    await expect(
      page.getByText(`« ${proposedLangName} » a été publiée`),
    ).toBeVisible();

    // Approbation de l'entrée en attente dans /moderation
    await page.getByRole('link', {name: 'Ouvrir la modération'}).click();
    await expect(page).toHaveURL(/\/moderation/);
    await page.locator('#mod-lang').selectOption('lang-exemple-1');
    const pendingEntryCard = page
      .locator('div.rounded-xl.border')
      .filter({hasText: submittedHeadword})
      .first();
    await expect(pendingEntryCard).toBeVisible();
    await pendingEntryCard.getByRole('button', {name: 'Valider'}).click();
    await expect(
      page.locator('div.rounded-xl.border').filter({hasText: submittedHeadword}),
    ).toHaveCount(0);

    // Vérification finale publique dans le dictionnaire
    await page.locator('header a[href="/dictionnaire"]').first().click();
    await expect(page).toHaveURL(/\/dictionnaire/);
    await expect(page.locator('#dict-search')).toBeVisible();
    await page.locator('#dict-search').fill(submittedHeadword);
    await expect(page.getByText(submittedHeadword).first()).toBeVisible();
  });
});
