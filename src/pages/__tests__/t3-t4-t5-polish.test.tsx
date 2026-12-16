import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {
  HEADER_CONTAINER_CLASS,
  LayoutShell,
} from '@/src/components/LayoutShell';
import {SpecialCharBar} from '@/src/components/SpecialCharBar';
import {
  CAMEROON_REGIONS,
  LanguageWizard,
} from '@/src/components/admin/LanguageWizard';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import * as lexiconModule from '@/src/lib/lexicon';
import {resetLocalPreviewRepositoryForTest} from '@/src/lib/lexicon';
import type {GlobalRole} from '@/src/lib/lexicon/types';
import {AuthPage} from '@/src/pages/AuthPage';
import {MyLanguagesPage} from '@/src/pages/MyLanguagesPage';
import {QuickEntryPage} from '@/src/pages/QuickEntryPage';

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

describe('Jalons T3, T4 et T5 · Barre de caractères, assistant, cohérence et accessibilité', () => {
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

  it('T3 : SpecialCharBar sépare Lettres et Tons sur une ligne défilante à touches 40 px sans "Champ actif"', async () => {
    await act(async () => {
      root.render(
        <I18nProvider>
          <SpecialCharBar
            characters={['ɛ', 'ɔ', '\u0301', '\u0300']}
            onInsert={() => undefined}
          />
        </I18nProvider>,
      );
    });

    expect(container.textContent).toContain('Lettres');
    expect(container.textContent).toContain('Tons');
    expect(container.textContent).not.toContain('Champ actif');
    expect(container.textContent).not.toContain('Zone d’écriture');

    const groups = container.querySelectorAll('.flex-nowrap.overflow-x-auto');
    expect(groups.length).toBe(2);

    const buttons = Array.from(container.querySelectorAll('button'));
    expect(buttons).toHaveLength(4);
    for (const btn of buttons) {
      expect(btn.className).toContain('min-h-[40px]');
      expect(btn.className).toContain('min-w-[40px]');
    }

    const highToneBtn = container.querySelector('button[title="ton haut"]');
    expect(highToneBtn).not.toBeNull();
    expect(highToneBtn?.textContent).toBe('a\u0301'.normalize('NFC'));
    const lowToneBtn = container.querySelector('button[title="ton bas"]');
    expect(lowToneBtn).not.toBeNull();
  });

  it('T3 : QuickEntryPage masque le raccourci Ctrl+Entrée sur appareil tactile', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('pointer: coarse'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/saisie-rapide']}>
              <RoleHarness role="admin">
                <QuickEntryPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.querySelector('#qe-headword')).not.toBeNull();
    expect(container.textContent).not.toContain('Ctrl+Entrée');
  });

  it('T4 : LanguageWizard préremplit Cameroun, liste les 10 régions + Autre région, un seul niveau de titre et Lettres/Tons', async () => {
    const repo = lexiconModule.getLexiconRepository();
    await act(async () => {
      root.render(
        <I18nProvider>
          <MemoryRouter>
            <LanguageWizard
              repo={repo}
              existingLanguages={[]}
              canPublish
              onSaved={() => undefined}
              onCancel={() => undefined}
            />
          </MemoryRouter>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(
      container.querySelector('[data-testid="wizard-step-indicator"]')?.textContent,
    ).toContain('Étape 1 sur 3');
    // Pas de titre de carte redondant en mode création
    expect(container.querySelectorAll('h2, h3')).toHaveLength(0);

    const countryInput = container.querySelector(
      '#lang-country',
    ) as HTMLInputElement;
    expect(countryInput.value).toBe('Cameroun');

    const regionSelect = container.querySelector(
      '#lang-region',
    ) as HTMLSelectElement;
    const optionValues = Array.from(regionSelect.options).map((o) => o.value);
    for (const region of CAMEROON_REGIONS) {
      expect(optionValues).toContain(region);
    }
    expect(optionValues).toContain('__other__');

    // Sélectionner "Autre région" affiche un champ texte personnalisé
    await act(async () => {
      const descriptor = Object.getOwnPropertyDescriptor(
        window.HTMLSelectElement.prototype,
        'value',
      );
      descriptor?.set?.call(regionSelect, '__other__');
      regionSelect.dispatchEvent(new Event('change', {bubbles: true}));
    });
    expect(container.querySelector('#lang-region-custom')).not.toBeNull();
  });

  it('T5 : masque "Se connecter" dans l’en-tête sur /connexion, garde un en-tête identique et un pied de page épuré', async () => {
    vi.stubEnv('VITE_CONTACT_EMAIL', 'bonjour@mboalang.org');

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/connexion']}>
              <LayoutShell theme="light" onToggleTheme={() => undefined}>
                <AuthPage />
              </LayoutShell>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const header = container.querySelector('header');
    expect(header?.querySelector('a[href="/connexion"]')).toBeNull();
    expect(header?.firstElementChild?.className).toContain(
      HEADER_CONTAINER_CLASS,
    );

    const footer = container.querySelector('footer');
    expect(footer?.querySelector('a[href="/a-propos"]')).not.toBeNull();
    expect(footer?.querySelector('a[href="/legal"]')).not.toBeNull();
    expect(
      footer?.querySelector('a[href="mailto:bonjour@mboalang.org"]'),
    ).not.toBeNull();
    // Aucun lien de gestion dans le pied de page
    expect(footer?.querySelector('a[href="/admin"]')).toBeNull();
    expect(footer?.querySelector('a[href="/moderation"]')).toBeNull();
    expect(footer?.querySelector('a[href="/saisie-rapide"]')).toBeNull();
    expect(footer?.querySelector('a[href="/import"]')).toBeNull();
    expect(footer?.querySelector('a[href="/typo-test"]')).toBeNull();

    // "8 caractères minimum." uniquement dans Créer un compte
    expect(container.textContent).not.toContain('8 caractères minimum.');
    const signupTab = container.querySelectorAll('[role="tab"]')[1] as HTMLButtonElement;
    await act(async () => {
      signupTab.click();
    });
    expect(container.textContent).toContain('8 caractères minimum.');
  });

  it('T5 : MyLanguagesPage met Modifier/Catégories en bouton principal et Ouvrir le dictionnaire en secondaire', async () => {
    const repo = lexiconModule.getLexiconRepository();
    vi.spyOn(repo, 'listManageableLanguages').mockResolvedValue([
      {
        id: 'lang-active',
        code: 'act',
        name: 'Langue Active',
        native_name: 'Langue Active',
        country: 'Cameroun',
        region: 'Centre',
        description: '',
        special_chars: [],
        search_folding: {},
        license: 'CC BY-SA 4.0',
        status: 'active',
        created_by: 'local-preview-contributor',
      },
      {
        id: 'lang-draft',
        code: 'drf',
        name: 'Langue Brouillon',
        native_name: 'Langue Brouillon',
        country: 'Cameroun',
        region: 'Ouest',
        description: '',
        special_chars: [],
        search_folding: {},
        license: 'CC BY-SA 4.0',
        status: 'draft',
        created_by: 'local-preview-contributor',
      },
    ]);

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

    const activeCard = container.querySelector(
      '[data-testid="my-language-card-lang-active"]',
    ) as HTMLElement | null;
    const draftCard = container.querySelector(
      '[data-testid="my-language-card-lang-draft"]',
    ) as HTMLElement | null;
    expect(activeCard).not.toBeNull();
    expect(draftCard).not.toBeNull();
    expect(activeCard?.firstElementChild?.className).toContain('pt-6');

    const activeButtons = Array.from(activeCard?.querySelectorAll('button') ?? []);
    const activePrimaryBtns = activeButtons.filter((b) =>
      b.className.includes('bg-primary'),
    );
    expect(activePrimaryBtns).toHaveLength(1);
    expect(activePrimaryBtns[0]?.textContent).toContain('Catégories');
    const activeEditBtn = activeButtons.find((b) =>
      b.textContent?.includes('Modifier'),
    );
    expect(activeEditBtn?.className).toContain('border');
    const openDictBtn = activeButtons.find((b) =>
      b.textContent?.includes('Ouvrir le dictionnaire'),
    );
    expect(openDictBtn?.className).toContain('border');
    expect(openDictBtn?.className).not.toContain('bg-primary');

    const draftButtons = Array.from(draftCard?.querySelectorAll('button') ?? []);
    const draftPrimaryBtns = draftButtons.filter((b) =>
      b.className.includes('bg-primary'),
    );
    expect(draftPrimaryBtns).toHaveLength(1);
    expect(draftPrimaryBtns[0]?.textContent).toContain('Modifier');
  });
});
