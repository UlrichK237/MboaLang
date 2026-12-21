# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: full-flow.spec.ts >> MboaLang · Parcours E2E complet >> menu mobile 360px : logo visible, tiroir 3 groupes et aucun débordement sur les routes en mode clair et sombre
- Location: e2e/full-flow.spec.ts:150:3

# Error details

```
Test timeout of 45000ms exceeded.
```

```
Error: locator.click: Test timeout of 45000ms exceeded.
Call log:
  - waiting for getByTestId('dev-preview-role-switcher').getByRole('button', { name: 'admin' })

```

# Page snapshot

```yaml
- generic [ref=e3]:
  - link "Aller au contenu principal" [ref=e4] [cursor=pointer]:
    - /url: "#main-content"
  - banner [ref=e5]:
    - generic [ref=e6]:
      - link "MboaLang" [ref=e7] [cursor=pointer]:
        - /url: /
      - button "Menu" [ref=e18] [cursor=pointer]
  - main [ref=e21]:
    - generic [ref=e22]:
      - heading "Se connecter" [level=1] [ref=e24]
      - generic [ref=e27]:
        - generic [ref=e28]:
          - tablist [ref=e30]:
            - tab "Connexion" [selected] [ref=e31] [cursor=pointer]
            - tab "Créer un compte" [ref=e32] [cursor=pointer]
          - generic [ref=e33]:
            - generic [ref=e34]:
              - generic [ref=e35]:
                - text: E-mail
                - textbox "E-mail" [ref=e36]
              - generic [ref=e37]:
                - generic [ref=e38]:
                  - generic [ref=e39]: Mot de passe
                  - button "Mot de passe oublié ?" [ref=e40] [cursor=pointer]
                - generic [ref=e41]:
                  - textbox "Mot de passe" [ref=e42]
                  - button "Afficher le mot de passe" [ref=e43] [cursor=pointer]
              - button "Se connecter" [ref=e47] [cursor=pointer]
            - button "Continuer avec Google" [ref=e49] [cursor=pointer]
        - generic [ref=e50]:
          - generic [ref=e51]:
            - heading "Sélecteur de rôle en aperçu local (développement)" [level=3] [ref=e52]
            - paragraph [ref=e53]: "Mode d’aperçu local actif : testez ici les permissions de chaque rôle avant la mise en ligne."
          - generic [ref=e54]:
            - button "visitor" [ref=e55] [cursor=pointer]
            - button "contributor" [ref=e56] [cursor=pointer]
            - button "moderator" [ref=e57] [cursor=pointer]
            - button "admin" [ref=e58] [cursor=pointer]
  - contentinfo [ref=e59]:
    - generic [ref=e60]:
      - generic [ref=e61]:
        - img "MboaLang" [ref=e63]
        - generic [aria-hidden] [ref=e70]: ·
        - generic [ref=e71]: Plateforme collaborative des langues du Cameroun (FR/EN)
        - generic [aria-hidden] [ref=e72]: ·
        - generic [ref=e73]: Contributions sous licence CC BY-SA 4.0
        - generic [aria-hidden] [ref=e74]: ·
        - link "À propos" [ref=e75] [cursor=pointer]:
          - /url: /a-propos
        - generic [aria-hidden] [ref=e76]: ·
        - link "Mentions légales" [ref=e77] [cursor=pointer]:
          - /url: /legal
      - generic [ref=e78]:
        - button "Mode sombre" [ref=e79] [cursor=pointer]
        - button "EN" [ref=e83] [cursor=pointer]
```

# Test source

