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
    await page.getByTestId('nav-account-trigger').click();
    await page.locator('#desktop-account-menu a[href="/mon-compte"]').click();
    await expect(page).toHaveURL(/\/mon-compte/);
    await page.getByRole('button', {name: 'Se déconnecter'}).click();
    await expect(page).toHaveURL(/\/connexion/);

    await page
      .getByTestId('dev-preview-role-switcher')
      .getByRole('button', {name: 'admin'})
      .click();

    await page.locator('footer a[href="/admin"]').first().click();
    await expect(page).toHaveURL(/\/admin/);

    // Publication de la langue proposée (onglet À valider par défaut sur /admin)
    await expect(page.locator('#admin-tab-valider')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const pendingLangCard = page
      .locator('[data-testid^="pending-language-"]')
      .filter({hasText: proposedLangName})
      .first();
    await expect(pendingLangCard).toBeVisible();
    await pendingLangCard.getByRole('button', {name: 'Publier'}).click();
    await expect(
      page.getByText(`« ${proposedLangName} » a été publiée`),
    ).toBeVisible();

    // Vérification des autres onglets Admin (D2)
    await page.locator('#admin-tab-langues').click();
    await expect(page.locator('#admin-tab-langues')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(
      page.getByRole('button', {name: 'Ajouter une langue'}),
    ).toBeVisible();

    // Tiroir Boîte d'envoi sur Saisie rapide (D3)
    await page.getByTestId('nav-manage-trigger').click();
    await page.locator('#desktop-manage-menu a[href="/saisie-rapide"]').click();
    await expect(page).toHaveURL(/\/saisie-rapide/);
    await page.getByTestId('qe-outbox-drawer-trigger').click();
    await expect(page.locator('#qe-outbox-drawer')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#qe-outbox-drawer')).toHaveCount(0);

    // Approbation de l'entrée en attente dans /moderation avec onglets (D4)
    await page.getByTestId('nav-manage-trigger').click();
    await page.locator('#desktop-manage-menu a[href="/moderation"]').click();
    await expect(page).toHaveURL(/\/moderation/);
    await expect(page.locator('#mod-tab-entrees')).toHaveAttribute(
      'aria-selected',
      'true',
    );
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

    await page.locator('#mod-tab-historique').click();
    await expect(page.locator('#mod-tab-historique')).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // Vérification finale publique dans le dictionnaire
    await page.locator('header a[href="/dictionnaire"]').first().click();
    await expect(page).toHaveURL(/\/dictionnaire/);
    await expect(page.locator('#dict-search')).toBeVisible();
    await page.locator('#dict-search').fill(submittedHeadword);
    await expect(page.getByText(submittedHeadword).first()).toBeVisible();
  });

  test('menu mobile 360px : logo visible, tiroir 3 groupes et aucun débordement sur les routes en mode clair et sombre', async ({
    page,
  }) => {
    await page.setViewportSize({width: 360, height: 740});
    await page.goto('/connexion');

    await page
      .getByTestId('dev-preview-role-switcher')
      .getByRole('button', {name: 'admin'})
      .click();

    await page.locator('header a[href="/"]').click();
    await expect(page).toHaveURL(/\/$/);

    const headerLogo = page.locator('header a[href="/"]');
    await expect(headerLogo).toBeVisible();
    const logoBox = await headerLogo.boundingBox();
    expect(logoBox).not.toBeNull();
    expect(logoBox!.x).toBeGreaterThanOrEqual(0);
    expect(logoBox!.x + logoBox!.width).toBeLessThanOrEqual(360);

    const menuTrigger = page.getByTestId('mobile-menu-trigger');
    await expect(menuTrigger).toBeVisible();
    await expect(menuTrigger).toHaveAttribute('aria-expanded', 'false');

    await menuTrigger.click();
    await expect(menuTrigger).toHaveAttribute('aria-expanded', 'true');

    const drawer = page.locator('#mobile-nav-drawer');
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('heading', {name: 'Navigation'})).toBeVisible();
    await expect(drawer.getByRole('heading', {name: 'Gérer'})).toBeVisible();
    await expect(drawer.getByRole('heading', {name: 'Mon compte'})).toBeVisible();

    const drawerLinesOverflow = await page.evaluate(() => {
      const items = Array.from(
        document.querySelectorAll('#mobile-nav-drawer a, #mobile-nav-drawer button'),
      );
      return items.some((el) => el.scrollWidth > el.clientWidth + 1);
    });
    expect(drawerLinesOverflow).toBe(false);

    // Fermer le tiroir et parcourir les routes clés en mode clair puis sombre
    await page.keyboard.press('Escape');

    const checkNoOverflow = async (label: string) => {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow, `Débordement horizontal détecté sur ${label}`).toBe(false);
    };

    const routesInDrawer = [
      '/',
      '/dictionnaire',
      '/contribuer',
      '/a-propos',
      '/saisie-rapide',
      '/import',
      '/moderation',
      '/admin',
      '/mon-compte',
      '/mes-langues',
      '/langues/proposer',
    ];

    // Parcours en mode clair
    for (const route of routesInDrawer) {
      if (route === '/') {
        await page.locator('header a[href="/"]').click();
      } else {
        await menuTrigger.click();
        await page.locator(`#mobile-nav-drawer a[href="${route}"]`).click();
      }
      await expect(page).toHaveURL(new RegExp(`${route === '/' ? '\\/$' : route}$`));
      await checkNoOverflow(`clair:${route}`);
    }
    await page.locator('footer a[href="/legal"]').click();
    await expect(page).toHaveURL(/\/legal$/);
    await checkNoOverflow('clair:/legal');

    // Bascule en mode sombre et vérification sur les écrans principaux
    await menuTrigger.click();
    await drawer.getByRole('button', {name: /Mode sombre/i}).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.keyboard.press('Escape');

    for (const route of routesInDrawer) {
      if (route === '/') {
        await page.locator('header a[href="/"]').click();
      } else {
        await menuTrigger.click();
        await page.locator(`#mobile-nav-drawer a[href="${route}"]`).click();
      }
      await expect(page).toHaveURL(new RegExp(`${route === '/' ? '\\/$' : route}$`));
      await checkNoOverflow(`sombre:${route}`);
    }
    await page.locator('footer a[href="/legal"]').click();
    await expect(page).toHaveURL(/\/legal$/);
    await checkNoOverflow('sombre:/legal');
  });
});
