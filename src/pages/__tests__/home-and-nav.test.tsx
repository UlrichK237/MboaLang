import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter, Route, Routes, useLocation} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {LayoutShell} from '@/src/components/LayoutShell';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import type {GlobalRole} from '@/src/lib/lexicon/types';
import {AdminPage} from '@/src/pages/AdminPage';
import {HomePage} from '@/src/pages/HomePage';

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

function LocationSpy() {
  const loc = useLocation();
  return <div data-testid="loc">{`${loc.pathname}${loc.search}`}</div>;
}

async function flushEffects() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

function setNativeInputValue(input: HTMLInputElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  );
  descriptor?.set?.call(input, value);
  input.dispatchEvent(new Event('input', {bubbles: true}));
  input.dispatchEvent(new Event('change', {bubbles: true}));
}

describe('Jalon U3 · Accueil public & navigation par rôle', () => {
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
    vi.restoreAllMocks();
  });

  it('affiche un accueil multi-langues épuré sans blocs techniques, avec recherche, compteurs et cartes de langues', async () => {
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/']}>
              <Routes>
                <Route
                  path="/"
                  element={
                    <>
                      <HomePage />
                      <LocationSpy />
                    </>
                  }
                />
                <Route path="/dictionnaire" element={<LocationSpy />} />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.textContent).toContain('LES LANGUES DU CAMEROUN');
    expect(container.textContent).toContain(
      'Les langues du Cameroun, à portée de voix.',
    );
    const searchInput = container.querySelector(
      '#home-search',
    ) as HTMLInputElement;
    expect(searchInput).not.toBeNull();
    expect(searchInput.getAttribute('placeholder')).toBe(
      'En français ou dans une langue du Cameroun',
    );
    expect(container.textContent).toContain('Chercher');
    expect(container.textContent).toContain('Apporter ma voix');
    expect(container.textContent).toContain('Entrées validées');
    expect(container.textContent).toContain('Voix');
    expect(container.textContent).toContain('Choisis une langue');
    expect(container.textContent).toContain("Ta langue n'est pas là ?");
    expect(container.textContent).toContain('Propose-la');
    expect(container.querySelector('a[href="/langues/proposer"]')).not.toBeNull();

    // Mot du jour masqué s'il n'y a pas encore d'audio validé
    expect(container.textContent).not.toContain('Mot du jour');

    expect(
      container.querySelector('[data-testid="home-validated-entries-count"]')
        ?.textContent,
    ).toBe('1');
    expect(
      container.querySelector('[data-testid="home-validated-audios-count"]')
        ?.textContent,
    ).toBe('0');

    // Aucun bloc technique sur l'accueil public
    expect(container.textContent).not.toContain('Stockage');
    expect(container.textContent).not.toContain('Vérification des glyphes');
    expect(container.textContent).not.toContain('test typographique');
    expect(container.textContent).not.toContain('Espaces de travail V1');
    expect(container.querySelector('a[href="/typo-test"]')).toBeNull();

    // Le bouton "Apporter ma voix" pointe vers /contribuer
    expect(container.querySelector('a[href="/contribuer"]')).not.toBeNull();

    // Soumission de la barre de recherche redirige vers /dictionnaire?q=...
    const form = container.querySelector('form') as HTMLFormElement;
    await act(async () => {
      setNativeInputValue(searchInput, 'bonjour');
    });
    await act(async () => {
      form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    });
    await flushEffects();

    expect(container.querySelector('[data-testid="loc"]')?.textContent).toBe(
      '/dictionnaire?q=bonjour',
    );
  });

  it('masque Saisie rapide, Import et Modération pour visiteur et contributor', async () => {
    for (const role of ['visitor', 'contributor'] as const) {
      await act(async () => {
        root.render(
          <I18nProvider>
            <AuthProvider>
              <MemoryRouter initialEntries={['/']}>
                <RoleHarness role={role}>
                  <LayoutShell theme="light" onToggleTheme={() => undefined}>
                    <div>Contenu</div>
                  </LayoutShell>
                </RoleHarness>
              </MemoryRouter>
            </AuthProvider>
          </I18nProvider>,
        );
      });
      await flushEffects();

      expect(container.querySelector('a[href="/dictionnaire"]')).not.toBeNull();
      expect(container.querySelector('a[href="/contribuer"]')).not.toBeNull();
      if (role === 'visitor') {
        expect(container.querySelector('a[href="/langues/proposer"]')).toBeNull();
        expect(container.querySelector('a[href="/mes-langues"]')).toBeNull();
      } else {
        expect(container.querySelector('a[href="/langues/proposer"]')).not.toBeNull();
        expect(container.querySelector('a[href="/mes-langues"]')).not.toBeNull();
      }
      expect(container.querySelector('a[href="/saisie-rapide"]')).toBeNull();
      expect(container.querySelector('a[href="/import"]')).toBeNull();
      expect(container.querySelector('a[href="/moderation"]')).toBeNull();
      expect(container.querySelector('a[href="/admin"]')).toBeNull();
      expect(container.querySelector('a[href="/typo-test"]')).toBeNull();
    }
  });

  it('affiche les liens de navigation selon les rôles (moderator vs admin) et les outils techniques dans /admin', async () => {
    // Moderator : Saisie rapide + Modération visibles, Import masqué
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/']}>
              <RoleHarness role="moderator">
                <LayoutShell theme="light" onToggleTheme={() => undefined}>
                  <div>Contenu</div>
                </LayoutShell>
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.querySelector('a[href="/saisie-rapide"]')).not.toBeNull();
    expect(container.querySelector('a[href="/moderation"]')).not.toBeNull();
    expect(container.querySelector('a[href="/import"]')).toBeNull();

    // Admin : Saisie rapide + Import + Modération + outils techniques dans /admin
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/admin']}>
              <RoleHarness role="admin">
                <LayoutShell theme="light" onToggleTheme={() => undefined}>
                  <AdminPage />
                </LayoutShell>
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.querySelector('a[href="/saisie-rapide"]')).not.toBeNull();
    expect(container.querySelector('a[href="/import"]')).not.toBeNull();
    expect(container.querySelector('a[href="/moderation"]')).not.toBeNull();
    expect(container.querySelector('a[href="/typo-test"]')).not.toBeNull();
    expect(container.textContent).toContain('Stockage hors-ligne du navigateur');
    expect(container.textContent).toContain(
      'Vérification des glyphes et diacritiques tonals',
    );
  });
});
