import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter, Route, Routes, useLocation} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import * as lexiconModule from '@/src/lib/lexicon';
import {
  CURRENT_LANGUAGE_STORAGE_KEY,
  getStoredCurrentLanguageId,
  setStoredCurrentLanguageId,
} from '@/src/lib/lexicon/current-language';
import type {LexiconRepository} from '@/src/lib/lexicon/repository';
import type {Entry, Language} from '@/src/lib/lexicon/types';
import {clearMemoryOutboxForTests} from '@/src/lib/offline/outbox';
import {AboutPage} from '@/src/pages/AboutPage';
import {ContributePage} from '@/src/pages/ContributePage';
import {DictionaryPage} from '@/src/pages/DictionaryPage';
import {EntryDetailPage} from '@/src/pages/EntryDetailPage';
import {HomePage} from '@/src/pages/HomePage';
import {QuickEntryPage} from '@/src/pages/QuickEntryPage';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

const TWO_LANGUAGES: Language[] = [
  {
    id: 'lang-mbang',
    code: 'mbang',
    name: 'Mbang',
    native_name: 'Mbàŋ',
    country: 'CM',
    region: 'Littoral',
    description: 'Première langue',
    special_chars: ['ɛ', 'ɔ', 'ŋ'],
    search_folding: {},
    license: 'CC BY-SA 4.0',
    status: 'active',
  },
  {
    id: 'lang-duala',
    code: 'dua',
    name: 'Duala',
    native_name: 'Duálá',
    country: 'CM',
    region: 'Littoral',
    description: 'Deuxième langue',
    special_chars: ['ɓ', 'ɗ', 'ɔ'],
    search_folding: {},
    license: 'CC BY-SA 4.0',
    status: 'active',
  },
];

function makeEntry(
  id: string,
  languageId: string,
  headword: string,
  withAudio = false,
): Entry {
  return {
    id,
    language_id: languageId,
    headword,
    needsTranscription: false,
    ipa: null,
    tone_notes: null,
    entry_type: 'word',
    category_id: null,
    variant: null,
    forms: [],
    notes: null,
    source: 'communauté',
    status: 'validated',
    created_by: 'user-1',
    validated_by: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    senses: [
      {
        id: `${id}-s1`,
        entry_id: id,
        position: 1,
        part_of_speech: 'nom',
        usage_notes: null,
        translations: [
          {
            id: `${id}-t1`,
            sense_id: `${id}-s1`,
            lang_code: 'fr',
            text: '[EXEMPLE] test',
            is_primary: true,
          },
        ],
        examples: [],
      },
    ],
    audio_recordings: withAudio
      ? [
          {
            id: `${id}-a1`,
            entry_id: id,
            storage_path: 'validated/demo.webm',
            bucket_name: 'audio-validated',
            mime_type: 'audio/webm',
            duration_ms: 1400,
            file_size_bytes: 12000,
            speaker_name: 'Locuteur',
            consent_given: true,
            speaker_consent_confirmed: true,
            consent_version: 'v1',
            consent_at: '2026-12-01T00:00:00Z',
            status: 'validated',
            created_by: 'user-1',
            created_at: '2026-12-01T00:00:00Z',
            preview_url: 'blob:https://example.org/demo-audio',
          },
        ]
      : [],
  };
}

function makeFakeRepo(
  languages: Language[],
  entries: Entry[] = [],
): LexiconRepository {
  return {
    mode: 'local-preview',
    listLanguages: async () => languages,
    listCategories: async () => [],
    listManageableLanguages: async () => languages,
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
    searchEntries: async ({languageId}) =>
      entries.filter((e) => e.language_id === languageId),
    getEntryById: async (id) => entries.find((e) => e.id === id) ?? null,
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
    getAdminStats: async () => ({
      totalEntries: entries.length,
      validatedEntries: entries.length,
      pendingEntries: 0,
      rejectedEntries: 0,
      entriesWithAudio: 0,
      pendingAudioCount: 0,
      validatedAudioCount: 0,
      recentBatches: [],
      recentReviews: [],
    }),
  };
}

function RoleWrapper({
  role,
  children,
}: {
  role: 'contributor' | 'moderator';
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

function LocationSpy() {
  const loc = useLocation();
  return <div data-testid="loc">{`${loc.pathname}${loc.search}`}</div>;
}

async function flushEffects() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 35));
  });
}

