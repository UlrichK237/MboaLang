import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter, Route, Routes, useLocation} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import {resetLocalPreviewRepositoryForTest} from '@/src/lib/lexicon';
import {LocalPreviewRepository} from '@/src/lib/lexicon/local-preview-repository';
import {
  canProposeLanguage,
  canPublishLanguage,
} from '@/src/lib/lexicon/permissions';
import type {GlobalRole} from '@/src/lib/lexicon/types';
import {AdminPage} from '@/src/pages/AdminPage';
import {AuthPage} from '@/src/pages/AuthPage';
import {MyLanguagesPage} from '@/src/pages/MyLanguagesPage';
import {ProposeLanguagePage} from '@/src/pages/ProposeLanguagePage';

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
    await new Promise((resolve) => setTimeout(resolve, 40));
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

function setNativeSelectValue(select: HTMLSelectElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    'value',
  );
  descriptor?.set?.call(select, value);
  select.dispatchEvent(new Event('change', {bubbles: true}));
}

function findButtonByText(
  rootEl: HTMLElement,
  text: string,
): HTMLButtonElement | undefined {
  return Array.from(rootEl.querySelectorAll('button')).find((btn) =>
    btn.textContent?.includes(text),
  );
}

describe('Jalons P1-P2 · Propositions de langues, Mes langues et validation Admin', () => {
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
  });

  it('empêche tout non-admin de publier, limite à 3 brouillons et nomme le créateur responsable', async () => {
    expect(
      canProposeLanguage({userId: null, globalRole: 'visitor'}),
    ).toBe(false);
    expect(
      canProposeLanguage({userId: 'u1', globalRole: 'contributor'}),
    ).toBe(true);
    expect(
      canPublishLanguage({userId: 'u1', globalRole: 'contributor'}),
    ).toBe(false);
    expect(
      canPublishLanguage({userId: 'u2', globalRole: 'moderator'}),
    ).toBe(false);
    expect(canPublishLanguage({userId: 'u3', globalRole: 'admin'})).toBe(true);

    const repo = new LocalPreviewRepository();
    repo.setPreviewActor({
      userId: 'local-preview-contributor',
      globalRole: 'contributor',
      displayName: 'Contributeur [EXEMPLE]',
    });

    await expect(
      repo.createLanguage({
        code: 'ewondo',
        name: '[EXEMPLE] Ewondo',
        country: 'Cameroun',
        region: 'Centre',
        status: 'active',
      }),
    ).rejects.toThrow(/seul un administrateur peut la publier/i);

    const lang1 = await repo.createLanguage({
      code: 'ewondo',
      name: '[EXEMPLE] Ewondo',
      country: 'Cameroun',
      region: 'Centre',
      status: 'draft',
    });
    expect(lang1.status).toBe('draft');
    expect(lang1.created_by).toBe('local-preview-contributor');

    const members = await repo.listLanguageMembers(lang1.id);
    expect(members[0]).toMatchObject({
      user_id: 'local-preview-contributor',
      role: 'steward',
    });

    await expect(
      repo.updateLanguage(lang1.id, {status: 'active'}),
    ).rejects.toThrow(/Seul un administrateur peut publier une langue/i);

    await repo.createLanguage({
      code: 'bassa',
      name: '[EXEMPLE] Bassa',
      country: 'Cameroun',
      region: 'Littoral',
      status: 'draft',
    });
    await repo.createLanguage({
      code: 'duala',
      name: '[EXEMPLE] Duala',
      country: 'Cameroun',
      region: 'Littoral',
      status: 'draft',
    });

    await expect(
      repo.createLanguage({
        code: 'fulfulde',
        name: '[EXEMPLE] Fulfulde',
        country: 'Cameroun',
        region: 'Nord',
        status: 'draft',
      }),
    ).rejects.toThrow(/Tu as déjà 3 langues en attente de validation/i);
  });

  it("redirige un visiteur vers /connexion?redirect=%2Flangues%2Fproposer puis renvoie vers la proposition après connexion", async () => {
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/langues/proposer']}>
              <Routes>
                <Route
                  path="/langues/proposer"
                  element={
                    <>
                      <ProposeLanguagePage />
                      <LocationSpy />
                    </>
                  }
                />
                <Route
                  path="/connexion"
                  element={
                    <>
                      <AuthPage />
                      <LocationSpy />
                    </>
                  }
                />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.querySelector('[data-testid="loc"]')?.textContent).toBe(
      '/connexion?redirect=%2Flangues%2Fproposer',
    );
    expect(container.textContent).toContain(
      'Connectez-vous pour accéder à la page demandée.',
    );

    await act(async () => {
      findButtonByText(container, 'contributor')?.click();
    });
    await flushEffects();

    expect(container.querySelector('[data-testid="loc"]')?.textContent).toBe(
      '/langues/proposer',
    );
    expect(
      container.querySelector('[data-testid="language-wizard"]'),
    ).not.toBeNull();
  });

  it("propose uniquement 'Envoyer pour validation' (jamais 'Publier') pour un non-admin et affiche les actions après envoi", async () => {
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/langues/proposer']}>
              <RoleHarness role="contributor">
                <ProposeLanguagePage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(
      container.querySelector('[data-testid="local-preview-banner"]')?.textContent,
    ).toContain("Aperçu : rien n'est enregistré en base");

    // Étape 1 : Identité
    await act(async () => {
      setNativeInputValue(
        container.querySelector('#lang-name') as HTMLInputElement,
        'Ewondo',
      );
      setNativeInputValue(
        container.querySelector('#lang-country') as HTMLInputElement,
        'Cameroun',
      );
      setNativeSelectValue(
        container.querySelector('#lang-region') as HTMLSelectElement,
        'Centre',
      );
    });
    await act(async () => {
      findButtonByText(container, 'Suivant')?.click();
    });
    await flushEffects();

    // Étape 2 -> Étape 3
    await act(async () => {
      findButtonByText(container, 'Suivant')?.click();
    });
    await flushEffects();

    expect(findButtonByText(container, 'Publier')).toBeUndefined();
    expect(
      findButtonByText(container, 'Enregistrer en brouillon'),
    ).toBeUndefined();
    const submitProposalBtn = findButtonByText(
      container,
      'Envoyer pour validation',
    );
    expect(submitProposalBtn).toBeDefined();

    await act(async () => {
      submitProposalBtn?.click();
    });
    await flushEffects();

    const postScreen = container.querySelector(
      '[data-testid="language-created-next-steps"]',
    );
    expect(postScreen?.textContent).toContain(
      'Merci ! Ta langue est en attente de validation',
    );
    expect(postScreen?.textContent).toContain('Ajouter des catégories');
    expect(postScreen?.textContent).toContain('Inviter un responsable');
    expect(postScreen?.textContent).toContain('Ajouter des mots');
  });

  it("affiche /mes-langues avec les statuts et actions, et réserve 'Langues à valider' aux admins sur AdminPage", async () => {
    // 1) Un contributeur propose une langue et la retrouve sur /mes-langues
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/langues/proposer']}>
              <RoleHarness role="contributor">
                <ProposeLanguagePage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    await act(async () => {
      setNativeInputValue(
        container.querySelector('#lang-name') as HTMLInputElement,
        'Ghomálá’',
      );
      setNativeInputValue(
        container.querySelector('#lang-country') as HTMLInputElement,
        'Cameroun',
      );
      setNativeSelectValue(
        container.querySelector('#lang-region') as HTMLSelectElement,
        'Ouest',
      );
    });
    await act(async () => {
      findButtonByText(container, 'Suivant')?.click();
    });
    await act(async () => {
      findButtonByText(container, 'Suivant')?.click();
    });
    await act(async () => {
      findButtonByText(container, 'Envoyer pour validation')?.click();
    });
    await flushEffects();

    // Vue /mes-langues en tant que contributeur
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/mes-langues']}>
              <RoleHarness role="contributor">
                <MyLanguagesPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.textContent).toContain('Ghomálá’');
    expect(container.textContent).toContain('En attente de validation');
    expect(findButtonByText(container, 'Catégories')).toBeDefined();
    expect(findButtonByText(container, 'Responsables')).toBeDefined();

    // 2) Modérateur sur AdminPage : panneau "Langues à valider" strictement masqué
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/admin']}>
              <RoleHarness role="moderator">
                <AdminPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(
      container.querySelector('[data-testid="admin-pending-languages"]'),
    ).toBeNull();
    expect(container.textContent).not.toContain('Langues à valider');
    expect(findButtonByText(container, 'Proposer une langue')).toBeDefined();

    // 3) Admin sur AdminPage : panneau "Langues à valider" visible avec compteur, proposeur, Publier et Refuser
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/admin']}>
              <RoleHarness role="admin">
                <AdminPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const pendingPanel = container.querySelector(
      '[data-testid="admin-pending-languages"]',
    );
    expect(pendingPanel).not.toBeNull();
    expect(
      container.querySelector('[data-testid="pending-languages-count"]')
        ?.textContent,
    ).toBe('1');
    expect(pendingPanel?.textContent).toContain('Ghomálá’');
    expect(pendingPanel?.textContent).toContain('Ouest · Cameroun');
    expect(pendingPanel?.textContent).toContain('Contributeur [EXEMPLE]');
    expect(pendingPanel?.textContent).toContain('CC BY-SA 4.0');

    const publishBtn = findButtonByText(pendingPanel as HTMLElement, 'Publier');
    expect(publishBtn).toBeDefined();
    expect(
      findButtonByText(pendingPanel as HTMLElement, 'Refuser'),
    ).toBeDefined();

    await act(async () => {
      publishBtn?.click();
    });
    await flushEffects();

    expect(
      container.querySelector('[data-testid="pending-languages-count"]')
        ?.textContent,
    ).toBe('0');
    expect(container.textContent).toContain('a été publiée');
  });
});
