import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import {
  buildPromptCsvHeaderTemplate,
  parseAndValidatePromptsCsv,
} from '@/src/lib/import/prompts';
import * as lexiconModule from '@/src/lib/lexicon';
import type {LocalPreviewRepository} from '@/src/lib/lexicon/local-preview-repository';
import type {GlobalRole} from '@/src/lib/lexicon/types';
import {
  clearMemoryOutboxForTests,
  listOutboxItems,
} from '@/src/lib/offline/outbox';
import {AdminPage} from '@/src/pages/AdminPage';
import {SayItPage} from '@/src/pages/SayItPage';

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
  const {userId, globalRole, setPreviewRole} = useAuth();
  React.useEffect(() => {
    if (!userId || globalRole !== role) {
      setPreviewRole(role);
    }
  }, [userId, globalRole, role, setPreviewRole]);
  return <>{children}</>;
}

async function flushEffects() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
}

function stubFakeRecorder() {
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
}

describe('Jalon VO4 · Mode guidé « Dis-le en [langue] » et import CSV des invites', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    lexiconModule.resetLocalPreviewRepositoryForTest();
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
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  it("n'invente aucune invite par défaut, fournit un modèle CSV vide et vérifie les droits d'import", async () => {
    const repo =
      lexiconModule.getLexiconRepository() as LocalPreviewRepository;

    // Aucune invite par défaut : elles viennent uniquement de l'import admin/responsable
    repo.setPreviewActor({
      userId: 'local-preview-contributor',
      globalRole: 'contributor',
      displayName: 'Contributeur',
    });
    expect(await repo.listLanguagePrompts('lang-exemple-1')).toEqual([]);

    // Modèle CSV sans invite inventée (uniquement la ligne d'en-tête)
    const template = buildPromptCsvHeaderTemplate();
    expect(template.trim().split(/\r?\n/)).toHaveLength(1);
    expect(template).toContain('text_fr');

    // Un simple contributeur ne peut pas importer d'invites
    await expect(
      repo.importLanguagePrompts('lang-exemple-1', [
        {language_id: 'lang-exemple-1', text_fr: 'Bonjour', position: 1},
      ]),
    ).rejects.toThrow(/Droits insuffisants/);

    // Le parseur CSV valide NFC, catégorie et rejet [EXEMPLE] en mode production
    const categories = await repo.listCategories('lang-exemple-1');
    const summary = parseAndValidatePromptsCsv({
      rawCsv: [
        'text_fr,text_en,categorie,position',
        'Bonjour le matin,Good morning,exemple-categorie-1,1',
        ',Missing FR,,2',
        '[EXEMPLE] phrase test,,exemple-categorie-1,3',
      ].join('\n'),
      languageId: 'lang-exemple-1',
      categories,
      rejectExampleMarkers: true,
    });
    expect(summary.totalRows).toBe(3);
    expect(summary.validCount).toBe(1);
    expect(summary.rejectedCount).toBe(2);
    expect(summary.validRows[0]?.category_id).toBe('cat-exemple-1');
  });

  it('permet à un admin d’importer des invites CSV depuis AdminPage > Langues > Invites vocales', async () => {
    const repo =
      lexiconModule.getLexiconRepository() as LocalPreviewRepository;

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

    const langRow = container.querySelector(
      '[data-testid="admin-language-row-lang-exemple-1"]',
    ) as HTMLButtonElement | null;
    expect(langRow).not.toBeNull();
    await act(async () => {
      langRow?.click();
    });
    await flushEffects();

    const promptsToggle = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.includes('Invites vocales (Dis-le)'),
    );
    expect(promptsToggle).toBeDefined();
    await act(async () => {
      promptsToggle?.click();
    });
    await flushEffects();

    const fileInput = container.querySelector(
      '[data-testid="prompt-csv-file-input"]',
    ) as HTMLInputElement | null;
    expect(fileInput).not.toBeNull();

    const csvFile = {
      name: 'invites.csv',
      type: 'text/csv',
      text: async () =>
        [
          'text_fr,text_en,categorie,position',
          'Bonjour,Hello,exemple-categorie-1,1',
          'De l’eau fraîche,Fresh water,,2',
        ].join('\n'),
    } as unknown as File;

    Object.defineProperty(fileInput, 'files', {
      configurable: true,
      value: [csvFile],
    });
    await act(async () => {
      fileInput?.dispatchEvent(new Event('change', {bubbles: true}));
    });
    await flushEffects();

    expect(container.textContent).toContain('2 invite(s) prête(s)');

    const importBtn = container.querySelector(
      '[data-testid="prompt-import-submit"]',
    ) as HTMLButtonElement | null;
    expect(importBtn).not.toBeNull();
    await act(async () => {
      importBtn?.click();
    });
    await flushEffects();

    expect(container.textContent).toContain('2 invite(s) importée(s)');
    expect(
      container.querySelector('[data-testid="prompt-list"]')?.textContent,
    ).toContain('Bonjour');

    const stored = await repo.listLanguagePrompts('lang-exemple-1');
    expect(stored).toHaveLength(2);
  });

  it('permet de répondre à une invite par écrit seulement : entrée avec mot écrit, sans audio', async () => {
    const repo =
      lexiconModule.getLexiconRepository() as LocalPreviewRepository;
    repo.setPreviewActor({
      userId: 'local-preview-user',
      globalRole: 'admin',
      displayName: 'Admin',
    });
    await repo.importLanguagePrompts('lang-exemple-1', [
      {
        language_id: 'lang-exemple-1',
        text_fr: 'Bonjour tout le monde',
        text_en: null,
        category_id: 'cat-exemple-1',
        position: 1,
      },
    ]);

    const createSpy = vi.spyOn(repo, 'createEntry');
    const attachSpy = vi.spyOn(repo, 'attachAudio');

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/dis-le']}>
              <RoleHarness role="contributor">
                <SayItPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    await act(async () => {
      (
        container.querySelector(
          '[data-testid="sayit-start-btn"]',
        ) as HTMLButtonElement
      ).click();
    });
    await flushEffects();

    const nextBtn = container.querySelector(
      '[data-testid="sayit-next-btn"]',
    ) as HTMLButtonElement;
    // Sans voix ni écriture, on ne peut pas envoyer
    expect(nextBtn.disabled).toBe(true);

    const input = container.querySelector(
      '[data-testid="sayit-written-input"]',
    ) as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    await act(async () => {
      setValue.call(input, 'mot-saisi-test');
      input.dispatchEvent(new Event('input', {bubbles: true}));
    });
    await flushEffects();
    expect(nextBtn.disabled).toBe(false);

    await act(async () => {
      nextBtn.click();
    });
    await flushEffects();

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        headword: 'mot-saisi-test',
        needsTranscription: false,
        status: 'pending',
        prompt_id: expect.any(String),
      }),
    );
    expect(attachSpy).not.toHaveBeenCalled();
  });

  it('guide un contributeur sur /dis-le en vocal, passe avec Je ne sais pas et crée une entrée vocale avec Suivant', async () => {
    const repo =
      lexiconModule.getLexiconRepository() as LocalPreviewRepository;
    repo.setPreviewActor({
      userId: 'local-preview-user',
      globalRole: 'admin',
      displayName: 'Admin',
    });
    await repo.importLanguagePrompts('lang-exemple-1', [
      {
        language_id: 'lang-exemple-1',
        text_fr: 'Bonjour tout le monde',
        text_en: 'Hello everyone',
        category_id: 'cat-exemple-1',
        position: 1,
      },
      {
        language_id: 'lang-exemple-1',
        text_fr: 'Donne-moi de l’eau',
        text_en: null,
        category_id: 'cat-exemple-1',
        position: 2,
      },
    ]);

    stubFakeRecorder();
    const createSpy = vi.spyOn(repo, 'createEntry');
    const attachSpy = vi.spyOn(repo, 'attachAudio');

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/dis-le']}>
              <RoleHarness role="contributor">
                <SayItPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.textContent).toContain('Dis-le en [EXEMPLE]');
    const startBtn = container.querySelector(
      '[data-testid="sayit-start-btn"]',
    ) as HTMLButtonElement;
    expect(startBtn).not.toBeNull();
    await act(async () => {
      startBtn.click();
    });
    await flushEffects();

    expect(
      container.querySelector('[data-testid="sayit-prompt-fr"]')?.textContent,
    ).toBe('Bonjour tout le monde');

    // Un seul champ d'écriture (facultatif) est proposé à côté de la voix
    expect(
      container.querySelectorAll('[data-testid="sayit-written-input"]'),
    ).toHaveLength(1);

    // 1. Cliquer "Je ne sais pas" passe à l'invite 2 sans créer d'entrée
    const skipBtn = container.querySelector(
      '[data-testid="sayit-skip-btn"]',
    ) as HTMLButtonElement;
    await act(async () => {
      skipBtn.click();
    });
    await flushEffects();

    expect(createSpy).not.toHaveBeenCalled();
    expect(
      container.querySelector('[data-testid="sayit-prompt-fr"]')?.textContent,
    ).toBe('Donne-moi de l’eau');

    // 2. Enregistrer la voix et cocher le consentement pour l'invite 2
    const recordBtn = container.querySelector(
      '[data-testid="voice-record-circle-btn"]',
    ) as HTMLButtonElement;
    expect(recordBtn.className).toContain('min-h-[64px]');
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
    expect(consentCheckbox).not.toBeNull();
    await act(async () => {
      consentCheckbox.click();
    });
    await flushEffects();

    const nextBtn = container.querySelector(
      '[data-testid="sayit-next-btn"]',
    ) as HTMLButtonElement;
    expect(nextBtn.disabled).toBe(false);

    await act(async () => {
      nextBtn.click();
    });
    await flushEffects();

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        language_id: 'lang-exemple-1',
        headword: null,
        needsTranscription: true,
        status: 'pending',
        source: 'communauté',
        prompt_id: expect.any(String),
        senses: [
          expect.objectContaining({
            translations: [
              {
                lang_code: 'fr',
                text: 'Donne-moi de l’eau',
                is_primary: true,
              },
            ],
          }),
        ],
      }),
    );
    expect(attachSpy).toHaveBeenCalledTimes(1);
    expect(attachSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        publish_directly: false,
        consent_given: true,
      }),
    );

    expect(
      container.querySelector('[data-testid="sayit-completed"]'),
    ).not.toBeNull();
    expect(container.textContent).toContain(
      '1 réponse(s) vocale(s) enregistrée(s) et 1 passée(s)',
    );
  });

  it("supprime l'entrée créée si l'envoi audio échoue et prend en charge le hors-ligne sur /dis-le", async () => {
    const repo =
      lexiconModule.getLexiconRepository() as LocalPreviewRepository;
    repo.setPreviewActor({
      userId: 'local-preview-user',
      globalRole: 'admin',
      displayName: 'Admin',
    });
    await repo.importLanguagePrompts('lang-exemple-1', [
      {
        language_id: 'lang-exemple-1',
        text_fr: 'Soleil brillant',
        category_id: 'cat-exemple-1',
        position: 1,
      },
    ]);

    stubFakeRecorder();
    const attachSpy = vi
      .spyOn(repo, 'attachAudio')
      .mockRejectedValueOnce(new Error('Upload audio échoué VO4'));
    const deleteSpy = vi.spyOn(repo, 'deleteEntry');

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/dis-le']}>
              <RoleHarness role="contributor">
                <SayItPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const startBtn = container.querySelector(
      '[data-testid="sayit-start-btn"]',
    ) as HTMLButtonElement;
    expect(startBtn).not.toBeNull();
    await act(async () => {
      startBtn.click();
    });
    await flushEffects();

    await act(async () => {
      (
        container.querySelector(
          '[data-testid="voice-record-circle-btn"]',
        ) as HTMLButtonElement
      ).click();
    });
    await flushEffects();
    await act(async () => {
      (
        container.querySelector(
          '[data-testid="voice-stop-circle-btn"]',
        ) as HTMLButtonElement
      ).click();
    });
    await flushEffects();
    await act(async () => {
      (container.querySelector('input[type="checkbox"]') as HTMLInputElement).click();
    });
    await flushEffects();
    await act(async () => {
      (
        container.querySelector(
          '[data-testid="sayit-next-btn"]',
        ) as HTMLButtonElement
      ).click();
    });
    await flushEffects();

    expect(deleteSpy).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Upload audio échoué VO4',
    );
    expect(
      container.querySelector('[data-testid="sayit-active-prompt"]'),
    ).not.toBeNull();

    // Passage hors-ligne : la réponse vocale est mise en file d'attente
    attachSpy.mockRestore();
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    });
    await act(async () => {
      window.dispatchEvent(new Event('offline'));
    });
    await flushEffects();

    await act(async () => {
      (
        container.querySelector(
          '[data-testid="sayit-next-btn"]',
        ) as HTMLButtonElement
      ).click();
    });
    await flushEffects();

    const queued = await listOutboxItems();
    expect(queued).toHaveLength(1);
    expect(queued[0]?.status).toBe('pending');
    expect(queued[0]?.payload.headword).toBeNull();
    expect(queued[0]?.payload.needsTranscription).toBe(true);
    expect(queued[0]?.payload.category_id).toBe('cat-exemple-1');
    expect(queued[0]?.pendingAudio?.publish_directly).toBe(false);
    expect(
      container.querySelector('[data-testid="sayit-completed"]'),
    ).not.toBeNull();
  });
});