```ts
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
  140 |     );
  141 | 
  142 |     // Vérification finale publique dans le dictionnaire
  143 |     await page.locator('header a[href="/dictionnaire"]').first().click();
  144 |     await expect(page).toHaveURL(/\/dictionnaire/);
  145 |     await expect(page.locator('#dict-search')).toBeVisible();
  146 |     await page.locator('#dict-search').fill(submittedHeadword);
  147 |     await expect(page.getByText(submittedHeadword).first()).toBeVisible();
  148 |   });
  149 | 
  150 |   test('menu mobile 360px : logo visible, tiroir 3 groupes et aucun débordement sur les routes en mode clair et sombre', async ({
  151 |     page,
  152 |   }) => {
  153 |     await page.setViewportSize({width: 360, height: 740});
  154 |     await page.goto('/connexion');
  155 | 
  156 |     await page
  157 |       .getByTestId('dev-preview-role-switcher')
  158 |       .getByRole('button', {name: 'admin'})
> 159 |       .click();
      |        ^ Error: locator.click: Test timeout of 45000ms exceeded.
  160 | 
  161 |     await page.locator('header a[href="/"]').click();
  162 |     await expect(page).toHaveURL(/\/$/);
  163 | 
  164 |     const headerLogo = page.locator('header a[href="/"]');
  165 |     await expect(headerLogo).toBeVisible();
  166 |     const logoBox = await headerLogo.boundingBox();
  167 |     expect(logoBox).not.toBeNull();
  168 |     expect(logoBox!.x).toBeGreaterThanOrEqual(0);
  169 |     expect(logoBox!.x + logoBox!.width).toBeLessThanOrEqual(360);
  170 | 
  171 |     const menuTrigger = page.getByTestId('mobile-menu-trigger');
  172 |     await expect(menuTrigger).toBeVisible();
  173 |     await expect(menuTrigger).toHaveAttribute('aria-expanded', 'false');
  174 | 
  175 |     await menuTrigger.click();
  176 |     await expect(menuTrigger).toHaveAttribute('aria-expanded', 'true');
  177 | 
  178 |     const drawer = page.locator('#mobile-nav-drawer');
  179 |     await expect(drawer).toBeVisible();
  180 |     await expect(drawer.getByRole('heading', {name: 'Navigation'})).toBeVisible();
  181 |     await expect(drawer.getByRole('heading', {name: 'Gérer'})).toBeVisible();
  182 |     await expect(drawer.getByRole('heading', {name: 'Mon compte'})).toBeVisible();
  183 | 
  184 |     const drawerLinesOverflow = await page.evaluate(() => {
  185 |       const items = Array.from(
  186 |         document.querySelectorAll('#mobile-nav-drawer a, #mobile-nav-drawer button'),
  187 |       );
  188 |       return items.some((el) => el.scrollWidth > el.clientWidth + 1);
  189 |     });
  190 |     expect(drawerLinesOverflow).toBe(false);
  191 | 
  192 |     // Fermer le tiroir et parcourir les routes clés en mode clair puis sombre
  193 |     await page.keyboard.press('Escape');
  194 | 
  195 |     const checkNoOverflow = async (label: string) => {
  196 |       const overflow = await page.evaluate(
  197 |         () => document.documentElement.scrollWidth > window.innerWidth,
  198 |       );
  199 |       expect(overflow, `Débordement horizontal détecté sur ${label}`).toBe(false);
  200 |     };
  201 | 
  202 |     const routesInDrawer = [
  203 |       '/',
  204 |       '/dictionnaire',
  205 |       '/contribuer',
  206 |       '/a-propos',
  207 |       '/saisie-rapide',
  208 |       '/import',
  209 |       '/moderation',
  210 |       '/admin',
  211 |       '/mon-compte',
  212 |       '/mes-langues',
  213 |       '/langues/proposer',
  214 |     ];
  215 | 
  216 |     // Parcours en mode clair
  217 |     for (const route of routesInDrawer) {
  218 |       if (route === '/') {
  219 |         await page.locator('header a[href="/"]').click();
  220 |       } else {
  221 |         await menuTrigger.click();
  222 |         await page.locator(`#mobile-nav-drawer a[href="${route}"]`).click();
  223 |       }
  224 |       await expect(page).toHaveURL(new RegExp(`${route === '/' ? '\\/$' : route}$`));
  225 |       await checkNoOverflow(`clair:${route}`);
  226 |     }
  227 |     await page.locator('footer a[href="/legal"]').click();
  228 |     await expect(page).toHaveURL(/\/legal$/);
  229 |     await checkNoOverflow('clair:/legal');
  230 | 
  231 |     // Bascule en mode sombre et vérification sur les écrans principaux
  232 |     await menuTrigger.click();
  233 |     await drawer.getByRole('button', {name: /Mode sombre/i}).click();
  234 |     await expect(page.locator('html')).toHaveClass(/dark/);
  235 |     await page.keyboard.press('Escape');
  236 | 
  237 |     for (const route of routesInDrawer) {
  238 |       if (route === '/') {
  239 |         await page.locator('header a[href="/"]').click();
  240 |       } else {
  241 |         await menuTrigger.click();
  242 |         await page.locator(`#mobile-nav-drawer a[href="${route}"]`).click();
  243 |       }
  244 |       await expect(page).toHaveURL(new RegExp(`${route === '/' ? '\\/$' : route}$`));
  245 |       await checkNoOverflow(`sombre:${route}`);
  246 |     }
  247 |     await page.locator('footer a[href="/legal"]').click();
  248 |     await expect(page).toHaveURL(/\/legal$/);
  249 |     await checkNoOverflow('sombre:/legal');
  250 |   });
  251 | });
  252 | 
```