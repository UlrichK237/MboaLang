import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  HardDrive,
  Languages,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {Link, Navigate, useNavigate} from 'react-router-dom';
import {FormLayout} from '@/src/components/layout';
import {PWAInstallButton} from '@/src/components/PWAInstallButton';
import {Button} from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import {useAuth} from '@/src/hooks/useAuth';
import {useStoragePersistence} from '@/src/hooks/useStoragePersistence';
import {useI18n} from '@/src/i18n';
import {getLexiconRepository} from '@/src/lib/lexicon';
import type {
  GlobalRole,
  Language,
  LanguageMemberRole,
} from '@/src/lib/lexicon/types';

const ROLE_NAMES: Record<GlobalRole, {fr: string; en: string}> = {
  visitor: {fr: 'Visiteur', en: 'Visitor'},
  contributor: {fr: 'Contributeur', en: 'Contributor'},
  moderator: {fr: 'Modérateur', en: 'Moderator'},
  admin: {fr: 'Administrateur', en: 'Administrator'},
};

const ROLE_CAPABILITIES: Record<
  GlobalRole,
  {
    fr: {summary: string; items: string[]};
    en: {summary: string; items: string[]};
  }
> = {
  visitor: {
    fr: {
      summary:
        'En tant que Visiteur, tu peux consulter librement le dictionnaire et écouter les prononciations validées.',
      items: [
        'Rechercher des mots et des exemples dans les langues publiées.',
        'Écouter les enregistrements vocaux validés.',
        'Consulter la présentation du projet et les informations légales.',
      ],
    },
    en: {
      summary:
        'As a Visitor, you can freely browse the dictionary and listen to validated pronunciations.',
      items: [
        'Search words and examples across published languages.',
        'Listen to validated voice recordings.',
        'Read about the project and legal information.',
      ],
    },
  },
  contributor: {
    fr: {
      summary:
        'En tant que Contributeur, tu enrichis le dictionnaire en proposant des mots, des voix et de nouvelles langues.',
      items: [
        'Proposer de nouveaux mots, traductions et exemples (relus avant publication).',
        'Enregistrer ta voix ou celle d’un proche avec son accord explicite.',
        'Suggérer l’ajout d’une nouvelle langue depuis la plateforme.',
      ],
    },
    en: {
      summary:
        'As a Contributor, you help grow the dictionary by proposing words, voice recordings, and new languages.',
      items: [
        'Submit new words, translations, and examples (reviewed before publication).',
        'Record your voice or a speaker’s voice with explicit consent.',
        'Propose adding a new language from the platform.',
      ],
    },
  },
  moderator: {
    fr: {
      summary:
        'En tant que Modérateur, tu relis les propositions de la communauté et accompagnes la qualité des langues.',
      items: [
        'Relire, valider ou refuser les mots et enregistrements en attente.',
        'Utiliser la saisie rapide pour enregistrer plusieurs mots à la suite.',
        'Proposer des mots, des voix et de nouvelles langues.',
      ],
    },
    en: {
      summary:
        'As a Moderator, you review community submissions and support language quality.',
      items: [
        'Review, approve, or reject words and recordings awaiting review.',
        'Use quick entry to capture several words in a row.',
        'Propose words, voice recordings, and new languages.',
      ],
    },
  },
  admin: {
    fr: {
      summary:
        'En tant qu’Administrateur, tu gères les langues, les équipes et les imports de vocabulaire.',
      items: [
        'Publier et configurer les langues, leurs caractères spéciaux et leurs catégories.',
        'Importer des listes de mots en masse et attribuer les rôles.',
        'Relire, valider, refuser et saisir rapidement des entrées.',
      ],
    },
    en: {
      summary:
        'As an Administrator, you manage languages, teams, and vocabulary imports.',
      items: [
        'Publish and configure languages, special characters, and categories.',
        'Run bulk word imports and manage member roles.',
        'Review, approve, reject, and rapidly enter dictionary entries.',
      ],
    },
  },
};

