import {lazy, Suspense} from 'react';
import {BrowserRouter, Route, Routes} from 'react-router-dom';
import {ErrorBoundary} from '@/src/components/ErrorBoundary';
import {LayoutShell} from '@/src/components/LayoutShell';
import {RequireRole} from '@/src/components/RequireRole';
import {AuthProvider} from '@/src/hooks/useAuth';
import {useTheme} from '@/src/hooks/useTheme';
import {I18nProvider} from '@/src/i18n';
import {isMissingProductionConfig} from '@/src/lib/lexicon/config';
import {HomePage} from '@/src/pages/HomePage';
import {ProductionConfigErrorPage} from '@/src/pages/ProductionConfigErrorPage';

const AboutPage = lazy(() =>
  import('@/src/pages/AboutPage').then((m) => ({default: m.AboutPage})),
);
const AdminPage = lazy(() =>
  import('@/src/pages/AdminPage').then((m) => ({default: m.AdminPage})),
);
const AuthPage = lazy(() =>
  import('@/src/pages/AuthPage').then((m) => ({default: m.AuthPage})),
);
const BulkImportPage = lazy(() =>
  import('@/src/pages/BulkImportPage').then((m) => ({
    default: m.BulkImportPage,
  })),
);
const ContributePage = lazy(() =>
  import('@/src/pages/ContributePage').then((m) => ({
    default: m.ContributePage,
  })),
);
const DictionaryPage = lazy(() =>
  import('@/src/pages/DictionaryPage').then((m) => ({
    default: m.DictionaryPage,
  })),
);
const EntryDetailPage = lazy(() =>
  import('@/src/pages/EntryDetailPage').then((m) => ({
    default: m.EntryDetailPage,
  })),
);
const LegalPage = lazy(() =>
  import('@/src/pages/LegalPage').then((m) => ({default: m.LegalPage})),
);
const ModerationPage = lazy(() =>
  import('@/src/pages/ModerationPage').then((m) => ({
    default: m.ModerationPage,
  })),
);
const MyAccountPage = lazy(() =>
  import('@/src/pages/MyAccountPage').then((m) => ({
    default: m.MyAccountPage,
  })),
);
const MyLanguagesPage = lazy(() =>
  import('@/src/pages/MyLanguagesPage').then((m) => ({
    default: m.MyLanguagesPage,
  })),
);
const NotFoundPage = lazy(() =>
  import('@/src/pages/NotFoundPage').then((m) => ({default: m.NotFoundPage})),
);
const ProposeLanguagePage = lazy(() =>
  import('@/src/pages/ProposeLanguagePage').then((m) => ({
    default: m.ProposeLanguagePage,
  })),
);
const QuickEntryPage = lazy(() =>
  import('@/src/pages/QuickEntryPage').then((m) => ({
    default: m.QuickEntryPage,
  })),
);
const ResetPasswordPage = lazy(() =>
  import('@/src/pages/ResetPasswordPage').then((m) => ({
    default: m.ResetPasswordPage,
  })),
);
const SayItPage = lazy(() =>
  import('@/src/pages/SayItPage').then((m) => ({
    default: m.SayItPage,
  })),
);
const TypoTestPage = lazy(() =>
  import('@/src/pages/TypoTestPage').then((m) => ({default: m.TypoTestPage})),
);

function RouteLoadingFallback() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="h-20 animate-pulse rounded-xl border border-border bg-card" />
      <div className="h-64 animate-pulse rounded-xl border border-border bg-card" />
    </div>
  );
}

export default function App({
  missingProdConfig = isMissingProductionConfig(),
}: {
  missingProdConfig?: boolean;
}) {
  const {theme, toggleTheme} = useTheme();

  if (missingProdConfig) {
    return <ProductionConfigErrorPage />;
  }

  return (
    <ErrorBoundary>
      <I18nProvider>
        <AuthProvider>
          <BrowserRouter>
            <LayoutShell theme={theme} onToggleTheme={toggleTheme}>
              <Suspense fallback={<RouteLoadingFallback />}>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/dictionnaire" element={<DictionaryPage />} />
                  <Route path="/entry/:id" element={<EntryDetailPage />} />
                  <Route path="/contribuer" element={<ContributePage />} />
                  <Route path="/dis-le" element={<SayItPage />} />
                  <Route
                    path="/langues/proposer"
                    element={<ProposeLanguagePage />}
                  />
                  <Route path="/mes-langues" element={<MyLanguagesPage />} />
                  <Route
                    path="/saisie-rapide"
                    element={
                      <RequireRole
                        allowedGlobalRoles={['admin', 'moderator']}
                        allowedLanguageRoles={['moderator', 'steward']}
                      >
                        <QuickEntryPage />
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/import"
                    element={
                      <RequireRole
                        allowedGlobalRoles={['admin']}
                        allowedLanguageRoles={['steward']}
                      >
                        <BulkImportPage />
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/moderation"
                    element={
                      <RequireRole
                        allowedGlobalRoles={['admin', 'moderator']}
                        allowedLanguageRoles={['moderator', 'steward']}
                      >
                        <ModerationPage />
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/admin"
                    element={
                      <RequireRole
                        allowedGlobalRoles={['admin', 'moderator']}
                        allowedLanguageRoles={['moderator', 'steward']}
                      >
                        <AdminPage />
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/typo-test"
                    element={
                      <RequireRole allowedGlobalRoles={['admin']}>
                        <TypoTestPage
                          theme={theme}
                          onToggleTheme={toggleTheme}
                        />
                      </RequireRole>
                    }
                  />
                  <Route path="/a-propos" element={<AboutPage />} />
                  <Route path="/legal" element={<LegalPage />} />
                  <Route path="/connexion" element={<AuthPage />} />
                  <Route
                    path="/connexion/nouveau-mot-de-passe"
                    element={<ResetPasswordPage />}
                  />
                  <Route path="/mon-compte" element={<MyAccountPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </LayoutShell>
          </BrowserRouter>
        </AuthProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}
