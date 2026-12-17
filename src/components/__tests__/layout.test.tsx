import {readdirSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {
  HEADER_CONTAINER_CLASS,
  LayoutShell,
  SHELL_CONTAINER_CLASS,
  SHELL_MAX_WIDTH,
  SHELL_PADDING_CLASS,
} from '@/src/components/LayoutShell';
import {
  FormLayout,
  GridLayout,
  ReadingLayout,
  SplitLayout,
} from '@/src/components/layout';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import type {GlobalRole} from '@/src/lib/lexicon/types';
import {AboutPage} from '@/src/pages/AboutPage';
import {AdminPage} from '@/src/pages/AdminPage';
import {AuthPage} from '@/src/pages/AuthPage';
import {BulkImportPage} from '@/src/pages/BulkImportPage';
import {ContributePage} from '@/src/pages/ContributePage';
import {DictionaryPage} from '@/src/pages/DictionaryPage';
import {EntryDetailPage} from '@/src/pages/EntryDetailPage';
import {HomePage} from '@/src/pages/HomePage';
import {LegalPage} from '@/src/pages/LegalPage';
import {ModerationPage} from '@/src/pages/ModerationPage';
import {MyAccountPage} from '@/src/pages/MyAccountPage';
import {MyLanguagesPage} from '@/src/pages/MyLanguagesPage';
import {NotFoundPage} from '@/src/pages/NotFoundPage';
import {ProposeLanguagePage} from '@/src/pages/ProposeLanguagePage';
import {QuickEntryPage} from '@/src/pages/QuickEntryPage';
import {ResetPasswordPage} from '@/src/pages/ResetPasswordPage';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

function RoleHarness({
  role,
  children,
}: {
  role: GlobalRole;
  children: React.ReactNode;
}) {
  const {globalRole, setPreviewRole} = useAuth();
  React.useEffect(() => {
    if (globalRole !== role) {
      setPreviewRole(role);
    }
  }, [globalRole, role, setPreviewRole]);
  return <>{children}</>;
}

async function flushEffects() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 35));
  });
}