const MEMBER_ROLE_LABELS: Record<LanguageMemberRole, string> = {
  contributor: 'Contributeur',
  moderator: 'Modérateur',
  steward: 'Responsable',
};

export function MyAccountPage() {
  const {t, locale} = useI18n();
  const isFr = locale === 'fr';
  const navigate = useNavigate();
  const repo = useMemo(() => getLexiconRepository(), []);
  const {status: persistStatus, requestPersistence} = useStoragePersistence();

  const {
    mode,
    loading: authLoading,
    userId,
    email,
    displayName,
    globalRole,
    memberships,
    signOut,
  } = useAuth();

  const [languagesById, setLanguagesById] = useState<Record<string, Language>>(
    {},
  );
  const [signingOut, setSigningOut] = useState(false);
  const [diagnosticOpen, setDiagnosticOpen] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    repo
      .listManageableLanguages()
      .then((langs) => {
        if (!active) return;
        const map: Record<string, Language> = {};
        for (const lang of langs) {
          map[lang.id] = lang;
        }
        setLanguagesById(map);
      })
      .catch(() => {
        if (active) setLanguagesById({});
      });
    return () => {
      active = false;
    };
  }, [repo, userId]);

  if (authLoading) {
    return (
      <div className="w-full space-y-6">
        <div className="h-20 animate-pulse rounded-xl border border-border bg-card" />
        <div className="h-64 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    );
  }

  if (!userId) {
    return <Navigate to="/connexion?redirect=%2Fmon-compte" replace />;
  }

  const roleName = isFr
    ? ROLE_NAMES[globalRole].fr
    : ROLE_NAMES[globalRole].en;
  const roleCapabilities = isFr
    ? ROLE_CAPABILITIES[globalRole].fr
    : ROLE_CAPABILITIES[globalRole].en;

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/connexion', {replace: true});
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="w-full space-y-8">
      <div className="border-b border-border pb-5">
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          {isFr ? 'Mon compte' : 'My account'}
        </h1>
      </div>

      <FormLayout
        mainMaxWidth="xl"
        aside={
          <Card className="bg-muted/25">
            <CardHeader>
              <CardTitle className="font-display text-lg">
                {isFr ? 'Raccourcis utiles' : 'Quick links'}
              </CardTitle>
              <CardDescription>
                {isFr
                  ? `${roleName} · ${memberships.length} langue${memberships.length > 1 ? 's' : ''} rattachée${memberships.length > 1 ? 's' : ''}`
                  : `${roleName} · ${memberships.length} assigned language${memberships.length > 1 ? 's' : ''}`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <Link
                to="/dictionnaire"
                className="block rounded-lg border border-border bg-card px-3.5 py-2.5 font-medium text-foreground transition-colors hover:bg-muted"
              >
                {isFr ? 'Explorer le dictionnaire' : 'Explore the dictionary'}
              </Link>
              <Link
                to="/contribuer"
                className="block rounded-lg border border-border bg-card px-3.5 py-2.5 font-medium text-foreground transition-colors hover:bg-muted"
              >
                {isFr ? 'Proposer un mot' : 'Contribute a word'}
              </Link>
              <Link
                to="/langues/proposer"
                className="block rounded-lg border border-border bg-card px-3.5 py-2.5 font-medium text-foreground transition-colors hover:bg-muted"
              >
                {isFr ? 'Proposer une langue' : 'Propose a language'}
              </Link>
              <Link
                to="/legal"
                className="block pt-2 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                {isFr
                  ? 'Mentions légales et confidentialité'
                  : 'Legal notice and privacy'}
              </Link>
            </CardContent>
          </Card>
        }
      >
        <div className="space-y-6">
        <Card data-testid="active-session-card">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>{isFr ? 'Session active' : 'Current session'}</span>
            </div>
            <CardTitle className="font-display text-xl">
              {displayName}
            </CardTitle>
            <CardDescription>
              {roleName}
              {email ? ` · ${email}` : ''}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="divide-y divide-border text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2 py-2 first:pt-0">
                <dt className="text-muted-foreground">
                  {isFr ? 'Rôle' : 'Role'}
                </dt>
                <dd className="font-medium text-foreground">{roleName}</dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                <dt className="text-muted-foreground">E-mail</dt>
                <dd className="font-medium text-foreground">
                  {email ??
                    (mode === 'local-preview'
                      ? isFr
                        ? 'Aperçu local (aucun e-mail)'
                        : 'Local preview (no email)'
                      : '—')}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-2">
              <Link to="/contribuer">
                <Button variant="outline" size="sm">
                  {isFr ? 'Contribuer' : 'Contribute'}
                </Button>
              </Link>
              <Link to="/mes-langues">
                <Button variant="outline" size="sm">
                  {isFr ? 'Mes langues' : 'My languages'}
                </Button>
              </Link>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{isFr ? 'Se déconnecter' : 'Sign out'}</span>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card data-testid="account-languages-card">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Languages className="h-4 w-4" aria-hidden="true" />
              <span>
                {isFr
                  ? 'Langues dont je suis membre ou responsable'
                  : 'Languages where I have a role'}
              </span>
            </div>
            <CardTitle className="font-display text-xl">
              {isFr ? 'Mes responsabilités linguistiques' : 'My language roles'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {memberships.length === 0 ? (
              <p className="text-muted-foreground">
                {isFr
                  ? 'Vous n’êtes encore rattaché à aucune langue en particulier.'
                  : 'You are not assigned to any specific language yet.'}
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {memberships.map((m) => {
                  const lang = languagesById[m.language_id];
                  return (
                    <li
                      key={`${m.language_id}-${m.role}`}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div>
                        <span className="font-medium text-foreground">
                          {lang ? lang.name : m.language_id}
                        </span>
                        {lang?.native_name && lang.native_name !== lang.name && (
                          <span className="font-target ml-1.5 text-muted-foreground">
                            ({lang.native_name})
                          </span>
                        )}
                      </div>
                      <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                        {MEMBER_ROLE_LABELS[m.role] ?? m.role}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card data-testid="role-capabilities-card">
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr ? 'Ce que tu peux faire' : 'What you can do'}
            </CardTitle>
            <CardDescription>
              {isFr ? `Rôle : ${roleName}` : `Role: ${roleName}`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed">
            <p className="text-foreground">{roleCapabilities.summary}</p>
            <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
              {roleCapabilities.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* Diagnostic hors-ligne déplacé depuis Admin, replié par défaut */}
        <Card data-testid="account-diagnostic-card">
          <CardHeader className="pb-3">
            <button
              type="button"
              id="account-diagnostic-toggle"
              data-testid="account-diagnostic-toggle"
              aria-expanded={diagnosticOpen}
              aria-controls="account-diagnostic-panel"
              onClick={() => setDiagnosticOpen((prev) => !prev)}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
            >
              <div className="flex items-center gap-2">
                <HardDrive
                  className="h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="font-display text-xl font-semibold text-foreground">
                  {t.home.storageTitle}
                </span>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                  diagnosticOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
          </CardHeader>

          {diagnosticOpen && (
            <CardContent
              id="account-diagnostic-panel"
              className="space-y-4 border-t border-border pt-4"
            >
              <p className="text-sm font-medium text-foreground">
                {persistStatus === 'persisted'
                  ? 'Stockage persistant actif'
                  : persistStatus === 'unsupported'
                    ? 'Persistance non prise en charge'
                    : 'Stockage non garanti persistant'}
              </p>
              {persistStatus === 'persisted' ? (
                <div className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <p>{t.home.storagePersisted}</p>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300"
                    aria-hidden="true"
                  />
                  <p>
                    {persistStatus === 'unsupported'
                      ? t.home.storageUnsupported
                      : t.home.storageNotPersisted}
                  </p>
                </div>
              )}

              {persistStatus === 'not-persisted' && (
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void requestPersistence()}
                  >
                    {t.actions.requestPersist}
                  </Button>
                  <PWAInstallButton />
                </div>
              )}
            </CardContent>
          )}
        </Card>
        </div>
      </FormLayout>
    </div>
  );
}
