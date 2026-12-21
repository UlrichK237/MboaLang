import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {AudioRecorderPanel} from '@/src/components/AudioRecorderPanel';
import {SpecialCharBar} from '@/src/components/SpecialCharBar';
import {AuthProvider} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import {en} from '@/src/i18n/en';
import {fr} from '@/src/i18n/fr';
import {AboutPage} from '@/src/pages/AboutPage';
import {AuthPage} from '@/src/pages/AuthPage';
import {BulkImportPage} from '@/src/pages/BulkImportPage';
import {ContributePage} from '@/src/pages/ContributePage';
import {DictionaryPage} from '@/src/pages/DictionaryPage';
import {EntryDetailPage} from '@/src/pages/EntryDetailPage';
import {HomePage} from '@/src/pages/HomePage';
import {LegalPage} from '@/src/pages/LegalPage';
import {MyAccountPage} from '@/src/pages/MyAccountPage';
import {NotFoundPage} from '@/src/pages/NotFoundPage';
import {ResetPasswordPage} from '@/src/pages/ResetPasswordPage';
import {SayItPage} from '@/src/pages/SayItPage';

const FORBIDDEN_TECHNICAL_TERMS: Array<{label: string; pattern: RegExp}> = [
  {label: 'VITE_*', pattern: /\bVITE_[A-Z0-9_]*/},
  {label: 'RLS', pattern: /\bRLS\b/i},
  {label: 'Supabase', pattern: /\bSupabase\b/i},
  {label: 'pending', pattern: /\bpending\b/i},
  {label: 'NFC', pattern: /\bNFC\b/},
  {label: 'consent_at', pattern: /\bconsent_at\b/i},
  {label: 'consent_version', pattern: /\bconsent_version\b/i},
  {label: 'IndexedDB', pattern: /\bIndexedDB\b/i},
  {label: 'localStorage', pattern: /\blocalStorage\b/i},
  {label: 'Opus/WebM', pattern: /Opus\/WebM|\bOpus\b|\bWebM\b/i},
  {label: 'Champ actif', pattern: /Champ actif/i},
  {label: 'Unicode', pattern: /\bUnicode\b/i},
];

function collectDictionaryStrings(
  obj: unknown,
  prefix = '',
): Array<{path: string; value: string}> {
  const results: Array<{path: string; value: string}> = [];
  if (typeof obj === 'string') {
    results.push({path: prefix, value: obj});
  } else if (typeof obj === 'function') {
    const sample = (obj as (arg: string) => string)('Duala');
    if (typeof sample === 'string') {
      results.push({path: `${prefix}()`, value: sample});
    }
  } else if (obj && typeof obj === 'object') {
    for (const [key, val] of Object.entries(obj)) {
      const nextPath = prefix ? `${prefix}.${key}` : key;
      results.push(...collectDictionaryStrings(val, nextPath));
    }
  }
  return results;
}

function findForbiddenMatches(text: string): string[] {
  return FORBIDDEN_TECHNICAL_TERMS.filter((item) => item.pattern.test(text)).map(
    (item) => item.label,
  );
}

async function flushEffects() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
}

