import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {PromptManager} from '@/src/components/admin/PromptManager';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import {parseAndValidatePromptsCsv} from '@/src/lib/import/prompts';
import * as lexiconModule from '@/src/lib/lexicon';
import {LocalPreviewRepository} from '@/src/lib/lexicon/local-preview-repository';
import {
  buildPromptsCsvExport,
  sortPromptsByNeed,
} from '@/src/lib/lexicon/say-it-progress';
import type {GlobalRole} from '@/src/lib/lexicon/types';
import {clearMemoryOutboxForTests} from '@/src/lib/offline/outbox';
import {ContributePage} from '@/src/pages/ContributePage';
import {HomePage} from '@/src/pages/HomePage';
import {SayItPage} from '@/src/pages/SayItPage';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

class FakeMediaRecorder {
  static isTypeSupported(mime: string) {
    return mime.startsWith('audio/webm');
  }
  mimeType = 'audio/webm';
  state: 'inactive' | 'recording' = 'inactive';
  ondataavailable: ((e: {data: Blob}) => void) | null = null;
  onstop: (() => void) | null = null;

  start() {
    this.state = 'recording';
  }

  stop() {
    this.state = 'inactive';
    const blob = new Blob([new Uint8Array(64)], {type: 'audio/webm'});
    this.ondataavailable?.({data: blob});
    this.onstop?.();
  }
}

function stubFakeRecorder() {
  Object.defineProperty(globalThis.navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn().mockResolvedValue({
        getTracks: () => [{stop: vi.fn()}],
      }),
    },
  });
  Object.defineProperty(globalThis, 'MediaRecorder', {
    configurable: true,
    value: FakeMediaRecorder,
  });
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
    await new Promise((resolve) => setTimeout(resolve, 45));
  });
}

