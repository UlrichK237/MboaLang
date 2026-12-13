import {BrowserRouter, Route, Routes} from 'react-router-dom';
import {LayoutShell} from '@/src/components/LayoutShell';
import {AuthProvider} from '@/src/hooks/useAuth';
import {useTheme} from '@/src/hooks/useTheme';
import {I18nProvider} from '@/src/i18n';
import {AboutPage} from '@/src/pages/AboutPage';
import {AdminPage} from '@/src/pages/AdminPage';
import {AuthPage} from '@/src/pages/AuthPage';
import {BulkImportPage} from '@/src/pages/BulkImportPage';
import {ContributePage} from '@/src/pages/ContributePage';
import {DictionaryPage} from '@/src/pages/DictionaryPage';
import {EntryDetailPage} from '@/src/pages/EntryDetailPage';
import {HomePage} from '@/src/pages/HomePage';
import {LegalPage} from '@/src/pages/LegalPage';
import {ModerationPage} from '@/src/pages/ModerationPage';
import {MyLanguagesPage} from '@/src/pages/MyLanguagesPage';
import {ProposeLanguagePage} from '@/src/pages/ProposeLanguagePage';
import {QuickEntryPage} from '@/src/pages/QuickEntryPage';
import {TypoTestPage} from '@/src/pages/TypoTestPage';

export default function App() {
  const {theme, toggleTheme} = useTheme();

  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <LayoutShell theme={theme} onToggleTheme={toggleTheme}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/dictionnaire" element={<DictionaryPage />} />
              <Route path="/entry/:id" element={<EntryDetailPage />} />
              <Route path="/contribuer" element={<ContributePage />} />
              <Route
                path="/langues/proposer"
                element={<ProposeLanguagePage />}
              />
              <Route path="/mes-langues" element={<MyLanguagesPage />} />
              <Route path="/saisie-rapide" element={<QuickEntryPage />} />
              <Route path="/import" element={<BulkImportPage />} />
              <Route path="/moderation" element={<ModerationPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route
                path="/typo-test"
                element={
                  <TypoTestPage theme={theme} onToggleTheme={toggleTheme} />
                }
              />
              <Route path="/a-propos" element={<AboutPage />} />
              <Route path="/legal" element={<LegalPage />} />
              <Route path="/connexion" element={<AuthPage />} />
              <Route path="*" element={<HomePage />} />
            </Routes>
          </LayoutShell>
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}