describe('Jalons V3 & V4 · Langue courante, pilules et Mot du jour', () => {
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

  it('persiste la langue courante depuis HomePage / DictionaryPage et pré-remplit Contribuer et Saisie rapide', async () => {
    const fakeRepo = makeFakeRepo(TWO_LANGUAGES, [
      makeEntry('e-1', 'lang-mbang', '[EXEMPLE] mbo'),
      makeEntry('e-2', 'lang-duala', '[EXEMPLE] ndabo'),
    ]);
    vi.spyOn(lexiconModule, 'getLexiconRepository').mockReturnValue(fakeRepo);

    // 1. Cliquer une carte de langue sur l'accueil mémorise la langue et ouvre /dictionnaire?lang=...
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/']}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/dictionnaire" element={<LocationSpy />} />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const dualaCard = container.querySelector(
      '[data-testid="language-card-lang-duala"]',
    ) as HTMLAnchorElement | null;
    expect(dualaCard).not.toBeNull();
    expect(dualaCard?.textContent).toContain('Du');
    expect(dualaCard?.textContent).toContain('Duala');

    await act(async () => {
      dualaCard?.click();
    });
    await flushEffects();

    expect(getStoredCurrentLanguageId()).toBe('lang-duala');
    expect(window.localStorage.getItem(CURRENT_LANGUAGE_STORAGE_KEY)).toBe(
      'lang-duala',
    );
    expect(container.querySelector('[data-testid="loc"]')?.textContent).toBe(
      '/dictionnaire?lang=lang-duala',
    );

    // 2. Dictionnaire : pilules de filtre et persistance au clic
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter key="dict" initialEntries={['/dictionnaire']}>
              <DictionaryPage />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.querySelector('#dict-language')).toBeNull();
    const dualaPill = container.querySelector(
      '[data-testid="dict-lang-pill-lang-duala"]',
    ) as HTMLButtonElement | null;
    const mbangPill = container.querySelector(
      '[data-testid="dict-lang-pill-lang-mbang"]',
    ) as HTMLButtonElement | null;
    expect(dualaPill?.getAttribute('aria-pressed')).toBe('true');
    expect(mbangPill?.getAttribute('aria-pressed')).toBe('false');

    await act(async () => {
      mbangPill?.click();
    });
    await flushEffects();
    expect(getStoredCurrentLanguageId()).toBe('lang-mbang');

    // 3. Contribuer : pré-remplie avec lang-duala si sélectionné
    setStoredCurrentLanguageId('lang-duala');
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter>
              <RoleWrapper role="contributor">
                <ContributePage />
              </RoleWrapper>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.textContent).toContain('Langue : Duala');
    expect(container.textContent).toContain('Le mot en Duala');
    expect(container.querySelector('#contrib-lang-toggle')).not.toBeNull();

    // 4. Saisie rapide : pré-remplie avec lang-duala et barre "Langue : Duala [Changer]"
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter>
              <RoleWrapper role="moderator">
                <QuickEntryPage />
              </RoleWrapper>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.textContent).toContain('Langue : Duala');
    expect(container.querySelector('#qe-lang-toggle')).not.toBeNull();
    expect(container.querySelector('#qe-language')).toBeNull();
  });

  it('masque le sélecteur de langue sur Contribuer et Saisie rapide quand une seule langue est active', async () => {
    const singleRepo = makeFakeRepo([TWO_LANGUAGES[0]], []);
    vi.spyOn(lexiconModule, 'getLexiconRepository').mockReturnValue(singleRepo);

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter>
              <RoleWrapper role="moderator">
                <QuickEntryPage />
              </RoleWrapper>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.querySelector('#qe-lang-toggle')).toBeNull();
    expect(container.querySelector('#qe-language')).toBeNull();
  });

  it('affiche Mot du jour uniquement avec audio validé, la pilule langue avant Validé sur EntryDetailPage et #proposer sur AboutPage', async () => {
    const audioEntry = makeEntry('e-audio', 'lang-duala', '[EXEMPLE] kwedi', true);
    const repoWithAudio = makeFakeRepo(TWO_LANGUAGES, [audioEntry]);
    vi.spyOn(lexiconModule, 'getLexiconRepository').mockReturnValue(
      repoWithAudio,
    );

    // HomePage affiche Mot du jour quand un audio validé existe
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

    expect(container.textContent).toContain('Mot du jour');
    expect(container.textContent).toContain('[EXEMPLE] kwedi');
    expect(container.querySelector('audio')).not.toBeNull();

    // EntryDetailPage affiche la pilule de langue juste avant "Validé"
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter key="entry" initialEntries={['/entry/e-audio']}>
              <Routes>
                <Route path="/entry/:id" element={<EntryDetailPage />} />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const pill = container.querySelector('[data-testid="entry-language-pill"]');
    const statusLabel = container.querySelector(
      '[data-testid="entry-status-label"]',
    );
    expect(pill?.textContent).toBe('Duala');
    expect(statusLabel?.textContent).toBe('Validé');
    expect(pill?.nextElementSibling).toBe(statusLabel);

    // AboutPage contient la section #proposer
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/a-propos#proposer']}>
              <AboutPage />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.querySelector('#proposer')).not.toBeNull();
    expect(container.textContent).toContain(
      'Proposer l’ajout d’une langue du Cameroun',
    );
  });
});
