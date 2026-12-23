import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import * as lexiconModule from '@/src/lib/lexicon';
import type {LexiconRepository} from '@/src/lib/lexicon/repository';
import {clearMemoryOutboxForTests} from '@/src/lib/offline/outbox';
import {ContributePage} from '@/src/pages/ContributePage';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

function ContributorHarness() {
  const {userId, globalRole, setPreviewRole} = useAuth();
  React.useEffect(() => {
    if (!userId || globalRole === 'visitor') {
      setPreviewRole('contributor');
    }
  }, [userId, globalRole, setPreviewRole]);
  return <ContributePage />;
}

async function flushEffects() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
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

describe('Jalon U1 · Formulaire public simplifié (ContributePage)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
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

  it('affiche les 3 éléments essentiels, masque langue unique/type/catégorie et replie les détails par défaut', async () => {
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter>
              <ContributorHarness />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    // Sélecteur de langue masqué quand une seule langue est active, Type et Catégorie masqués
    expect(container.querySelector('#contrib-lang')).toBeNull();
    expect(container.querySelector('#contrib-type')).toBeNull();
    expect(container.querySelector('#contrib-cat')).toBeNull();

    // Bouton micro rond (64 px min) en premier, avant le champ du mot écrit facultatif
    const micBtn = container.querySelector(
      '[data-testid="voice-record-circle-btn"]',
    ) as HTMLButtonElement | null;
    const headwordInput = container.querySelector(
      '#contrib-headword',
    ) as HTMLInputElement | null;
    expect(micBtn).not.toBeNull();
    expect(micBtn?.className).toContain('rounded-full');
    expect(micBtn?.className).toContain('min-h-[64px]');
    expect(headwordInput).not.toBeNull();
    expect(headwordInput?.required).toBe(false);
    expect(container.textContent).toContain(
      "Si tu sais l'écrire, écris-le ici",
    );
    expect(
      Boolean(
        micBtn &&
          headwordInput &&
          micBtn.compareDocumentPosition(headwordInput) &
            Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    // Éléments essentiels présents
    expect(container.textContent).toContain('Le mot en ');
    expect(container.textContent).toContain('Lettres');
    expect(container.textContent).toContain('Tons');
    expect(container.textContent).not.toContain('Champ actif');
    const charKeys = Array.from(
      container.querySelectorAll('[aria-label="Barre de caractères spéciaux"] button'),
    );
    expect(charKeys.length).toBeGreaterThan(0);
    expect(charKeys[0]?.className).toContain('min-h-[40px]');
    expect(container.querySelector('button[title="ton haut"]')).not.toBeNull();
    expect(container.querySelector('#contrib-tr-fr')).not.toBeNull();
    expect(container.textContent).toContain('Ce que ça veut dire en français');
    expect(container.textContent).toContain('Dire le mot à voix haute');
    const submitBtn = container.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement | null;
    expect(submitBtn?.className).toContain('w-full');
    expect(container.textContent).toContain(
      'En enregistrant, vous confirmez que la personne qui parle accepte de partager sa voix publiquement dans ce dictionnaire ouvert.',
    );

    // Zéro jargon technique dans l'écran simplifié
    expect(container.textContent).not.toContain('Lemme');
    expect(container.textContent).not.toContain('Mot (word)');
    expect(container.textContent).not.toContain('Locution (phrase)');

    // Bloc "Ajouter des détails (facultatif)" replié par défaut
    const detailsBtn = container.querySelector(
      '#contribute-details-toggle',
    ) as HTMLButtonElement | null;
    expect(detailsBtn).not.toBeNull();
    expect(detailsBtn?.textContent).toContain('Ajouter des détails (facultatif)');
    expect(detailsBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('#contribute-details-panel')).toBeNull();
    expect(container.querySelector('#contrib-tr-en')).toBeNull();
    expect(container.querySelector('#contrib-pos')).toBeNull();
    expect(container.querySelector('#contrib-ipa')).toBeNull();
    expect(container.querySelector('#contrib-tones')).toBeNull();
    expect(container.querySelector('#contrib-variant')).toBeNull();
    expect(container.querySelector('#contrib-ex-src')).toBeNull();
    expect(container.querySelector('#contrib-ex-fr')).toBeNull();
    expect(container.querySelector('#contrib-notes')).toBeNull();

    // Déplier le bloc révèle tous les champs facultatifs
    await act(async () => {
      detailsBtn?.click();
    });
    expect(detailsBtn?.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('#contribute-details-panel')).not.toBeNull();
    expect(container.querySelector('#contrib-tr-en')).not.toBeNull();
    expect(container.querySelector('#contrib-pos')).not.toBeNull();
    expect(container.querySelector('#contrib-ipa')).not.toBeNull();
    expect(container.querySelector('#contrib-tones')).not.toBeNull();
    expect(container.querySelector('#contrib-variant')).not.toBeNull();
    expect(container.querySelector('#contrib-ex-src')).not.toBeNull();
    expect(container.querySelector('#contrib-ex-fr')).not.toBeNull();
    expect(container.querySelector('#contrib-notes')).not.toBeNull();
  });

  it('permet un envoi avec seulement 2 champs (mot + traduction française) puis affiche le remerciement sans rechargement', async () => {
    const repo = lexiconModule.getLexiconRepository();
    const createSpy = vi.spyOn(repo, 'createEntry');

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter>
              <ContributorHarness />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const headwordInput = container.querySelector(
      '#contrib-headword',
    ) as HTMLInputElement;
    const frInput = container.querySelector(
      '#contrib-tr-fr',
    ) as HTMLInputElement;
    const form = container.querySelector('form') as HTMLFormElement;

    // Envoi bloqué si ni voix ni mot écrit avec sens en français seul
    await act(async () => {
      setNativeInputValue(frInput, '[EXEMPLE] eau pure');
    });
    await act(async () => {
      form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    });
    expect(createSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Enregistrez votre voix ou écrivez le mot',
    );

    // Envoi bloqué si le sens en français manque
    await act(async () => {
      setNativeInputValue(frInput, '');
      setNativeInputValue(headwordInput, '[EXEMPLE] mbo');
    });
    await act(async () => {
      form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    });
    expect(createSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'français',
    );

    // Envoi réussi avec uniquement le mot et la traduction française
    await act(async () => {
      setNativeInputValue(frInput, '[EXEMPLE] eau pure');
    });
    await act(async () => {
      form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    });
    await flushEffects();

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        headword: '[EXEMPLE] mbo',
        entry_type: 'word',
        category_id: null,
        source: 'communauté',
        status: 'pending',
        senses: [
          expect.objectContaining({
            position: 1,
            part_of_speech: null,
            translations: [
              {
                lang_code: 'fr',
                text: '[EXEMPLE] eau pure',
                is_primary: true,
              },
            ],
            examples: [],
          }),
        ],
      }),
    );

    // Écran de remerciement + bouton "Ajouter un autre mot"
    expect(container.textContent).toContain('Merci pour votre mot !');
    const addAnotherBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.includes('Ajouter un autre mot'),
    );
    expect(addAnotherBtn).toBeDefined();

    // Cliquer "Ajouter un autre mot" réaffiche le formulaire vide sans rechargement
    await act(async () => {
      addAnotherBtn?.click();
    });
    await flushEffects();

    const nextHeadword = container.querySelector(
      '#contrib-headword',
    ) as HTMLInputElement;
    const nextFr = container.querySelector('#contrib-tr-fr') as HTMLInputElement;
    expect(nextHeadword.value).toBe('');
    expect(nextFr.value).toBe('');
  });

  it('affiche le sélecteur de langue uniquement quand plusieurs langues sont actives', async () => {
    const fakeRepo: LexiconRepository = {
      mode: 'local-preview',
      listLanguages: async () => [
        {
          id: 'lang-1',
          code: 'l1',
          name: 'Langue A',
          native_name: 'Langue A',
          country: 'CM',
          region: 'Littoral',
          description: '',
          special_chars: ['ɛ'],
          search_folding: {},
          license: 'CC BY-SA 4.0',
          status: 'active',
        },
        {
          id: 'lang-2',
          code: 'l2',
          name: 'Langue B',
          native_name: 'Langue B',
          country: 'CM',
          region: 'Centre',
          description: '',
          special_chars: ['ɔ'],
          search_folding: {},
          license: 'CC BY-SA 4.0',
          status: 'active',
        },
      ],
      listCategories: async () => [],
      listManageableLanguages: async () => [],
      createLanguage: async () => {
        throw new Error('not used');
      },
      updateLanguage: async () => {
        throw new Error('not used');
      },
      createCategory: async () => {
        throw new Error('not used');
      },
      updateCategory: async () => {
        throw new Error('not used');
      },
      deleteCategory: async () => {
        throw new Error('not used');
      },
      countCategoryEntries: async () => 0,
      listLanguagePrompts: async () => [],
      importLanguagePrompts: async () => [],
      deleteLanguagePrompt: async () => {
        throw new Error('not used');
      },
      listPromptAnswerCounts: async () => ({}),
      listUserAnsweredPromptIds: async () => [],
      countUserEntriesToday: async () => 0,
      listLanguageMembers: async () => [],
      addLanguageMemberByEmail: async () => {
        throw new Error('not used');
      },
      updateLanguageMemberRole: async () => {
        throw new Error('not used');
      },
      removeLanguageMember: async () => {
        throw new Error('not used');
      },
      searchEntries: async () => [],
      getEntryById: async () => null,
      createEntry: async () => {
        throw new Error('not used');
      },
      deleteEntry: async () => {
        throw new Error('not used');
      },
      attachAudio: async () => {
        throw new Error('not used');
      },
      moderateEntry: async () => {
        throw new Error('not used');
      },
      moderateAudio: async () => {
        throw new Error('not used');
      },
      transcribeEntry: async () => {
        throw new Error('not used');
      },
      getAdminStats: async () => {
        throw new Error('not used');
      },
    };
    vi.spyOn(lexiconModule, 'getLexiconRepository').mockReturnValue(fakeRepo);

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter>
              <ContributorHarness />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.textContent).toContain('Langue : Langue A');
    expect(container.textContent).toContain('Le mot en Langue A');
    expect(container.querySelector('#contrib-lang')).toBeNull();

    const toggleBtn = container.querySelector(
      '#contrib-lang-toggle',
    ) as HTMLButtonElement | null;
    expect(toggleBtn).not.toBeNull();
    expect(toggleBtn?.textContent).toContain('Changer');

    await act(async () => {
      toggleBtn?.click();
    });

    const langSelect = container.querySelector(
      '#contrib-lang',
    ) as HTMLSelectElement | null;
    expect(langSelect).not.toBeNull();
    expect(langSelect?.options.length).toBe(2);
  });

  it('permet un envoi vocal sans mot écrit (headword null, needsTranscription true) et affiche le message VO1', async () => {
    const repo = lexiconModule.getLexiconRepository();
    const createSpy = vi.spyOn(repo, 'createEntry');
    const attachSpy = vi.spyOn(repo, 'attachAudio');

    const fakeTrack = {stop: vi.fn()};
    const fakeStream = {getTracks: () => [fakeTrack]};
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(fakeStream),
      },
    });

    class FakeMediaRecorder {
      static isTypeSupported = () => true;
      state = 'inactive';
      ondataavailable: ((ev: {data: Blob}) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({
          data: new Blob(['voice-bytes'], {type: 'audio/webm'}),
        });
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-audio');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter>
              <ContributorHarness />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    // 1. Démarrer puis arrêter l'enregistrement vocal
    const recordBtn = container.querySelector(
      '[data-testid="voice-record-circle-btn"]',
    ) as HTMLButtonElement;
    await act(async () => {
      recordBtn.click();
    });
    await flushEffects();

    const stopBtn = container.querySelector(
      '[data-testid="voice-stop-circle-btn"]',
    ) as HTMLButtonElement;
    expect(stopBtn).not.toBeNull();
    await act(async () => {
      stopBtn.click();
    });
    await flushEffects();

    // 2. Cocher le consentement et remplir uniquement le sens en français
    const consentCheckbox = container.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    expect(consentCheckbox).not.toBeNull();
    await act(async () => {
      consentCheckbox.click();
    });
    const frInput = container.querySelector(
      '#contrib-tr-fr',
    ) as HTMLInputElement;
    await act(async () => {
      setNativeInputValue(frInput, '[EXEMPLE] bonjour vocal');
    });
    await flushEffects();

    // 3. Envoyer sans remplir le mot écrit
    const form = container.querySelector('form') as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    });
    await flushEffects();

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        headword: null,
        needsTranscription: true,
        status: 'pending',
      }),
    );
    expect(attachSpy).toHaveBeenCalledTimes(1);
    const createdEntry = await createSpy.mock.results[0]?.value;
    expect(attachSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        entry_id: createdEntry.id,
        consent_given: true,
      }),
    );

    expect(container.textContent).toContain(
      "Merci ! Ton mot est enregistré, l'équipe l'écrira avant de le publier.",
    );

    vi.unstubAllGlobals();
  });

  it("supprime l'entrée créée si l'envoi audio échoue afin de ne laisser aucune entrée vocale sans audio", async () => {
    const repo = lexiconModule.getLexiconRepository();
    const createSpy = vi.spyOn(repo, 'createEntry');
    const attachSpy = vi
      .spyOn(repo, 'attachAudio')
      .mockRejectedValue(new Error('Échec /api/audio/upload simulé'));
    const deleteSpy = vi.spyOn(repo, 'deleteEntry');

    const fakeTrack = {stop: vi.fn()};
    const fakeStream = {getTracks: () => [fakeTrack]};
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(fakeStream),
      },
    });

    class FakeMediaRecorder {
      static isTypeSupported = () => true;
      state = 'inactive';
      ondataavailable: ((ev: {data: Blob}) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({
          data: new Blob(['voice-bytes'], {type: 'audio/webm'}),
        });
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-audio');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter>
              <ContributorHarness />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const recordBtn = container.querySelector(
      '[data-testid="voice-record-circle-btn"]',
    ) as HTMLButtonElement;
    await act(async () => {
      recordBtn.click();
    });
    await flushEffects();

    const stopBtn = container.querySelector(
      '[data-testid="voice-stop-circle-btn"]',
    ) as HTMLButtonElement;
    await act(async () => {
      stopBtn.click();
    });
    await flushEffects();

    const consentCheckbox = container.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    await act(async () => {
      consentCheckbox.click();
    });
    const frInput = container.querySelector(
      '#contrib-tr-fr',
    ) as HTMLInputElement;
    await act(async () => {
      setNativeInputValue(frInput, '[EXEMPLE] mot sans audio');
    });
    await flushEffects();

    const form = container.querySelector('form') as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    });
    await flushEffects();

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(attachSpy).toHaveBeenCalledTimes(1);
    const createdEntry = await createSpy.mock.results[0]?.value;
    expect(deleteSpy).toHaveBeenCalledWith(createdEntry.id);
    expect(await repo.getEntryById(createdEntry.id)).toBeNull();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Échec /api/audio/upload simulé',
    );
    expect(container.textContent).not.toContain(
      "Merci ! Ton mot est enregistré, l'équipe l'écrira avant de le publier.",
    );

    vi.unstubAllGlobals();
  });
});
