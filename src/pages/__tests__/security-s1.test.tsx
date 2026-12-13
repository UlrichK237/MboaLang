import fs from 'node:fs';
import path from 'node:path';
import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter, Route, Routes, useLocation} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import App from '@/src/App';
import {LayoutShell} from '@/src/components/LayoutShell';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import {
  getLexiconRepository,
  resetLocalPreviewRepositoryForTest,
} from '@/src/lib/lexicon';
import {
  isLocalPreviewAllowed,
  isMissingProductionConfig,
} from '@/src/lib/lexicon/config';
import {LocalPreviewRepository} from '@/src/lib/lexicon/local-preview-repository';
import type {GlobalRole} from '@/src/lib/lexicon/types';
import {AdminPage} from '@/src/pages/AdminPage';
import {ModerationPage} from '@/src/pages/ModerationPage';
import {TypoTestPage} from '@/src/pages/TypoTestPage';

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

describe('Jalon S1 · Audit de sécurité et contrôle des accès', () => {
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

  it('S1.a & S1.e (SQL) : définit les migrations reviews/entries et couvre les cas RLS dans scripts/test-rls.sql', () => {
    const reviewsMigration = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'supabase/migrations/202612140001_fix_reviews_policy.sql',
      ),
      'utf8',
    );
    expect(reviewsMigration).toContain('DROP POLICY IF EXISTS "reviews_staff_all"');
    expect(reviewsMigration).toContain('CREATE POLICY "reviews_staff_read"');
    expect(reviewsMigration).toContain('CREATE POLICY "reviews_staff_insert"');
    expect(reviewsMigration).toContain('reviewer_id = auth.uid()');

    const draftEntriesMigration = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'supabase/migrations/202612140002_draft_language_entries_policy.sql',
      ),
      'utf8',
    );
    expect(draftEntriesMigration).toContain(
      'DROP POLICY IF EXISTS "entries_insert_contributor"',
    );
    expect(draftEntriesMigration).toContain(
      'CREATE POLICY "entries_insert_contributor"',
    );
    expect(draftEntriesMigration).toContain("l.status = 'active'");

    const testRlsSql = fs.readFileSync(
      path.resolve(process.cwd(), 'scripts/test-rls.sql'),
      'utf8',
    );
    expect(testRlsSql).toContain('test-contrib-4@mboalang.invalid');
    expect(testRlsSql).toContain('OK [14/15]');
    expect(testRlsSql).toContain('OK [15/15]');
    expect(testRlsSql).toContain('entries_insert_contributor');
  });

  it("S1.b : affiche la page d'erreur de configuration si la production manque de configuration Supabase", async () => {
    expect(isMissingProductionConfig(true)).toBe(true);
    expect(isLocalPreviewAllowed(true)).toBe(false);
    expect(isMissingProductionConfig(false)).toBe(false);

    await act(async () => {
      root.render(<App missingProdConfig={true} />);
    });
    await flushEffects();

    const errorPage = container.querySelector(
      '[data-testid="production-config-error"]',
    );
    expect(errorPage).not.toBeNull();
    expect(errorPage?.textContent).toContain(
      "Le site n'est pas correctement configuré",
    );
    expect(container.textContent).not.toContain('Choisis une langue');
  });

  it('S1.d : retire /typo-test du pied de page public et restreint /typo-test aux administrateurs uniquement', async () => {
    // 1. Pied de page : aucun lien /typo-test même pour admin
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/']}>
              <RoleHarness role="admin">
                <LayoutShell theme="light" onToggleTheme={() => undefined}>
                  <div>Contenu</div>
                </LayoutShell>
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const footer = container.querySelector('footer');
    expect(footer?.querySelector('a[href="/typo-test"]')).toBeNull();

    // 2. Visiteur redirigé vers /connexion?redirect=%2Ftypo-test
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider key="auth-visitor">
            <MemoryRouter key="router-visitor" initialEntries={['/typo-test']}>
              <RoleHarness role="visitor">
                <Routes>
                  <Route
                    path="/typo-test"
                    element={
                      <TypoTestPage theme="light" onToggleTheme={() => undefined} />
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
      '/connexion?redirect=%2Ftypo-test',
    );

    // 3. Contributeur et Modérateur bloqués sur /typo-test
    for (const role of ['contributor', 'moderator'] as const) {
      await act(async () => {
        root.render(
          <I18nProvider>
            <AuthProvider key={`auth-${role}`}>
              <MemoryRouter
                key={`router-${role}`}
                initialEntries={['/typo-test']}
              >
                <RoleHarness role={role}>
                  <TypoTestPage theme="light" onToggleTheme={() => undefined} />
                </RoleHarness>
              </MemoryRouter>
            </AuthProvider>
          </I18nProvider>,
        );
      });
      await flushEffects();
      expect(
        container.querySelector('[data-testid="typo-test-forbidden"]'),
      ).not.toBeNull();
      expect(container.textContent).toContain(
        'Accès réservé aux administrateurs',
      );
    }

    // 4. Modérateur sur /admin ne voit pas la carte /typo-test
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider key="auth-mod-admin">
            <MemoryRouter key="router-mod-admin" initialEntries={['/admin']}>
              <RoleHarness role="moderator">
                <AdminPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();
    expect(container.querySelector('a[href="/typo-test"]')).toBeNull();

    // 5. Administrateur accède à /typo-test
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider key="auth-admin-typo">
            <MemoryRouter
              key="router-admin-typo"
              initialEntries={['/typo-test']}
            >
              <RoleHarness role="admin">
                <TypoTestPage theme="light" onToggleTheme={() => undefined} />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();
    expect(
      container.querySelector('[data-testid="typo-test-forbidden"]'),
    ).toBeNull();
    expect(container.querySelector('#typo-sandbox')).not.toBeNull();
  });

  it("S1.e : empêche la validation directe d'entrées sur langue en brouillon par un non-admin, affiche le compteur dans AdminPage et permet de relire via /moderation?lang=...", async () => {
    const isolatedRepo = new LocalPreviewRepository();
    isolatedRepo.setPreviewActor({
      userId: 'local-preview-moderator',
      globalRole: 'moderator',
      displayName: 'Modérateur [EXEMPLE]',
    });
    const draftLang = await isolatedRepo.createLanguage({
      code: 'bassa-s1',
      name: '[EXEMPLE] Bassa S1',
      country: 'Cameroun',
      region: 'Littoral',
      status: 'draft',
    });

    await expect(
      isolatedRepo.createEntry({
        language_id: draftLang.id,
        headword: '[EXEMPLE] test-direct-validated',
        entry_type: 'word',
        source: 'cahier',
        status: 'validated',
        senses: [
          {
            position: 1,
            part_of_speech: 'nom',
            translations: [
              {lang_code: 'fr', text: '[EXEMPLE] interdit', is_primary: true},
            ],
            examples: [],
          },
        ],
      }),
    ).rejects.toThrow(/attente de validation/i);

    const pendingEntry = await isolatedRepo.createEntry({
      language_id: draftLang.id,
      headword: '[EXEMPLE] test-pending-draft',
      entry_type: 'word',
      source: 'cahier',
      status: 'pending',
      senses: [
        {
          position: 1,
          part_of_speech: 'nom',
          translations: [
            {lang_code: 'fr', text: '[EXEMPLE] en attente', is_primary: true},
          ],
          examples: [],
        },
      ],
    });
    expect(pendingEntry.status).toBe('pending');

    // Flux complet sur le dépôt actif pour AdminPage + ModerationPage
    const sharedRepo = getLexiconRepository();
    const uiDraftLang = await sharedRepo.createLanguage({
      code: 'duala-s1',
      name: '[EXEMPLE] Duala S1',
      country: 'Cameroun',
      region: 'Littoral',
      status: 'draft',
    });
    await sharedRepo.createEntry({
      language_id: uiDraftLang.id,
      headword: '[EXEMPLE] mot-brouillon-s1',
      entry_type: 'word',
      source: 'communauté',
      status: 'pending',
      senses: [
        {
          position: 1,
          part_of_speech: 'nom',
          translations: [
            {lang_code: 'fr', text: '[EXEMPLE] traduction s1', is_primary: true},
          ],
          examples: [],
        },
      ],
    });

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

    const countEl = container.querySelector(
      `[data-testid="pending-language-entries-count-${uiDraftLang.id}"]`,
    );
    expect(countEl?.textContent).toContain('Entrées saisies : 1');
    const reviewLink = container.querySelector(
      `a[href="/moderation?lang=${encodeURIComponent(uiDraftLang.id)}"]`,
    );
    expect(reviewLink).not.toBeNull();
    expect(reviewLink?.textContent).toContain('Relire les entrées');

    // Ouverture de /moderation?lang=... affiche la file de la langue brouillon
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider key="auth-mod-lang">
            <MemoryRouter
              key="router-mod-lang"
              initialEntries={[
                `/moderation?lang=${encodeURIComponent(uiDraftLang.id)}`,
              ]}
            >
              <RoleHarness role="admin">
                <ModerationPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const selectEl = container.querySelector('#mod-lang') as HTMLSelectElement;
    expect(selectEl?.value).toBe(uiDraftLang.id);
    expect(container.textContent).toContain('[EXEMPLE] mot-brouillon-s1');
  });
});