describe('Jalon L1 · Conteneur unique 1920px et gabarits alignés à gauche', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    window.localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('utilise le même conteneur SHELL_MAX_WIDTH (1920px) pour en-tête, main et pied de page + scrollbar-gutter stable', () => {
    expect(SHELL_MAX_WIDTH).toBe('max-w-[1920px]');
    expect(SHELL_PADDING_CLASS).toBe('px-4 sm:px-6 lg:px-8 xl:px-10');
    expect(SHELL_CONTAINER_CLASS).toBe(
      'mx-auto w-full max-w-[1920px] px-4 sm:px-6 lg:px-8 xl:px-10',
    );
    expect(HEADER_CONTAINER_CLASS).toBe(SHELL_CONTAINER_CLASS);

    const layoutShellSource = readFileSync(
      resolve(process.cwd(), 'src/components/LayoutShell.tsx'),
      'utf8',
    );
    expect(layoutShellSource).not.toContain('getShellContainerMaxWidthClass');
    expect(layoutShellSource).not.toContain('APP_ROUTES');

    const indexCss = readFileSync(
      resolve(process.cwd(), 'src/index.css'),
      'utf8',
    );
    expect(indexCss).toMatch(/html\s*\{[^}]*scrollbar-gutter:\s*stable;/s);
  });

  it('applique exactement le même conteneur sur toutes les routes sans max-w-* + mx-auto dans les pages', async () => {
    const cases: Array<{
      route: string;
      role: GlobalRole;
      element: React.ReactNode;
    }> = [
      {route: '/', role: 'visitor', element: <HomePage />},
      {route: '/dictionnaire', role: 'visitor', element: <DictionaryPage />},
      {route: '/admin', role: 'admin', element: <AdminPage />},
      {route: '/moderation', role: 'admin', element: <ModerationPage />},
      {route: '/import', role: 'admin', element: <BulkImportPage />},
      {
        route: '/mes-langues',
        role: 'contributor',
        element: <MyLanguagesPage />,
      },
      {route: '/a-propos', role: 'visitor', element: <AboutPage />},
      {route: '/contribuer', role: 'contributor', element: <ContributePage />},
      {route: '/saisie-rapide', role: 'admin', element: <QuickEntryPage />},
      {
        route: '/mon-compte',
        role: 'contributor',
        element: <MyAccountPage />,
      },
      {
        route: '/langues/proposer',
        role: 'contributor',
        element: <ProposeLanguagePage />,
      },
      {route: '/entry/123', role: 'visitor', element: <EntryDetailPage />},
      {route: '/legal', role: 'visitor', element: <LegalPage />},
      {route: '/page-inexistante', role: 'visitor', element: <NotFoundPage />},
      {route: '/connexion', role: 'visitor', element: <AuthPage />},
      {
        route: '/connexion/nouveau-mot-de-passe',
        role: 'visitor',
        element: <ResetPasswordPage />,
      },
    ];

    for (const item of cases) {
      await act(async () => {
        root.render(
          <I18nProvider>
            <AuthProvider key={`auth-${item.route}`}>
              <MemoryRouter
                key={`router-${item.route}`}
                initialEntries={[item.route]}
              >
                <RoleHarness role={item.role}>
                  <LayoutShell theme="light" onToggleTheme={() => undefined}>
                    {item.element}
                  </LayoutShell>
                </RoleHarness>
              </MemoryRouter>
            </AuthProvider>
          </I18nProvider>,
        );
      });
      await flushEffects();

      const headerContainer = container.querySelector('header > div');
      const footerContainer = container.querySelector('footer > div');
      const mainContainer = container.querySelector('main');

      expect(headerContainer?.className).toContain(SHELL_CONTAINER_CLASS);
      expect(footerContainer?.className).toContain(SHELL_CONTAINER_CLASS);
      expect(mainContainer?.className).toContain(SHELL_CONTAINER_CLASS);
      expect(mainContainer?.querySelector('[data-testid="page-container"]')).toBeNull();

      const pageRoot = mainContainer?.firstElementChild as HTMLElement | null;
      expect(pageRoot?.className).toContain('w-full');
      expect(pageRoot?.className).not.toContain('mx-auto');
    }
  });

  it('vérifie qu’aucune page standard n’utilise max-w-* combiné à mx-auto pour centrer le contenu', () => {
    const pagesDir = resolve(process.cwd(), 'src/pages');
    const files = readdirSync(pagesDir).filter((f) => f.endsWith('.tsx'));

    for (const file of files) {
      if (file === 'ProductionConfigErrorPage.tsx') continue;
      const content = readFileSync(resolve(pagesDir, file), 'utf8');
      expect(content).not.toContain('PageContainer');
      expect(content).not.toMatch(/max-w-[^\n"']*mx-auto|mx-auto[^\n"']*max-w-/);
    }
  });

  it('fournit les 4 gabarits alignés à gauche (FormLayout, ReadingLayout, SplitLayout, GridLayout)', async () => {
    await act(async () => {
      root.render(
        <div className="space-y-8">
          <FormLayout aside={<div>Aide formulaire</div>}>
            <div>Champs du formulaire</div>
          </FormLayout>

          <FormLayout mainMaxWidth="2xl" aside={<div>Outbox</div>}>
            <div>Saisie rapide</div>
          </FormLayout>

          <ReadingLayout toc={<nav>Sommaire</nav>}>
            <div>Contenu de lecture</div>
          </ReadingLayout>

          <SplitLayout list={<div>Liste</div>} detail={<div>Détail</div>} />

          <GridLayout>
            <div>Carte 1</div>
            <div>Carte 2</div>
          </GridLayout>
        </div>,
      );
    });

    const formLayouts = container.querySelectorAll('[data-testid="form-layout"]');
    expect(formLayouts.length).toBe(2);
    const firstFormMain = formLayouts[0].querySelector(
      '[data-testid="form-layout-main"]',
    );
    const firstFormAside = formLayouts[0].querySelector(
      '[data-testid="form-layout-aside"]',
    );
    expect(firstFormMain?.className).toContain('max-w-xl');
    expect(firstFormMain?.className).not.toContain('mx-auto');
    expect(firstFormAside?.className).toContain('hidden');
    expect(firstFormAside?.className).toContain('lg:block');
    expect(firstFormAside?.className).toContain('lg:flex-1');

    const secondFormMain = formLayouts[1].querySelector(
      '[data-testid="form-layout-main"]',
    );
    expect(secondFormMain?.className).toContain('max-w-2xl');

    const readingMain = container.querySelector(
      '[data-testid="reading-layout-main"]',
    );
    const readingAside = container.querySelector(
      '[data-testid="reading-layout-aside"]',
    );
    expect(readingMain?.className).toContain('max-w-3xl');
    expect(readingMain?.className).not.toContain('mx-auto');
    expect(readingAside?.className).toContain('xl:sticky');
    expect(readingAside?.className).toContain('xl:block');

    const splitList = container.querySelector('[data-testid="split-layout-list"]');
    const splitDetail = container.querySelector(
      '[data-testid="split-layout-detail"]',
    );
    expect(splitList?.className).toContain('xl:w-[26rem]');
    expect(splitDetail?.className).toContain('flex-1');

    const gridLayout = container.querySelector('[data-testid="grid-layout"]');
    expect(gridLayout?.className).toContain('grid-cols-1');
    expect(gridLayout?.className).toContain('md:grid-cols-2');
    expect(gridLayout?.className).toContain('xl:grid-cols-3');
    expect(gridLayout?.className).toContain('2xl:grid-cols-4');
  });
});

describe('Jalon L2 · Affectation des gabarits aux pages existantes', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    window.localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  async function renderRoute(
    route: string,
    role: GlobalRole,
    element: React.ReactNode,
  ) {
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider key={`l2-auth-${route}`}>
            <MemoryRouter key={`l2-router-${route}`} initialEntries={[route]}>
              <RoleHarness role={role}>
                <LayoutShell theme="light" onToggleTheme={() => undefined}>
                  {element}
                </LayoutShell>
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();
  }

  it('affecte FormLayout + aside utile aux pages de formulaire', async () => {
    await renderRoute('/contribuer', 'contributor', <ContributePage />);
    expect(
      container.querySelector('[data-testid="form-layout-main"]')?.className,
    ).toContain('max-w-xl');
    expect(
      container.querySelector('[data-testid="form-layout-aside"]')?.textContent,
    ).toContain('Comment ça marche ?');

    await renderRoute('/saisie-rapide', 'admin', <QuickEntryPage />);
    expect(
      container.querySelector('[data-testid="form-layout-main"]')?.className,
    ).toContain('max-w-2xl');
    expect(
      container.querySelector('[data-testid="form-layout-aside"]')?.textContent,
    ).toContain('Repères de session');

    await renderRoute('/langues/proposer', 'contributor', <ProposeLanguagePage />);
    expect(
      container.querySelector('[data-testid="form-layout-main"]')?.className,
    ).toContain('max-w-xl');
    expect(
      container.querySelector('[data-testid="form-layout-aside"]')?.textContent,
    ).toContain('Comment ça fonctionne');

    await renderRoute('/mon-compte', 'contributor', <MyAccountPage />);
    expect(
      container.querySelector('[data-testid="form-layout-main"]')?.className,
    ).toContain('max-w-xl');
    expect(
      container.querySelector('[data-testid="form-layout-aside"]')?.textContent,
    ).toContain('Raccourcis utiles');

    await renderRoute('/import', 'admin', <BulkImportPage />);
    expect(
      container.querySelector('[data-testid="form-layout-main"]')?.className,
    ).toContain('max-w-2xl');
    expect(
      container.querySelector('[data-testid="form-layout-aside"]')?.textContent,
    ).toContain('Préparer son fichier');
  });

  it('affecte ReadingLayout aux pages éditoriales et fiches de lecture', async () => {
    await renderRoute('/legal', 'visitor', <LegalPage />);
    expect(
      container.querySelector('[data-testid="reading-layout-main"]')?.className,
    ).toContain('max-w-3xl');
    expect(container.querySelector('[data-testid="legal-toc"]')).not.toBeNull();

    await renderRoute('/a-propos', 'visitor', <AboutPage />);
    expect(
      container.querySelector('[data-testid="reading-layout-main"]')?.className,
    ).toContain('max-w-3xl');
    expect(
      container.querySelector('[data-testid="reading-layout-aside"]')?.textContent,
    ).toContain('Sur cette page');
    expect(container.querySelector('[data-testid="grid-layout"]')).not.toBeNull();

    await renderRoute(
      '/entry/entry-exemple-1',
      'visitor',
      <Routes>
        <Route path="/entry/:id" element={<EntryDetailPage />} />
      </Routes>,
    );
    expect(
      container.querySelector('[data-testid="reading-layout-main"]')?.className,
    ).toContain('max-w-3xl');
    expect(
      container.querySelector('[data-testid="reading-layout-aside"]')?.className,
    ).not.toContain('hidden');
  });

  it('affecte SplitLayout à Admin (onglet Langues) et Modération, et GridLayout aux listes de cartes', async () => {
    await renderRoute('/admin?onglet=langues', 'admin', <AdminPage />);
    expect(container.querySelector('[data-testid="split-layout"]')).not.toBeNull();
    expect(
      container.querySelector('[data-testid="split-layout-list"]')?.className,
    ).toContain('xl:w-[26rem]');

    await renderRoute('/moderation', 'moderator', <ModerationPage />);
    expect(container.querySelector('[data-testid="split-layout"]')).not.toBeNull();
    expect(
      container.querySelector('[data-testid="split-layout-list"]')?.className,
    ).toContain('xl:w-[24rem]');

    await renderRoute('/', 'visitor', <HomePage />);
    expect(container.querySelector('[data-testid="grid-layout"]')).not.toBeNull();

    await renderRoute('/dictionnaire', 'visitor', <DictionaryPage />);
    expect(container.querySelector('[data-testid="grid-layout"]')).not.toBeNull();

    await renderRoute('/mes-langues', 'moderator', <MyLanguagesPage />);
    expect(container.querySelector('[data-testid="grid-layout"]')).not.toBeNull();
  });

  it('Jalon L3 : affecte FormLayout + aside utile à AuthPage et ResetPasswordPage sans centrage étroit', async () => {
    await renderRoute('/connexion', 'visitor', <AuthPage />);
    const authMain = container.querySelector('[data-testid="form-layout-main"]');
    const authAside = container.querySelector('[data-testid="form-layout-aside"]');
    expect(authMain?.className).toContain('max-w-xl');
    expect(authMain?.className).not.toContain('mx-auto');
    expect(authAside?.textContent).toContain('Pourquoi créer un compte ?');
    expect(
      authAside?.querySelector('[data-testid="dev-preview-role-switcher"]'),
    ).not.toBeNull();

    await renderRoute(
      '/connexion/nouveau-mot-de-passe',
      'visitor',
      <ResetPasswordPage />,
    );
    const resetMain = container.querySelector('[data-testid="form-layout-main"]');
    const resetAside = container.querySelector('[data-testid="form-layout-aside"]');
    expect(resetMain?.className).toContain('max-w-xl');
    expect(resetMain?.className).not.toContain('mx-auto');
    expect(resetAside?.textContent).toContain('Choisir un mot de passe sûr');
  });
});

