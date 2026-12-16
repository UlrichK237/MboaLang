import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter, Route, Routes, useLocation} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {ErrorBoundary} from '@/src/components/ErrorBoundary';
import {RequireRole} from '@/src/components/RequireRole';
import {AuthProvider, mapSupabaseAuthError, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import {resetLocalPreviewRepositoryForTest} from '@/src/lib/lexicon';
import type {GlobalRole} from '@/src/lib/lexicon/types';
import {AuthPage} from '@/src/pages/AuthPage';
import {LegalPage} from '@/src/pages/LegalPage';
import {MyAccountPage} from '@/src/pages/MyAccountPage';
import {NotFoundPage} from '@/src/pages/NotFoundPage';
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

function LocationSpy() {
  const loc = useLocation();
  return <div data-testid="loc">{`${loc.pathname}${loc.search}`}</div>;
}

function ThrowingChild(): React.ReactElement {
  throw new Error('Synthetic internal crash stack_secret');
}

async function flushEffects() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
}

describe('Jalons S2, S3 & S5 · Authentification, accès, 404, ErrorBoundary et mentions légales', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    resetLocalPreviewRepositoryForTest();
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
    vi.unstubAllEnvs();
  });

  it('S2 : simplifie AuthPage (Se connecter, onglets, Google, afficher/masquer mot de passe, minimum 8 caractères, mot de passe oublié)', async () => {
    expect(mapSupabaseAuthError('Email not confirmed', 'fr').message).toContain(
      'non confirmée',
    );
    expect(
      mapSupabaseAuthError('Invalid login credentials', 'fr').message,
    ).toContain('incorrect');

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/connexion']}>
              <AuthPage />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.querySelector('h1')?.textContent).toBe('Se connecter');
    expect(container.textContent).not.toContain('Matrice des rôles');
    expect(container.textContent).not.toContain('Session active');
    expect(container.textContent).toContain('Continuer avec Google');
    expect(container.textContent).toContain('Mot de passe oublié ?');

    const tabs = Array.from(container.querySelectorAll('[role="tab"]')).map(
      (el) => el.textContent,
    );
    expect(tabs).toEqual(['Connexion', 'Créer un compte']);

    const passwordInput = container.querySelector(
      '#password',
    ) as HTMLInputElement;
    expect(passwordInput.type).toBe('password');

    const toggleBtn = container.querySelector(
      'button[aria-label="Afficher le mot de passe"]',
    ) as HTMLButtonElement;
    await act(async () => {
      toggleBtn.click();
    });
    expect(passwordInput.type).toBe('text');

    // Validation minimum 8 caractères
    const emailInput = container.querySelector('#email') as HTMLInputElement;
    await act(async () => {
      emailInput.value = 'test@example.com';
      emailInput.dispatchEvent(new Event('input', {bubbles: true}));
      passwordInput.value = 'short';
      passwordInput.dispatchEvent(new Event('input', {bubbles: true}));
    });
    const form = container.querySelector('form') as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    });
    await flushEffects();
    expect(container.textContent).toContain('Minimum 8 caractères');

    // Basculer sur l'onglet Créer un compte
    const signupTab = container.querySelectorAll(
      '[role="tab"]',
    )[1] as HTMLButtonElement;
    await act(async () => {
      signupTab.click();
    });
    expect(container.querySelector('#displayName')).not.toBeNull();

    // Basculer vers Mot de passe oublié ?
    const loginTab = container.querySelectorAll(
      '[role="tab"]',
    )[0] as HTMLButtonElement;
    await act(async () => {
      loginTab.click();
    });
    const forgotBtn = Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent?.includes('Mot de passe oublié ?'),
    ) as HTMLButtonElement;
    await act(async () => {
      forgotBtn.click();
    });
    expect(container.querySelector('#reset-email')).not.toBeNull();
  });

  it('S2 : déplace la matrice des rôles et Session active dans /mon-compte et valide ResetPasswordPage', async () => {
    // 1. Visiteur sur /mon-compte redirigé vers /connexion?redirect=%2Fmon-compte
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/mon-compte']}>
              <Routes>
                <Route path="/mon-compte" element={<MyAccountPage />} />
                <Route path="/connexion" element={<LocationSpy />} />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();
    expect(container.querySelector('[data-testid="loc"]')?.textContent).toBe(
      '/connexion?redirect=%2Fmon-compte',
    );

    // 2. Utilisateur connecté voit Session active, responsabilités et "Ce que tu peux faire" (uniquement son rôle)
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider key="auth-account">
            <MemoryRouter key="router-account" initialEntries={['/mon-compte']}>
              <RoleHarness role="contributor">
                <MyAccountPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();
    expect(
      container.querySelector('[data-testid="active-session-card"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="role-matrix-card"]'),
    ).toBeNull();
    const capabilitiesCard = container.querySelector(
      '[data-testid="role-capabilities-card"]',
    );
    expect(capabilitiesCard).not.toBeNull();
    expect(capabilitiesCard?.textContent).toContain('Ce que tu peux faire');
    expect(capabilitiesCard?.textContent).toContain('Contributeur');
    expect(capabilitiesCard?.textContent).not.toContain('Administrateur');
    expect(capabilitiesCard?.textContent).not.toContain('Modérateur');
    expect(container.textContent).not.toContain('Matrice des rôles');
    expect(container.textContent).not.toContain('RLS');
    expect(
      container
        .querySelector('[data-testid="account-diagnostic-toggle"]')
        ?.getAttribute('aria-expanded'),
    ).toBe('false');
    expect(container.textContent).toContain('Se déconnecter');

    // 3. ResetPasswordPage vérifie que les deux mots de passe correspondent
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider key="auth-reset">
            <MemoryRouter
              key="router-reset"
              initialEntries={['/connexion/nouveau-mot-de-passe']}
            >
              <ResetPasswordPage />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();
    expect(container.querySelector('h1')?.textContent).toBe(
      'Nouveau mot de passe',
    );
    expect(container.querySelector('#new-password')).not.toBeNull();
    expect(container.querySelector('#confirm-new-password')).not.toBeNull();
  });

  it('S3 : protège les routes via RequireRole, affiche la page 404 et capture les crashs dans ErrorBoundary', async () => {
    // 1. Visiteur redirigé vers /connexion?redirect=%2Fadmin
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/admin']}>
              <RoleHarness role="visitor">
                <Routes>
                  <Route
                    path="/admin"
                    element={
                      <RequireRole allowedGlobalRoles={['admin']}>
                        <div data-testid="secret-admin">Admin</div>
                      </RequireRole>
                    }
                  />
                  <Route path="/connexion" element={<LocationSpy />} />
                </Routes>
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();
    expect(container.querySelector('[data-testid="loc"]')?.textContent).toBe(
      '/connexion?redirect=%2Fadmin',
    );

    // 2. Contributeur authentifié obtient "Accès réservé"
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider key="auth-req-contrib">
            <MemoryRouter key="router-req-contrib" initialEntries={['/admin']}>
              <RoleHarness role="contributor">
                <RequireRole allowedGlobalRoles={['admin']}>
                  <div data-testid="secret-admin">Admin</div>
                </RequireRole>
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();
    expect(
      container.querySelector('[data-testid="require-role-forbidden"]'),
    ).not.toBeNull();
    expect(container.textContent).toContain('Accès réservé');
    expect(container.querySelector('[data-testid="secret-admin"]')).toBeNull();

    // 3. Page 404 (*) avec liens accueil et dictionnaire
    await act(async () => {
      root.render(
        <I18nProvider>
          <MemoryRouter initialEntries={['/page-inexistante']}>
            <Routes>
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </MemoryRouter>
        </I18nProvider>,
      );
    });
    await flushEffects();
    expect(
      container.querySelector('[data-testid="not-found-page"]'),
    ).not.toBeNull();
    expect(container.querySelector('a[href="/"]')).not.toBeNull();
    expect(container.querySelector('a[href="/dictionnaire"]')).not.toBeNull();

    // 4. ErrorBoundary capture une erreur sans fuite de pile technique
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => {
      root.render(
        <ErrorBoundary>
          <ThrowingChild />
        </ErrorBoundary>,
      );
    });
    errSpy.mockRestore();
    expect(
      container.querySelector('[data-testid="global-error-boundary"]'),
    ).not.toBeNull();
    expect(container.textContent).not.toContain('stack_secret');
  });

  it('S5 & T2 : affiche les mentions légales en une colonne (720 px) avec sommaire cliquable et sections repliables (première ouverte)', async () => {
    vi.stubEnv('VITE_CONTACT_EMAIL', 'contact@mboalang.invalid');
    vi.stubEnv('VITE_LEGAL_CONTROLLER_NAME', 'Association Test [EXEMPLE]');
    vi.stubEnv('VITE_LEGAL_CONTROLLER_ADDRESS', 'Yaoundé, Cameroun');

    await act(async () => {
      root.render(
        <I18nProvider>
          <MemoryRouter initialEntries={['/legal']}>
            <LegalPage />
          </MemoryRouter>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const wrapper = container.firstElementChild as HTMLElement | null;
    expect(wrapper?.className).toContain('w-full');
    expect(wrapper?.className).not.toContain('mx-auto');
    expect(container.querySelector('.lg\\:grid-cols-2')).toBeNull();

    const toc = container.querySelector('[data-testid="legal-toc"]');
    expect(toc).not.toBeNull();
    const tocLinks = toc?.querySelectorAll('a') ?? [];
    expect(tocLinks.length).toBe(4);

    // Première section ouverte, suivantes repliées par défaut
    const toggles = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[data-testid^="legal-toggle-"]'),
    );
    expect(toggles.length).toBe(4);
    expect(toggles[0]?.getAttribute('aria-expanded')).toBe('true');
    expect(toggles[1]?.getAttribute('aria-expanded')).toBe('false');
    expect(toggles[2]?.getAttribute('aria-expanded')).toBe('false');
    expect(toggles[3]?.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('#legal-contact-panel')?.hasAttribute('hidden')).toBe(false);
    expect(container.querySelector('#legal-voice-consent-panel')?.hasAttribute('hidden')).toBe(true);

    // Clic dans le sommaire sur la section 3 l'ouvre automatiquement
    await act(async () => {
      (tocLinks[2] as HTMLAnchorElement).click();
    });
    expect(toggles[2]?.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('#legal-voice-consent-panel')?.hasAttribute('hidden')).toBe(false);

    const text = container.textContent ?? '';
    expect(text).toContain('contact@mboalang.invalid');
    expect(text).toContain('Association Test [EXEMPLE]');
    expect(text).toContain('Yaoundé, Cameroun');
    expect(text).toContain('30 jours');
    expect(text).toContain('15 jours ouvrés');
    expect(text).toContain('Suppression de compte');
    expect(text).toContain('date et de la version de l’accord');
    expect(text).toContain('enregistre localement sur votre appareil');
    expect(text).not.toContain('IndexedDB');
    expect(text).not.toContain('localStorage');
    expect(text).not.toContain('consent_at');
  });
});
