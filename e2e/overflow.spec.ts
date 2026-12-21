import {expect, type Page, test} from '@playwright/test';

const VIEWPORTS = [360, 768, 1440, 1920] as const;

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

async function navigateWithinSpa(page: Page, path: string) {
  await page.evaluate((targetPath) => {
    window.history.pushState({}, '', targetPath);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);

  const pathname = path.split('?')[0] ?? path;
  await expect(page).toHaveURL(
    new RegExp(`${pathname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
  );
  await expect(page.locator('main .animate-pulse')).toHaveCount(0);
}

async function assertNoHorizontalOverflowAndContainedButtons(
  page: Page,
  contextLabel: string,
) {
  const report = await page.evaluate(() => {
    const docOverflow =
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth;
    const viewportWidth = document.documentElement.clientWidth;

    const buttonViolations: Array<{
      text: string;
      btnLeft: number;
      btnRight: number;
      parentLeft: number;
      parentRight: number;
      viewportWidth: number;
    }> = [];

    const controls = Array.from(
      document.querySelectorAll('main button, main a'),
    );
    for (const el of controls) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;

      const parent = el.parentElement;
      const parentStyle = parent ? window.getComputedStyle(parent) : null;
      const parentIsHorizontalScroller =
        parentStyle?.overflowX === 'auto' ||
        parentStyle?.overflowX === 'scroll';

      if (parentIsHorizontalScroller && parent) {
        const scrollerRect = parent.getBoundingClientRect();
        const scrollerParentRect =
          parent.parentElement?.getBoundingClientRect();
        if (
          scrollerRect.right > viewportWidth + 1 ||
          scrollerRect.left < -1 ||
          (scrollerParentRect &&
            (scrollerRect.right > scrollerParentRect.right + 1 ||
              scrollerRect.left < scrollerParentRect.left - 1))
        ) {
          buttonViolations.push({
            text: `scroller:${(el.textContent ?? '').trim().slice(0, 40)}`,
            btnLeft: Math.round(scrollerRect.left * 10) / 10,
            btnRight: Math.round(scrollerRect.right * 10) / 10,
            parentLeft: scrollerParentRect
              ? Math.round(scrollerParentRect.left * 10) / 10
              : 0,
            parentRight: scrollerParentRect
              ? Math.round(scrollerParentRect.right * 10) / 10
              : 0,
            viewportWidth,
          });
        }
        continue;
      }

      const parentRect = parent?.getBoundingClientRect();
      if (
        rect.right > viewportWidth + 1 ||
        rect.left < -1 ||
        (parentRect &&
          (rect.right > parentRect.right + 1 ||
            rect.left < parentRect.left - 1))
      ) {
        buttonViolations.push({
          text: (el.textContent ?? '').trim().slice(0, 60),
          btnLeft: Math.round(rect.left * 10) / 10,
          btnRight: Math.round(rect.right * 10) / 10,
          parentLeft: parentRect ? Math.round(parentRect.left * 10) / 10 : 0,
          parentRight: parentRect ? Math.round(parentRect.right * 10) / 10 : 0,
          viewportWidth,
        });
      }
    }

    return {
      docOverflow,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      buttonViolations,
    };
  });

  expect(
    report.docOverflow,
    `Défilement horizontal sur ${contextLabel} (scrollWidth=${report.scrollWidth}, clientWidth=${report.clientWidth})`,
  ).toBe(false);
  expect(
    report.buttonViolations,
    `Bouton/lien qui dépasse de son conteneur sur ${contextLabel}: ${JSON.stringify(report.buttonViolations)}`,
  ).toEqual([]);
}

test.describe('Non-débordement des boutons et grilles (360, 768, 1440, 1920 px)', () => {
  for (const width of VIEWPORTS) {
    test(`carte language-created-next-steps sans débordement ni bouton imbriqué à ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({width, height: 900});
      await signInAsPreviewAdmin(page, width);
      await navigateWithinSpa(page, '/admin?onglet=langues');

      await page.getByRole('button', {name: 'Ajouter une langue'}).click();
      await expect(page.getByTestId('language-wizard')).toBeVisible();

      const uniqueSuffix = `${width}-${Date.now().toString().slice(-4)}`;
      await page.locator('#lang-name').fill(`Bassa Test ${uniqueSuffix}`);
      await page.locator('#lang-country').fill('Cameroun');
      await page.locator('#lang-region').selectOption('Littoral');

      await page.getByRole('button', {name: 'Suivant'}).click();
      await page.getByRole('button', {name: 'Suivant'}).click();
      await page.getByRole('button', {name: 'Publier'}).click();

      const nextStepsCard = page.getByTestId('language-created-next-steps');
      await expect(nextStepsCard).toBeVisible();

      await assertNoHorizontalOverflowAndContainedButtons(
        page,
        `language-created-next-steps (${width}px)`,
      );

      const cardAudit = await page.evaluate(() => {
        const card = document.querySelector(
          '[data-testid="language-created-next-steps"]',
        );
        if (!card) return null;
        const cardRect = card.getBoundingClientRect();
        const nestedInteractive = card.querySelectorAll(
          'a button, button a',
        ).length;
        const actions = Array.from(card.querySelectorAll('button, a')).map(
          (el) => {
            const rect = el.getBoundingClientRect();
            return {
              tag: el.tagName,
              text: (el.textContent ?? '').trim().slice(0, 60),
              insideLeft: rect.left >= cardRect.left - 0.5,
              insideRight: rect.right <= cardRect.right + 0.5,
              insideTop: rect.top >= cardRect.top - 0.5,
              insideBottom: rect.bottom <= cardRect.bottom + 0.5,
              rect: {
                left: Math.round(rect.left),
                right: Math.round(rect.right),
              },
              cardRect: {
                left: Math.round(cardRect.left),
                right: Math.round(cardRect.right),
              },
            };
          },
        );
        return {nestedInteractive, actions};
      });

      expect(cardAudit).not.toBeNull();
      expect(cardAudit!.nestedInteractive).toBe(0);
      expect(cardAudit!.actions.length).toBeGreaterThanOrEqual(3);
      for (const action of cardAudit!.actions) {
        expect(
          action.insideLeft &&
            action.insideRight &&
            action.insideTop &&
            action.insideBottom,
          `Action hors limites de language-created-next-steps à ${width}px: ${JSON.stringify(action)}`,
        ).toBe(true);
      }
    });

    test(`QuickEntryPage (grilles sm:grid-cols-3) et routes clés sans débordement à ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({width, height: 900});
      await signInAsPreviewAdmin(page, width);

      // QuickEntryPage avec "Plus de champs", "Ajouter une forme" et "Ajouter un sens"
      await navigateWithinSpa(page, '/saisie-rapide');
      await page.locator('#qe-more-fields-toggle').click();
      await page.getByRole('button', {name: 'Ajouter une forme'}).click();
      await page.getByRole('button', {name: 'Ajouter un sens'}).click();

      await assertNoHorizontalOverflowAndContainedButtons(
        page,
        `QuickEntryPage (${width}px)`,
      );

      const gridCheck = await page.evaluate(() => {
        const panel = document.querySelector('#qe-more-fields-panel');
        if (!panel) return {ok: false, reason: 'panel missing'};
        const panelRect = panel.getBoundingClientRect();
        const grids = Array.from(
          panel.querySelectorAll('.sm\\:grid-cols-3'),
        );
        const overflowingChildren = grids.flatMap((grid) =>
          Array.from(grid.children)
            .map((child) => {
              const r = child.getBoundingClientRect();
              return {
                text: (child.textContent ?? '').trim().slice(0, 40),
                left: Math.round(r.left),
                right: Math.round(r.right),
                panelRight: Math.round(panelRect.right),
              };
            })
            .filter((item) => item.right > panelRect.right + 1),
        );
        return {
          ok: grids.length >= 2 && overflowingChildren.length === 0,
          gridCount: grids.length,
          overflowingChildren,
        };
      });
      expect(gridCheck.ok, JSON.stringify(gridCheck)).toBe(true);

      // Parcours des autres écrans contenant des boutons avec libellés longs
      const routes = [
        '/',
        '/dictionnaire',
        '/contribuer',
        '/dis-le',
        '/moderation',
        '/mes-langues',
        '/langues/proposer',
        '/import',
        '/mon-compte',
      ];

      for (const route of routes) {
        await navigateWithinSpa(page, route);
        await assertNoHorizontalOverflowAndContainedButtons(
          page,
          `${route} (${width}px)`,
        );
      }
    });
  }
});
