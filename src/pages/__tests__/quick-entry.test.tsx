import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import * as lexiconModule from '@/src/lib/lexicon';
import * as exportModule from '@/src/lib/lexicon/export';
import {clearMemoryOutboxForTests} from '@/src/lib/offline/outbox';
import {QuickEntryPage} from '@/src/pages/QuickEntryPage';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

function ModeratorHarness() {
  const {userId, globalRole, setPreviewRole} = useAuth();
  React.useEffect(() => {
    if (!userId || globalRole === 'visitor') {
      setPreviewRole('moderator');
    }
  }, [userId, globalRole, setPreviewRole]);
  return <QuickEntryPage />;
}

async function flushEffects() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 25));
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

describe('Jalon U2 · Saisie rapide (QuickEntryPage)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    window.localStorage.clear();
    await clearMemoryOutboxForTests();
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

  it('affiche la vue essentiel par défaut et mémorise l’état du bouton "Plus de champs" en local', async () => {
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter>
              <ModeratorHarness />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    // Vue essentiel présente
    expect(container.querySelector('#qe-headword')).not.toBeNull();
    expect(container.querySelector('#tr-fr-0')).not.toBeNull();
    expect(container.textContent).toContain('Prononciation audio (optionnel)');
    expect(container.textContent).toContain(
      'Enregistrer et suivant (Ctrl+Entrée)',
    );
    expect(container.querySelector('[data-testid="qe-session-counters"]')?.textContent).toContain('Session :');
    expect(container.querySelector('[data-testid="qe-status-pill"]')?.textContent).toContain('Validé');
    expect(container.querySelector('[data-testid="qe-outbox-drawer-trigger"]')).not.toBeNull();
    // Le tiroir est fermé par défaut
    expect(container.querySelector('[data-testid="qe-outbox-drawer"]')).toBeNull();

    // Zéro jargon technique
    expect(container.textContent).not.toContain('Lemme');
    expect(container.textContent).not.toContain('API (optionnel)');
    expect(container.textContent).not.toContain('Locution');

    // "Plus de champs" replié par défaut (contient Type, Statut et champs avancés)
    const moreBtn = container.querySelector(
      '#qe-more-fields-toggle',
    ) as HTMLButtonElement | null;
    expect(moreBtn).not.toBeNull();
    expect(moreBtn?.textContent).toContain('Plus de champs');
    expect(moreBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('#qe-more-fields-panel')).toBeNull();
    expect(container.querySelector('#qe-type')).toBeNull();
    expect(container.querySelector('#qe-status')).toBeNull();
    expect(container.querySelector('#qe-ipa')).toBeNull();
    expect(container.querySelector('#qe-tones')).toBeNull();
    expect(container.querySelector('#qe-variant')).toBeNull();
    expect(container.querySelector('#qe-notes')).toBeNull();

    // Ouverture et mémorisation dans localStorage
    await act(async () => {
      moreBtn?.click();
    });
    expect(moreBtn?.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('#qe-more-fields-panel')).not.toBeNull();
    expect(container.querySelector('#qe-type')).not.toBeNull();
    expect(container.querySelector('#qe-status')).not.toBeNull();
    expect(container.querySelector('#qe-ipa')).not.toBeNull();
    expect(container.querySelector('#qe-tones')).not.toBeNull();
    expect(container.querySelector('#qe-variant')).not.toBeNull();
    expect(container.querySelector('#qe-notes')).not.toBeNull();
    expect(container.textContent).toContain('Formes liées');
    expect(container.textContent).toContain('Sens supplémentaires');
    expect(
      window.localStorage.getItem('mboalang-quick-entry-more-fields'),
    ).toBe('true');

    // Remontage : l'état ouvert est restauré depuis localStorage
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter>
              <ModeratorHarness />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const restoredBtn = container.querySelector(
      '#qe-more-fields-toggle',
    ) as HTMLButtonElement | null;
    expect(restoredBtn?.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('#qe-more-fields-panel')).not.toBeNull();
  });

  it('conserve enregistrement Ctrl+Entrée, détection de doublons, tiroir outbox et export', async () => {
    const repo = lexiconModule.getLexiconRepository();
    const createSpy = vi.spyOn(repo, 'createEntry');
    const downloadSpy = vi
      .spyOn(exportModule, 'triggerFileDownload')
      .mockImplementation(() => undefined);

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter>
              <ModeratorHarness />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const headwordInput = container.querySelector(
      '#qe-headword',
    ) as HTMLInputElement;
    const frInput = container.querySelector('#tr-fr-0') as HTMLInputElement;

    // Détection de doublon sur l'entrée exemple existante
    await act(async () => {
      setNativeInputValue(headwordInput, '[EXEMPLE] mot-1');
    });
    expect(container.textContent).toContain('Doublon potentiel détecté');

    // Saisie d'une nouvelle entrée et envoi via Ctrl+Entrée
    await act(async () => {
      setNativeInputValue(headwordInput, '[EXEMPLE] saisie-u2');
      setNativeInputValue(frInput, '[EXEMPLE] traduction u2');
    });
    await act(async () => {
      headwordInput.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          ctrlKey: true,
          bubbles: true,
        }),
      );
    });
    await flushEffects();

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        headword: '[EXEMPLE] saisie-u2',
        senses: [
          expect.objectContaining({
            translations: [
              {
                lang_code: 'fr',
                text: '[EXEMPLE] traduction u2',
                is_primary: true,
              },
            ],
          }),
        ],
      }),
    );

    // Champs vidés pour le mot suivant & message outbox affiché
    expect((container.querySelector('#qe-headword') as HTMLInputElement).value).toBe('');
    expect((container.querySelector('#tr-fr-0') as HTMLInputElement).value).toBe('');
    expect(container.textContent).toContain('confirmé par le serveur');

    // Ouverture du tiroir File d'envoi & Export
    const drawerTrigger = container.querySelector(
      '[data-testid="qe-outbox-drawer-trigger"]',
    ) as HTMLButtonElement | null;
    await act(async () => {
      drawerTrigger?.click();
    });
    const drawer = container.querySelector('[data-testid="qe-outbox-drawer"]');
    expect(drawer).not.toBeNull();
    expect(drawer?.getAttribute('role')).toBe('dialog');
    expect(drawer?.textContent).toContain('File d’envoi (Outbox)');
    expect(drawer?.textContent).toContain('Exporter mes données');

    // Export CSV fonctionne depuis le tiroir
    const csvBtn = Array.from(drawer?.querySelectorAll('button') ?? []).find(
      (b) => b.textContent?.trim() === 'CSV',
    );
    await act(async () => {
      csvBtn?.click();
    });
    expect(downloadSpy).toHaveBeenCalledTimes(1);

    // Fermeture via Échap
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
    });
    expect(container.querySelector('[data-testid="qe-outbox-drawer"]')).toBeNull();
  });
});
