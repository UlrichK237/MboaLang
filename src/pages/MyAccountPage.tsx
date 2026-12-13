import {Languages, LogOut, ShieldCheck} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {Link, Navigate, useNavigate} from 'react-router-dom';
import {Button} from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import {useAuth} from '@/src/hooks/useAuth';
import {useI18n} from '@/src/i18n';
import {getLexiconRepository} from '@/src/lib/lexicon';
import type {
  GlobalRole,
  Language,
  LanguageMemberRole,
} from '@/src/lib/lexicon/types';

const ROLE_LABELS: Record<GlobalRole, string> = {
  visitor: 'Visiteur (lecture validée uniquement)',
  contributor: 'Contributeur (propose en attente)',
  moderator: 'Modérateur (valide ou rejette)',
  admin: 'Administrateur (saisie rapide, imports, gestion)',
};

const MEMBER_ROLE_LABELS: Record<LanguageMemberRole, string> = {
  contributor: 'Contributeur',
  moderator: 'Modérateur',
  steward: 'Responsable',
};

export function MyAccountPage() {
  const {locale} = useI18n();
  const isFr = locale === 'fr';
  const navigate = useNavigate();
  const repo = useMemo(() => getLexiconRepository(), []);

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
      <div className="space-y-6">
        <div className="h-20 animate-pulse rounded-xl border border-border bg-card" />
        <div className="h-64 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    );
  }

  if (!userId) {
    return <Navigate to="/connexion?redirect=%2Fmon-compte" replace />;
  }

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
    <div className="space-y-8">
      <div className="border-b border-border pb-5">
        <p className="text-xs font-medium text-muted-foreground">
          {isFr ? 'Compte & Permissions' : 'Account & Permissions'}
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {isFr ? 'Mon compte' : 'My account'}
        </h1>
      </div>

      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        <div className="space-y-6 lg:col-span-6">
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
                {ROLE_LABELS[globalRole]}
                {email ? ` · ${email}` : ''}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="divide-y divide-border text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2 py-2 first:pt-0">
                  <dt className="text-muted-foreground">
                    {isFr ? 'Rôle global' : 'Global role'}
                  </dt>
                  <dd className="font-medium text-foreground">{globalRole}</dd>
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
              <CardTitle className="font-display text-lg">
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
                        <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                          {MEMBER_ROLE_LABELS[m.role] ?? m.role}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-6">
          <Card data-testid="role-matrix-card">
            <CardHeader>
              <CardTitle className="font-display text-lg">
                {isFr ? 'Matrice des rôles' : 'Role permissions'}
              </CardTitle>
              <CardDescription>
                {isFr
                  ? 'Chaque action vérifie les permissions côté base de données (RLS) et serveur.'
                  : 'Every action is enforced through database RLS and server authorization.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-border text-sm">
                {(
                  ['visitor', 'contributor', 'moderator', 'admin'] as GlobalRole[]
                ).map((role) => (
                  <div
                    key={role}
                    className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <dt className="font-medium text-foreground">{role}</dt>
                    <dd className="text-muted-foreground">
                      {ROLE_LABELS[role]}
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
