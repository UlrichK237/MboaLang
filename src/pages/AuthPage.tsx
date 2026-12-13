import {zodResolver} from '@hookform/resolvers/zod';
import {LogOut, ShieldCheck} from 'lucide-react';
import {useEffect, useState} from 'react';
import {useForm} from 'react-hook-form';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {z} from 'zod';
import {Button} from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import {Input} from '@/src/components/ui/input';
import {Label} from '@/src/components/ui/label';
import {useAuth} from '@/src/hooks/useAuth';
import {useI18n} from '@/src/i18n';
import type {GlobalRole} from '@/src/lib/lexicon/types';

const loginSchema = z.object({
  email: z.string().email('Adresse e-mail invalide'),
  password: z.string().min(6, 'Minimum 6 caractères'),
  displayName: z.string().optional(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const ROLE_LABELS: Record<GlobalRole, string> = {
  visitor: 'Visiteur (lecture validée uniquement)',
  contributor: 'Contributeur (propose en attente)',
  moderator: 'Modérateur (valide ou rejette)',
  admin: 'Administrateur (saisie rapide, imports, gestion)',
};

function getSafeRedirectPath(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (trimmed === '/connexion' || trimmed.startsWith('/connexion?')) {
    return null;
  }
  return trimmed;
}

export function AuthPage() {
  const {locale} = useI18n();
  const isFr = locale === 'fr';
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const safeRedirect = getSafeRedirectPath(searchParams.get('redirect'));

  const {
    mode,
    userId,
    email,
    displayName,
    globalRole,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signOut,
    setPreviewRole,
  } = useAuth();

  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (mode === 'supabase' && userId && safeRedirect) {
      navigate(safeRedirect, {replace: true});
    }
  }, [mode, userId, safeRedirect, navigate]);

  const {
    register,
    handleSubmit,
    formState: {errors, isSubmitting},
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {email: '', password: '', displayName: ''},
  });

  const onSubmit = async (values: LoginFormValues) => {
    setErrorMsg(null);
    setFeedback(null);
    try {
      if (authTab === 'login') {
        await signInWithEmail(values.email, values.password);
        setFeedback(isFr ? 'Connexion réussie.' : 'Signed in.');
        if (safeRedirect) {
          navigate(safeRedirect, {replace: true});
        }
      } else {
        await signUpWithEmail(
          values.email,
          values.password,
          values.displayName?.trim() || values.email.split('@')[0],
        );
        setFeedback(
          isFr
            ? 'Compte créé. Vérifiez votre boîte mail pour confirmer l’inscription.'
            : 'Account created. Please verify your email.',
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isFr
            ? 'Erreur d’authentification.'
            : 'Authentication error.',
      );
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-border pb-5">
        <p className="text-xs font-medium text-muted-foreground">
          {isFr ? 'Authentification & Rôles' : 'Authentication & Roles'}
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {isFr ? 'Compte et permissions' : 'Account and permissions'}
        </h1>
      </div>

      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        <div className="space-y-6 lg:col-span-6">
          {/* Statut actuel */}
          <Card>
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
              {safeRedirect && !userId && (
                <p
                  role="status"
                  className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-medium text-foreground"
                >
                  {isFr
                    ? 'Connectez-vous pour accéder à la page demandée.'
                    : 'Sign in to continue to the requested page.'}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <Link to="/contribuer">
                  <Button variant="outline" size="sm">
                    {isFr ? 'Contribuer' : 'Contribute'}
                  </Button>
                </Link>
                {userId && (
                  <>
                    <Link to="/langues/proposer">
                      <Button variant="outline" size="sm">
                        {isFr ? 'Proposer une langue' : 'Propose a language'}
                      </Button>
                    </Link>
                    <Link to="/mes-langues">
                      <Button variant="outline" size="sm">
                        {isFr ? 'Mes langues' : 'My languages'}
                      </Button>
                    </Link>
                  </>
                )}
                {(globalRole === 'moderator' || globalRole === 'admin') && (
                  <>
                    <Link to="/saisie-rapide">
                      <Button variant="outline" size="sm">
                        {isFr ? 'Saisie rapide' : 'Quick entry'}
                      </Button>
                    </Link>
                    <Link to="/moderation">
                      <Button variant="outline" size="sm">
                        {isFr ? 'Modération' : 'Moderation'}
                      </Button>
                    </Link>
                  </>
                )}
                {globalRole === 'admin' && (
                  <>
                    <Link to="/import">
                      <Button variant="outline" size="sm">
                        {isFr ? 'Import en masse' : 'Bulk import'}
                      </Button>
                    </Link>
                    <Link to="/admin">
                      <Button variant="outline" size="sm">
                        {isFr ? 'Administration' : 'Admin'}
                      </Button>
                    </Link>
                  </>
                )}
              </div>

              {userId && mode === 'supabase' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void signOut()}
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{isFr ? 'Se déconnecter' : 'Sign out'}</span>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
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
                {(['visitor', 'contributor', 'moderator', 'admin'] as GlobalRole[]).map(
                  (role) => (
                    <div
                      key={role}
                      className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <dt className="font-medium text-foreground">{role}</dt>
                      <dd className="text-muted-foreground">
                        {ROLE_LABELS[role]}
                      </dd>
                    </div>
                  ),
                )}
              </dl>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-6">
          {mode === 'local-preview' ? (
            <Card className="w-full max-w-xl">
              <CardHeader>
                <CardTitle className="font-display text-xl">
                  {isFr
                    ? 'Sélecteur de rôle en aperçu local'
                    : 'Local preview role switcher'}
                </CardTitle>
                <CardDescription>
                  {isFr
                    ? 'Les variables Supabase ne sont pas encore renseignées dans .env. Testez ici la matrice des permissions avant de connecter votre projet Supabase.'
                    : 'Supabase environment variables are not configured yet. Test role permissions locally before connecting your Supabase project.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 sm:grid-cols-2">
                {(
                  ['visitor', 'contributor', 'moderator', 'admin'] as GlobalRole[]
                ).map((role) => (
                  <Button
                    key={role}
                    variant={globalRole === role ? 'default' : 'outline'}
                    onClick={() => {
                      setPreviewRole(role);
                      if (role !== 'visitor' && safeRedirect) {
                        navigate(safeRedirect, {replace: true});
                      }
                    }}
                    className="justify-start"
                  >
                    {role}
                  </Button>
                ))}
              </CardContent>
            </Card>
          ) : (
            <Card className="w-full max-w-xl">
              <CardHeader>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAuthTab('login')}
                    className={`min-h-[40px] rounded-md px-3 text-sm font-medium cursor-pointer ${
                      authTab === 'login'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {isFr ? 'Connexion' : 'Sign in'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthTab('signup')}
                    className={`min-h-[40px] rounded-md px-3 text-sm font-medium cursor-pointer ${
                      authTab === 'signup'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {isFr ? 'Créer un compte' : 'Sign up'}
                  </button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                  {authTab === 'signup' && (
                    <div className="space-y-1.5">
                      <Label htmlFor="displayName">
                        {isFr ? 'Nom affiché' : 'Display name'}
                      </Label>
                      <Input
                        id="displayName"
                        {...register('displayName')}
                        placeholder="Ex. Ulrich K."
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="email">E-mail</Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      {...register('email')}
                    />
                    {errors.email && (
                      <p className="text-xs text-destructive">
                        {errors.email.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="password">
                      {isFr ? 'Mot de passe' : 'Password'}
                    </Label>
                    <Input
                      id="password"
                      type="password"
                      autoComplete={
                        authTab === 'login' ? 'current-password' : 'new-password'
                      }
                      {...register('password')}
                    />
                    {errors.password && (
                      <p className="text-xs text-destructive">
                        {errors.password.message}
                      </p>
                    )}
                  </div>

                  {errorMsg && (
                    <p className="text-sm text-destructive" role="alert">
                      {errorMsg}
                    </p>
                  )}
                  {feedback && (
                    <p className="text-sm text-primary" role="status">
                      {feedback}
                    </p>
                  )}

                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full"
                  >
                    {authTab === 'login'
                      ? isFr
                        ? 'Se connecter'
                        : 'Sign in'
                      : isFr
                        ? 'Créer mon compte'
                        : 'Create account'}
                  </Button>
                </form>

                <div className="border-t border-border pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => void signInWithGoogle()}
                  >
                    {isFr ? 'Continuer avec Google' : 'Continue with Google'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