describe('Jalon T1 · Absence de vocabulaire technique sur les écrans publics et dictionnaires i18n', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as typeof globalThis & {IS_REACT_ACT_ENVIRONMENT?: boolean}
    ).IS_REACT_ACT_ENVIRONMENT = true;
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
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('ne contient aucun mot technique interdit dans src/i18n/fr.ts et src/i18n/en.ts', () => {
    const frEntries = collectDictionaryStrings(fr, 'fr');
    const enEntries = collectDictionaryStrings(en, 'en');

    const violations: string[] = [];
    for (const entry of [...frEntries, ...enEntries]) {
      const hits = findForbiddenMatches(entry.value);
      if (hits.length > 0) {
        violations.push(`${entry.path} -> [${hits.join(', ')}]: "${entry.value}"`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('ne contient aucun mot technique interdit dans le texte visible des pages et composants publics', async () => {
    const publicScreens: Array<{name: string; node: React.ReactNode}> = [
      {
        name: 'HomePage',
        node: (
          <MemoryRouter initialEntries={['/']}>
            <HomePage />
          </MemoryRouter>
        ),
      },
      {
        name: 'DictionaryPage',
        node: (
          <MemoryRouter initialEntries={['/dictionnaire']}>
            <DictionaryPage />
          </MemoryRouter>
        ),
      },
      {
        name: 'EntryDetailPage',
        node: (
          <MemoryRouter initialEntries={['/entry/entry-exemple-1']}>
            <Routes>
              <Route path="/entry/:id" element={<EntryDetailPage />} />
            </Routes>
          </MemoryRouter>
        ),
      },
      {
        name: 'ContributePage',
        node: (
          <MemoryRouter initialEntries={['/contribuer']}>
            <ContributePage />
          </MemoryRouter>
        ),
      },
      {
        name: 'SayItPage',
        node: (
          <MemoryRouter initialEntries={['/dis-le']}>
            <SayItPage />
          </MemoryRouter>
        ),
      },
      {
        name: 'AboutPage',
        node: (
          <MemoryRouter initialEntries={['/a-propos']}>
            <AboutPage />
          </MemoryRouter>
        ),
      },
      {
        name: 'LegalPage',
        node: (
          <MemoryRouter initialEntries={['/legal']}>
            <LegalPage />
          </MemoryRouter>
        ),
      },
      {
        name: 'MyAccountPage',
        node: (
          <MemoryRouter initialEntries={['/mon-compte']}>
            <MyAccountPage />
          </MemoryRouter>
        ),
      },
      {
        name: 'AuthPage',
        node: (
          <MemoryRouter initialEntries={['/connexion']}>
            <AuthPage />
          </MemoryRouter>
        ),
      },
      {
        name: 'ResetPasswordPage',
        node: (
          <MemoryRouter initialEntries={['/connexion/nouveau-mot-de-passe']}>
            <ResetPasswordPage />
          </MemoryRouter>
        ),
      },
      {
        name: 'NotFoundPage',
        node: (
          <MemoryRouter initialEntries={['/inexistant']}>
            <NotFoundPage />
          </MemoryRouter>
        ),
      },
      {
        name: 'SpecialCharBar',
        node: (
          <SpecialCharBar
            characters={['ɛ', 'ɔ', '\u0301']}
            onInsert={() => {}}
          />
        ),
      },
      {
        name: 'AudioRecorderPanel',
        node: <AudioRecorderPanel value={null} onChange={() => {}} />,
      },
    ];

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    for (const screen of publicScreens) {
      await act(async () => {
        root.render(
          <I18nProvider>
            <AuthProvider>{screen.node}</AuthProvider>
          </I18nProvider>,
        );
      });
      await flushEffects();

      const text = container.textContent ?? '';
      const hits = findForbiddenMatches(text);
      expect(
        hits,
        `Mots techniques détectés sur ${screen.name} : ${hits.join(', ')}`,
      ).toEqual([]);
    }

    warnSpy.mockRestore();
  });

  it('masque les blocs contact/responsable manquants sur AboutPage et LegalPage et émet console.warn', async () => {
    vi.stubEnv('VITE_CONTACT_EMAIL', '');
    vi.stubEnv('VITE_LEGAL_CONTROLLER_NAME', '');
    vi.stubEnv('VITE_LEGAL_CONTROLLER_ADDRESS', '');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/a-propos']}>
              <AboutPage />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const aboutText = container.textContent ?? '';
    expect(aboutText).not.toContain('VITE_CONTACT_EMAIL');
    expect(aboutText).not.toContain('Adresse de contact non configurée');
    expect(container.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(warnSpy).toHaveBeenCalled();

    warnSpy.mockClear();

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/legal']}>
              <LegalPage />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const legalText = container.textContent ?? '';
    expect(legalText).not.toContain('VITE_');
    expect(legalText).not.toContain('Responsable et contact');
    expect(warnSpy).toHaveBeenCalled();
  });

  it('affiche les libellés simplifiés sur BulkImportPage sans mentions techniques', async () => {
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/import']}>
              <BulkImportPage />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const text = container.textContent ?? '';
    expect(text).toContain('En attente de validation');
    expect(text).toContain('Publié');
    expect(text).not.toContain('(pending)');
    expect(text).not.toContain('(validated)');
    expect(findForbiddenMatches(text)).toEqual([]);
  });
});
