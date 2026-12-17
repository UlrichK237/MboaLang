import {expect, type Page, test} from '@playwright/test';

const VIEWPORTS = [360, 768, 1440, 1920, 2560] as const;

async function navigateWithinSpa(
  page: Page,
  path: string,
  expectedHeading: RegExp,
  extraTestId?: string,
) {
  await page.evaluate((targetPath) => {
    window.history.pushState({}, '', targetPath);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);

  const pathname = path.split('?')[0] ?? path;
  await expect(page).toHaveURL(
    new RegExp(`${pathname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
  );
  await expect(
    page.getByRole('heading', {level: 1, name: expectedHeading}),
  ).toBeVisible();
  if (extraTestId) {
    await expect(page.getByTestId(extraTestId)).toBeVisible();
  }
  await expect(page.locator('main .animate-pulse')).toHaveCount(0);
}

async function signInAsPreviewAdmin(page: Page, viewportWidth: number) {
  await page.goto('/connexion');
  const switcher =
    viewportWidth < 1024
      ? page.getByTestId('dev-preview-role-switcher-mobile')
      : page.getByTestId('dev-preview-role-switcher');
  await expect(switcher).toBeVisible();
  await switcher.getByRole('button', {name: 'admin', exact: true}).click();
  await expect(page.getByText(/Connecté en tant que/i)).toBeVisible();
}

async function getShellGeometry(page: Page) {
  return page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth > window.innerWidth;
    const logo = document.querySelector('header.sticky a[href="/"]');
    const headerDiv = document.querySelector('header.sticky > div');
    const allFooters = document.querySelectorAll('footer');
    const shellFooterDiv =
      allFooters.length > 0
        ? allFooters[allFooters.length - 1]!.querySelector('div')
        : null;
    const logoBox = logo?.getBoundingClientRect() ?? null;
    const headerBox = headerDiv?.getBoundingClientRect() ?? null;
    const footerBox = shellFooterDiv?.getBoundingClientRect() ?? null;
    return {
      overflow,
      logoX: logoBox ? Math.round(logoBox.x) : null,
      headerX: headerBox ? Math.round(headerBox.x) : null,
      headerWidth: headerBox ? Math.round(headerBox.width) : null,
      footerX: footerBox ? Math.round(footerBox.x) : null,
      footerWidth: footerBox ? Math.round(footerBox.width) : null,
    };
  });
}

test.describe('Jalon L4 · Cohérence de mise en page multi-écrans (360 à 2560 px)', () => {
  for (const width of VIEWPORTS) {
    test(`aligne le logo et supprime tout débordement horizontal à ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({width, height: 900});
      await signInAsPreviewAdmin(page, width);

      const routes: Array<[string, RegExp, string?]> = [
        ['/', /Les langues du Cameroun/i],
        ['/dictionnaire', /Explorer le lexique/i],
        ['/contribuer', /Apporter un mot ou une voix/i],
        ['/a-propos', /Documenter et transmettre/i],
        ['/legal', /Mentions légales/i],
        ['/entry/entry-exemple-1', /.+/, 'entry-language-pill'],
        ['/saisie-rapide', /Saisie rapide/i],
        ['/mon-compte', /Mon compte/i],
        ['/mes-langues', /Mes langues/i],
        ['/langues/proposer', /Proposer une langue/i],
        ['/import', /Import en masse/i],
        ['/moderation', /File de validation/i],
        ['/admin?onglet=langues', /Administration/i],
        ['/connexion', /Se connecter/i],
        ['/connexion/nouveau-mot-de-passe', /Nouveau mot de passe/i],
      ];

      let expectedLogoX: number | null = null;
      let expectedHeaderWidth: number | null = null;

      for (const [route, heading, extraTestId] of routes) {
        await navigateWithinSpa(page, route, heading, extraTestId);

        const geom = await getShellGeometry(page);
        expect(
          geom.overflow,
          `Débordement horizontal détecté sur ${route} (${width}px)`,
        ).toBe(false);
        expect(geom.logoX).not.toBeNull();
        expect(geom.headerX).toBe(geom.footerX);
        expect(geom.headerWidth).toBe(geom.footerWidth);

        if (expectedLogoX === null) {
          expectedLogoX = geom.logoX;
          expectedHeaderWidth = geom.headerWidth;
        } else {
          expect(
            Math.abs((geom.logoX ?? 0) - expectedLogoX),
            `Position X du logo instable sur ${route} (${width}px)`,
          ).toBeLessThanOrEqual(1);
          expect(
            Math.abs((geom.headerWidth ?? 0) - (expectedHeaderWidth ?? 0)),
            `Largeur du conteneur instable sur ${route} (${width}px)`,
          ).toBeLessThanOrEqual(1);
        }
      }
    });
  }

  for (const width of [1440, 1920, 2560] as const) {
    test(`place les gabarits à gauche avec asides/panneaux actifs à ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({width, height: 900});
      await signInAsPreviewAdmin(page, width);

      // 1. FormLayout : colonne bornée alignée à gauche + aside à droite
      const formRoutes: Array<{
        route: string;
        heading: RegExp;
        maxAllowedWidth: number;
      }> = [
        {
          route: '/contribuer',
          heading: /Apporter un mot ou une voix/i,
          maxAllowedWidth: 580,
        },
        {
          route: '/saisie-rapide',
          heading: /Saisie rapide/i,
          maxAllowedWidth: 680,
        },
        {
          route: '/langues/proposer',
          heading: /Proposer une langue/i,
          maxAllowedWidth: 580,
        },
        {route: '/mon-compte', heading: /Mon compte/i, maxAllowedWidth: 580},
        {route: '/import', heading: /Import en masse/i, maxAllowedWidth: 680},
        {route: '/connexion', heading: /Se connecter/i, maxAllowedWidth: 580},
        {
          route: '/connexion/nouveau-mot-de-passe',
          heading: /Nouveau mot de passe/i,
          maxAllowedWidth: 580,
        },
      ];

      for (const item of formRoutes) {
        await navigateWithinSpa(page, item.route, item.heading);
        const main = page.getByTestId('form-layout-main');
        const aside = page.getByTestId('form-layout-aside');
        await expect(main).toBeVisible();
        await expect(aside).toBeVisible();

        const metrics = await page.evaluate(() => {
          const logo = document
            .querySelector('header.sticky a[href="/"]')
            ?.getBoundingClientRect();
          const m = document
            .querySelector('[data-testid="form-layout-main"]')
            ?.getBoundingClientRect();
          const a = document
            .querySelector('[data-testid="form-layout-aside"]')
            ?.getBoundingClientRect();
          return {
            logoX: logo ? Math.round(logo.x) : 0,
            mainLeft: m ? Math.round(m.left) : 0,
            mainRight: m ? Math.round(m.right) : 0,
            mainWidth: m ? Math.round(m.width) : 0,
            asideLeft: a ? Math.round(a.left) : 0,
          };
        });

        expect(
          Math.abs(metrics.mainLeft - metrics.logoX),
          `FormLayout non aligné à gauche sur ${item.route} (${width}px)`,
        ).toBeLessThanOrEqual(2);
        expect(metrics.mainWidth).toBeLessThanOrEqual(item.maxAllowedWidth);
        expect(metrics.asideLeft).toBeGreaterThan(metrics.mainRight);
      }

      // 2. ReadingLayout : texte borné à gauche + sommaire/aside à droite
      for (const [route, heading, extraTestId] of [
        ['/legal', /Mentions légales/i],
        ['/a-propos', /Documenter et transmettre/i],
        ['/entry/entry-exemple-1', /.+/, 'entry-language-pill'],
      ] as Array<[string, RegExp, string?]>) {
        await navigateWithinSpa(page, route, heading, extraTestId);
        const main = page.getByTestId('reading-layout-main');
        const aside = page.getByTestId('reading-layout-aside');
        await expect(main).toBeVisible();
        await expect(aside).toBeVisible();

        const metrics = await page.evaluate(() => {
          const logo = document
            .querySelector('header.sticky a[href="/"]')
            ?.getBoundingClientRect();
          const m = document
            .querySelector('[data-testid="reading-layout-main"]')
            ?.getBoundingClientRect();
          const a = document
            .querySelector('[data-testid="reading-layout-aside"]')
            ?.getBoundingClientRect();
          return {
            logoX: logo ? Math.round(logo.x) : 0,
            mainLeft: m ? Math.round(m.left) : 0,
            mainRight: m ? Math.round(m.right) : 0,
            mainWidth: m ? Math.round(m.width) : 0,
            asideLeft: a ? Math.round(a.left) : 0,
          };
        });

        expect(Math.abs(metrics.mainLeft - metrics.logoX)).toBeLessThanOrEqual(2);
        expect(metrics.mainWidth).toBeLessThanOrEqual(772);
        expect(metrics.asideLeft).toBeGreaterThan(metrics.mainRight);
      }

      // 3. SplitLayout : liste + détail côte à côte sur Admin (Langues) et Modération
      for (const [route, heading] of [
        ['/admin?onglet=langues', /Administration/i],
        ['/moderation', /File de validation/i],
      ] as Array<[string, RegExp]>) {
        await navigateWithinSpa(page, route, heading);
        const list = page.getByTestId('split-layout-list');
        const detail = page.getByTestId('split-layout-detail');
        await expect(list).toBeVisible();
        await expect(detail).toBeVisible();

        const splitMetrics = await page.evaluate(() => {
          const l = document
            .querySelector('[data-testid="split-layout-list"]')
            ?.getBoundingClientRect();
          const d = document
            .querySelector('[data-testid="split-layout-detail"]')
            ?.getBoundingClientRect();
          return {
            listRight: l ? Math.round(l.right) : 0,
            detailLeft: d ? Math.round(d.left) : 0,
          };
        });

        expect(splitMetrics.detailLeft).toBeGreaterThan(splitMetrics.listRight);
      }

      // Interaction SplitLayout sur /admin?onglet=langues : la liste reste visible à gauche
      await navigateWithinSpa(page, '/admin?onglet=langues', /Administration/i);
      await page.getByTestId('admin-language-row-lang-exemple-1').click();
      await expect(page.getByTestId('split-layout-list')).toBeVisible();
      await expect(
        page.getByTestId('admin-language-detail-lang-exemple-1'),
      ).toBeVisible();

      // 4. GridLayout : au moins 3 colonnes dès 1440px (xl+)
      await navigateWithinSpa(page, '/dictionnaire', /Explorer le lexique/i);
      await expect(page.getByTestId('grid-layout')).toBeVisible();
      const colCount = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="grid-layout"]');
        if (!el) return 0;
        return getComputedStyle(el)
          .gridTemplateColumns.split(' ')
          .filter(Boolean).length;
      });
      expect(colCount).toBeGreaterThanOrEqual(3);
    });
  }

  test('bascule proprement entre liste et fiche détaillée sur mobile 360px dans Admin > Langues', async ({
    page,
  }) => {
    await page.setViewportSize({width: 360, height: 740});
    await signInAsPreviewAdmin(page, 360);

    await navigateWithinSpa(page, '/admin?onglet=langues', /Administration/i);
    await expect(page.getByTestId('split-layout-list')).toBeVisible();
    await expect(page.getByTestId('split-layout-detail')).toBeHidden();

    await page.getByTestId('admin-language-row-lang-exemple-1').click();
    await expect(page.getByTestId('split-layout-list')).toBeHidden();
    await expect(
      page.getByTestId('admin-language-detail-lang-exemple-1'),
    ).toBeVisible();

    await page.getByRole('button', {name: /Toutes les langues/i}).click();
    await expect(page.getByTestId('split-layout-list')).toBeVisible();
    await expect(page.getByTestId('split-layout-detail')).toBeHidden();
  });
});
