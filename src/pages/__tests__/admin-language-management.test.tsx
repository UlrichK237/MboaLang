import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import type {GlobalRole} from '@/src/lib/lexicon/types';
import {AdminPage} from '@/src/pages/AdminPage';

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

function findButtonByText(rootEl: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(rootEl.querySelectorAll('button')).find((btn) =>
    btn.textContent?.includes(text),
  );
}

describe('Jalons L1-L3 · Administration des langues, catégories et responsables', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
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

  it('affiche la bannière aperçu local, les 3 chiffres clés, masque le jargon technique et restreint Ajouter une langue aux admins', async () => {
    // Rôle modérateur : arrive sur Langues (pas d'onglet À valider), pas de bouton Ajouter une langue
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
      container.querySelector('[data-testid="local-preview-banner"]')?.textContent,
    ).toContain("Aperçu : rien n'est enregistré en base");
    expect(container.querySelector('[data-testid="admin-key-metrics"]')?.textContent).toContain('Entrées validées');
    expect(container.querySelector('[data-testid="admin-key-metrics"]')?.textContent).toContain('En attente');
    expect(container.querySelector('[data-testid="admin-key-metrics"]')?.textContent).toContain('Voix');
    expect(container.querySelector('#admin-tab-valider')).toBeNull();
    expect(findButtonByText(container, 'Ajouter une langue')).toBeUndefined();

    // Ouvrir le détail de la langue [EXEMPLE]
    await act(async () => {
      (
        container.querySelector(
          '[data-testid="admin-language-row-lang-exemple-1"]',
        ) as HTMLButtonElement | null
      )?.click();
    });
    await flushEffects();

    expect(findButtonByText(container, 'Catégories')).toBeDefined();
    expect(findButtonByText(container, 'Modifier')).toBeUndefined();

    // Aucun jargon technique visible
    expect(container.textContent).not.toContain('special_chars');
    expect(container.textContent).not.toContain('search_folding');
    expect(container.textContent).not.toContain('slug');

    // Rôle administrateur : onglet À valider par défaut, puis onglet Langues
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter key="admin-view" initialEntries={['/admin']}>
              <RoleHarness role="admin">
                <AdminPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const validateTab = container.querySelector('#admin-tab-valider') as HTMLButtonElement | null;
    expect(validateTab?.getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('[data-testid="admin-pending-languages"]')).not.toBeNull();

    // Basculer sur Langues
    await act(async () => {
      (container.querySelector('#admin-tab-langues') as HTMLButtonElement | null)?.click();
    });
    await flushEffects();

    expect(findButtonByText(container, 'Ajouter une langue')).toBeDefined();
    await act(async () => {
      (
        container.querySelector(
          '[data-testid="admin-language-row-lang-exemple-1"]',
        ) as HTMLButtonElement | null
      )?.click();
    });
    await flushEffects();

    expect(findButtonByText(container, 'Modifier')).toBeDefined();
    expect(findButtonByText(container, 'Catégories')).toBeDefined();
    expect(findButtonByText(container, 'Responsables')).toBeDefined();
  });

  it("bloque l'étape 1 si un champ obligatoire manque, n'a aucune lettre cochée par défaut à l'étape 2 et publie la langue", async () => {
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/admin?onglet=langues']}>
              <RoleHarness role="admin">
                <AdminPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    await act(async () => {
      findButtonByText(container, 'Ajouter une langue')?.click();
    });
    await flushEffects();

    expect(
      container.querySelector('[data-testid="language-wizard"]'),
    ).not.toBeNull();

    expect(
      container.querySelector('[data-testid="wizard-step-indicator"]')?.textContent,
    ).toContain('Étape 1 sur 3');
    expect(
      (container.querySelector('#lang-country') as HTMLInputElement).value,
    ).toBe('Cameroun');

    // Tenter de passer à l'étape 2 avec champs vides -> bloqué
    await act(async () => {
      findButtonByText(container, 'Suivant')?.click();
    });
    expect(container.textContent).toContain('Le nom en français est obligatoire.');
    expect(container.querySelector('#lang-name')).not.toBeNull();

    // Remplir les champs obligatoires
    await act(async () => {
      setNativeInputValue(
        container.querySelector('#lang-name') as HTMLInputElement,
        'Duala',
      );
      setNativeInputValue(
        container.querySelector('#lang-country') as HTMLInputElement,
        'Cameroun',
      );
      setNativeSelectValue(
        container.querySelector('#lang-region') as HTMLSelectElement,
        'Littoral',
      );
    });

    await act(async () => {
      findButtonByText(container, 'Suivant')?.click();
    });
    await flushEffects();

    // Étape 2 : aucune lettre pré-cochée par défaut
    const pressedButtons = Array.from(
      container.querySelectorAll('button[aria-pressed="true"]'),
    );
    expect(pressedButtons).toHaveLength(0);

    // Saisie invalide (plusieurs lettres) rejetée
    await act(async () => {
      setNativeInputValue(
        container.querySelector('#custom-char-input') as HTMLInputElement,
        'ab',
      );
    });
    await act(async () => {
      findButtonByText(container, 'Ajouter un caractère')?.click();
    });
    expect(container.textContent).toContain('Entrez un seul caractère');

    // Ajout d'un caractère combinant valide + sélection palette
    await act(async () => {
      setNativeInputValue(
        container.querySelector('#custom-char-input') as HTMLInputElement,
        'ɔ́',
      );
    });
    await act(async () => {
      findButtonByText(container, 'Ajouter un caractère')?.click();
    });
    expect(
      container.querySelector('[aria-label="Barre de caractères spéciaux"]'),
    ).not.toBeNull();

    // Passer à l'étape 3 (Licence)
    await act(async () => {
      findButtonByText(container, 'Suivant')?.click();
    });
    expect(container.textContent).toContain('CC BY-SA 4.0');
    expect(container.textContent).toContain('intelligence artificielle');

    // Publier
    await act(async () => {
      findButtonByText(container, 'Publier')?.click();
    });
    await flushEffects();

    const nextScreen = container.querySelector(
      '[data-testid="language-created-next-steps"]',
    );
    expect(nextScreen).not.toBeNull();
    expect(nextScreen?.textContent).toContain('Et maintenant ?');
    expect(nextScreen?.textContent).toContain('Ajouter des catégories');
    expect(nextScreen?.textContent).toContain('Inviter un responsable');
    expect(nextScreen?.textContent).toContain('Saisir des mots');
  });

  it('gère les catégories (copie FR->EN, thèmes suggérés, alerte avant suppression) et les membres (e-mail inconnu, dernier responsable)', async () => {
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/admin?onglet=langues']}>
              <RoleHarness role="admin">
                <AdminPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    // Ouvrir la fiche de la langue [EXEMPLE]
    await act(async () => {
      (
        container.querySelector(
          '[data-testid="admin-language-row-lang-exemple-1"]',
        ) as HTMLButtonElement | null
      )?.click();
    });
    await flushEffects();

    // Ouvrir Catégories de la langue [EXEMPLE] (sous-section repliable)
    const catToggle = findButtonByText(container, 'Catégories');
    expect(catToggle?.getAttribute('aria-expanded')).toBe('false');
    await act(async () => {
      catToggle?.click();
    });
    await flushEffects();
    expect(catToggle?.getAttribute('aria-expanded')).toBe('true');

    expect(
      container.querySelector('[data-testid="category-manager"]'),
    ).not.toBeNull();

    // Ajouter une catégorie sans nom anglais
    await act(async () => {
      setNativeInputValue(
        container.querySelector('#cat-new-fr') as HTMLInputElement,
        'Musique',
      );
    });
    await act(async () => {
      const catForm = container.querySelector(
        '[data-testid="category-manager"] form',
      ) as HTMLFormElement;
      catForm.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    });
    await flushEffects();
    expect(container.textContent).toContain('Catégorie « Musique » ajoutée.');

    // Tenter de supprimer la catégorie utilisée par les fiches [EXEMPLE] -> avertissement avec décompte
    await act(async () => {
      const deleteBtn = container.querySelector(
        'button[aria-label="Supprimer [EXEMPLE] Catégorie 1"]',
      ) as HTMLButtonElement | null;
      deleteBtn?.click();
    });
    await flushEffects();
    expect(container.textContent).toContain('mot(s) utilisent actuellement cette catégorie');

    // Ouvrir les thèmes suggérés
    await act(async () => {
      findButtonByText(container, 'Ajouter des thèmes suggérés')?.click();
    });
    expect(container.textContent).toContain('Salutations');
    expect(container.textContent).toContain('Corps humain');

    // Ouvrir Responsables
    const membersToggle = findButtonByText(container, 'Responsables');
    expect(membersToggle?.getAttribute('aria-expanded')).toBe('false');
    await act(async () => {
      membersToggle?.click();
    });
    await flushEffects();
    expect(membersToggle?.getAttribute('aria-expanded')).toBe('true');

    const membersPanel = container.querySelector(
      '[data-testid="language-members-manager"]',
    ) as HTMLElement | null;
    expect(membersPanel).not.toBeNull();

    // Dernier responsable protégé (bouton Retirer désactivé)
    const removeBtn = membersPanel?.querySelector(
      'button[aria-label^="Retirer"]',
    ) as HTMLButtonElement | null;
    expect(removeBtn?.disabled).toBe(true);

    // E-mail inconnu -> message exact demandé
    await act(async () => {
      setNativeInputValue(
        container.querySelector('#member-email') as HTMLInputElement,
        'inexistant@exemple.org',
      );
    });
    await act(async () => {
      const memberForm = membersPanel?.querySelector('form') as HTMLFormElement;
      memberForm.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    });
    await flushEffects();

    expect(container.textContent).toContain("la personne doit d'abord s'inscrire");
  });

  it('navigue au clavier entre les onglets À valider, Langues, Utilisateurs et Imports', async () => {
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

    const validateTab = container.querySelector('#admin-tab-valider') as HTMLButtonElement;
    expect(validateTab.getAttribute('aria-selected')).toBe('true');

    await act(async () => {
      validateTab.dispatchEvent(
        new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}),
      );
    });
    expect(
      container.querySelector('#admin-tab-langues')?.getAttribute('aria-selected'),
    ).toBe('true');

    await act(async () => {
      (container.querySelector('#admin-tab-utilisateurs') as HTMLButtonElement)?.click();
    });
    expect(container.querySelector('#admin-target-uid')).not.toBeNull();

    await act(async () => {
      (container.querySelector('#admin-tab-imports') as HTMLButtonElement)?.click();
    });
    expect(container.textContent).toContain('Derniers imports en masse');
  });
});