describe('Mode guidé Dis-le amélioré (prompt_id, mémoire, répartition, thèmes, stats admin)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    window.localStorage.clear();
    await clearMemoryOutboxForTests();
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
    lexiconModule.resetLocalPreviewRepositoryForTest();
    const repo = lexiconModule.getLexiconRepository() as LocalPreviewRepository;
    // Démarrer sans entrées pré-existantes pour des comptages déterministes
    const existing = await repo.searchEntries({
      languageId: 'lang-exemple-1',
      includeNonValidated: true,
    });
    for (const entry of existing) {
      await repo.deleteEntry(entry.id);
    }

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

  it('trie les invites en privilégiant les moins répondues (entrées rejetées exclues) puis par position', async () => {
    const repo = lexiconModule.getLexiconRepository() as LocalPreviewRepository;
    const prompts = await repo.importLanguagePrompts('lang-exemple-1', [
      {
        language_id: 'lang-exemple-1',
        text_fr: 'Prompt A (populaire)',
        category_id: 'cat-exemple-1',
        position: 1,
      },
      {
        language_id: 'lang-exemple-1',
        text_fr: 'Prompt B (aucune réponse valide)',
        category_id: 'cat-exemple-1',
        position: 2,
      },
      {
        language_id: 'lang-exemple-1',
        text_fr: 'Prompt C (1 réponse)',
        category_id: 'cat-exemple-1',
        position: 3,
      },
    ]);

    const [pA, pB, pC] = prompts;
    // 2 réponses valides/pending sur A
    await repo.createEntry({
      language_id: 'lang-exemple-1',
      headword: null,
      needsTranscription: true,
      entry_type: 'word',
      source: 'communauté',
      status: 'pending',
      prompt_id: pA.id,
      senses: [
        {position: 1, translations: [{lang_code: 'fr', text: 'A1', is_primary: true}]},
      ],
    });
    await repo.createEntry({
      language_id: 'lang-exemple-1',
      headword: null,
      needsTranscription: true,
      entry_type: 'word',
      source: 'communauté',
      status: 'pending',
      prompt_id: pA.id,
      senses: [
        {position: 1, translations: [{lang_code: 'fr', text: 'A2', is_primary: true}]},
      ],
    });
    // 1 réponse rejetée sur B (ne doit PAS être comptée)
    await repo.createEntry({
      language_id: 'lang-exemple-1',
      headword: null,
      needsTranscription: true,
      entry_type: 'word',
      source: 'communauté',
      status: 'rejected',
      prompt_id: pB.id,
      senses: [
        {position: 1, translations: [{lang_code: 'fr', text: 'B-rej', is_primary: true}]},
      ],
    });
    // 1 réponse pending sur C
    await repo.createEntry({
      language_id: 'lang-exemple-1',
      headword: null,
      needsTranscription: true,
      entry_type: 'word',
      source: 'communauté',
      status: 'pending',
      prompt_id: pC.id,
      senses: [
        {position: 1, translations: [{lang_code: 'fr', text: 'C1', is_primary: true}]},
      ],
    });

    const counts = await repo.listPromptAnswerCounts('lang-exemple-1');
    expect(counts[pA.id]).toBe(2);
    expect(counts[pB.id] ?? 0).toBe(0);
    expect(counts[pC.id]).toBe(1);

    const ordered = sortPromptsByNeed(prompts, counts);
    expect(ordered.map((p) => p.id)).toEqual([pB.id, pC.id, pA.id]);
  });

  it('ne repropose jamais une invite déjà répondue ou passée après rechargement', async () => {
    const repo = lexiconModule.getLexiconRepository() as LocalPreviewRepository;
    const prompts = await repo.importLanguagePrompts('lang-exemple-1', [
      {
        language_id: 'lang-exemple-1',
        text_fr: 'Invite à passer',
        category_id: 'cat-exemple-1',
        position: 1,
      },
      {
        language_id: 'lang-exemple-1',
        text_fr: 'Invite à enregistrer',
        category_id: 'cat-exemple-1',
        position: 2,
      },
      {
        language_id: 'lang-exemple-1',
        text_fr: 'Invite restante',
        category_id: 'cat-exemple-1',
        position: 3,
      },
    ]);

    stubFakeRecorder();

    // Session 1 : passer la 1ère invite et répondre à la 2e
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

    expect(
      container.querySelector('[data-testid="sayit-prompt-fr"]')?.textContent,
    ).toBe('Invite à passer');

    await act(async () => {
      (
        container.querySelector(
          '[data-testid="sayit-skip-btn"]',
        ) as HTMLButtonElement
      ).click();
    });
    await flushEffects();

    expect(
      container.querySelector('[data-testid="sayit-prompt-fr"]')?.textContent,
    ).toBe('Invite à enregistrer');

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

    // Bandeau quotidien visible avec 1 mot enregistré aujourd'hui
    expect(
      container.querySelector('[data-testid="sayit-today-banner"]')?.textContent,
    ).toContain("1 mot enregistré aujourd'hui");

    // Rechargement simulé : démontage puis remontage
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);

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

    // Vérifier qu'il ne reste qu'une seule invite sur 3 dans le thème
    expect(container.textContent).toContain('1 mot restant');
    expect(container.textContent).toContain('2 / 3');

    await act(async () => {
      (
        container.querySelector(
          '[data-testid="sayit-start-btn"]',
        ) as HTMLButtonElement
      ).click();
    });
    await flushEffects();

    expect(
      container.querySelector('[data-testid="sayit-prompt-fr"]')?.textContent,
    ).toBe('Invite restante');
    expect(prompts).toHaveLength(3);
  });

  it('filtre par thème, permet de changer de thème et de passer au thème suivant', async () => {
    const repo = lexiconModule.getLexiconRepository() as LocalPreviewRepository;
    const cat2 = await repo.createCategory({
      language_id: 'lang-exemple-1',
      name_fr: 'Salutations',
      name_en: 'Greetings',
      slug: 'salutations',
    });
    await repo.importLanguagePrompts('lang-exemple-1', [
      {
        language_id: 'lang-exemple-1',
        text_fr: 'Mot du thème 1',
        category_id: 'cat-exemple-1',
        position: 1,
      },
      {
        language_id: 'lang-exemple-1',
        text_fr: 'Bonjour du thème Salutations',
        category_id: cat2.id,
        position: 2,
      },
    ]);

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

    // Sélectionner explicitement le thème Salutations
    const salutCard = container.querySelector(
      `[data-testid="sayit-theme-card-${cat2.id}"]`,
    ) as HTMLButtonElement;
    expect(salutCard).not.toBeNull();
    await act(async () => {
      salutCard.click();
    });
    await flushEffects();

    expect(
      container.querySelector('[data-testid="sayit-active-theme-name"]')
        ?.textContent,
    ).toBe('Salutations');
    expect(
      container.querySelector('[data-testid="sayit-prompt-fr"]')?.textContent,
    ).toBe('Bonjour du thème Salutations');

    // Le bouton "Changer de thème" ramène à l'écran des thèmes
    const changeThemeBtn = container.querySelector(
      '[data-testid="sayit-change-theme-btn"]',
    ) as HTMLButtonElement;
    expect(changeThemeBtn).not.toBeNull();
    await act(async () => {
      changeThemeBtn.click();
    });
    await flushEffects();
    expect(
      container.querySelector('[data-testid="sayit-theme-picker"]'),
    ).not.toBeNull();

    // Terminer Salutations propose "Passer au thème suivant"
    await act(async () => {
      (
        container.querySelector(
          `[data-testid="sayit-theme-card-${cat2.id}"]`,
        ) as HTMLButtonElement
      ).click();
    });
    await flushEffects();
    await act(async () => {
      (
        container.querySelector(
          '[data-testid="sayit-skip-btn"]',
        ) as HTMLButtonElement
      ).click();
    });
    await flushEffects();

    expect(container.textContent).toContain('Bravo ! Thème « Salutations » terminé');
    const nextThemeBtn = container.querySelector(
      '[data-testid="sayit-next-theme-btn"]',
    ) as HTMLButtonElement;
    expect(nextThemeBtn).not.toBeNull();
    await act(async () => {
      nextThemeBtn.click();
    });
    await flushEffects();

    expect(
      container.querySelector('[data-testid="sayit-prompt-fr"]')?.textContent,
    ).toBe('Mot du thème 1');
  });

  it('affiche les stats par thème et exporte un CSV ré-importable dans PromptManager', async () => {
    const repo = lexiconModule.getLexiconRepository() as LocalPreviewRepository;
    const [lang] = await repo.listLanguages();
    const cats = await repo.listCategories(lang.id);
    const imported = await repo.importLanguagePrompts(lang.id, [
      {
        language_id: lang.id,
        text_fr: 'Eau fraîche',
        text_en: 'Fresh water',
        category_id: cats[0].id,
        position: 1,
      },
      {
        language_id: lang.id,
        text_fr: 'Arbre grand',
        text_en: 'Tall tree',
        category_id: cats[0].id,
        position: 2,
      },
    ]);
    await repo.createEntry({
      language_id: lang.id,
      headword: null,
      needsTranscription: true,
      entry_type: 'word',
      source: 'communauté',
      status: 'pending',
      prompt_id: imported[0].id,
      senses: [
        {position: 1, translations: [{lang_code: 'fr', text: 'Eau', is_primary: true}]},
      ],
    });

    const csv = buildPromptsCsvExport(imported, cats);
    const reparsed = parseAndValidatePromptsCsv({
      rawCsv: csv,
      languageId: lang.id,
      categories: cats,
      rejectExampleMarkers: false,
    });
    expect(reparsed.validCount).toBe(2);
    expect(reparsed.rejectedCount).toBe(0);
    expect(reparsed.validRows[0]?.text_fr).toBe('Eau fraîche');
    expect(reparsed.validRows[0]?.category_id).toBe(cats[0].id);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <PromptManager repo={repo} language={lang} />
        </MemoryRouter>,
      );
    });
    await flushEffects();

    const statsBlock = container.querySelector('[data-testid="prompt-theme-stats"]');
    expect(statsBlock?.textContent).toContain('2 invite(s) · 1 réponse(s)');
    expect(
      container.querySelector('[data-testid="prompt-export-csv-btn"]'),
    ).not.toBeNull();
  });

  it("met en avant le lien vers /dis-le sur l'accueil et sur /contribuer", async () => {
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/']}>
              <HomePage />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const homeCta = container.querySelector(
      '[data-testid="home-sayit-cta"]',
    ) as HTMLAnchorElement;
    expect(homeCta).not.toBeNull();
    expect(homeCta.getAttribute('href')).toBe('/dis-le');
    expect(homeCta.textContent).toContain("Pas d'idée ? Laisse-toi guider");

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/contribuer']}>
              <ContributePage />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const contribCta = container.querySelector(
      '[data-testid="contribute-sayit-cta"]',
    ) as HTMLAnchorElement;
    expect(contribCta).not.toBeNull();
    expect(contribCta.getAttribute('href')).toBe('/dis-le');
    expect(contribCta.textContent).toContain("Pas d'idée ? Laisse-toi guider");
  });
});
