import {zodResolver} from '@hookform/resolvers/zod';
import {ArrowLeft, Eye, EyeOff, Mail, UserCheck} from 'lucide-react';
import {useEffect, useState} from 'react';
import {useForm} from 'react-hook-form';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {z} from 'zod';
import {FormLayout} from '@/src/components/layout';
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
import {AuthActionError, useAuth} from '@/src/hooks/useAuth';
import {useI18n} from '@/src/i18n';
import type {GlobalRole} from '@/src/lib/lexicon/types';

const loginSchema = z.object({
  email: z.string().email('Adresse e-mail invalide'),
  password: z.string().min(8, 'Minimum 8 caractères'),
  displayName: z.string().optional(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const resetRequestSchema = z.object({
  email: z.string().email('Adresse e-mail invalide'),
});

type ResetRequestValues = z.infer<typeof resetRequestSchema>;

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
  const destination = safeRedirect ?? '/dictionnaire';

  const {
    mode,
    userId,
    displayName,
    globalRole,
    signInWithEmail,
    signUpWithEmail,
    resendConfirmationEmail,
    requestPasswordReset,
    signInWithGoogle,
    setPreviewRole,
  } = useAuth();

  const [authTab, setAuthTab] = useState<'login' | 'signup' | 'forgot'>(
    'login',
  );
  const [showPassword, setShowPassword] = useState(false);
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<
    string | null
  >(null);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const showDevPreviewSwitcher = mode === 'local-preview' && !import.meta.env.PROD;

  useEffect(() => {
  if (mode === 'supabase' && userId) {
    navigate(destination, {replace: true, state: {welcome: true}});}
  }, [mode, userId, destination, navigate]);

  const {
    register,
    handleSubmit,
    formState: {errors, isSubmitting},
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {email: '', password: '', displayName: ''},
  });

  const {
    register: registerReset,
    handleSubmit: handleResetSubmit,
    formState: {errors: resetErrors, isSubmitting: isResetSubmitting},
  } = useForm<ResetRequestValues>({
    resolver: zodResolver(resetRequestSchema),
    defaultValues: {email: ''},
  });

  const switchTab = (next: 'login' | 'signup' | 'forgot') => {
    setAuthTab(next);
    setErrorMsg(null);
    setFeedback(null);
  };

  const onSubmit = async (values: LoginFormValues) => {
    setErrorMsg(null);
    setFeedback(null);
    try {
      if (authTab === 'login') {
        await signInWithEmail(values.email, values.password);
        setPendingConfirmationEmail(null);
        setFeedback(isFr ? 'Connexion réussie.' : 'Signed in.');
        navigate(destination, {replace: true, state: {welcome: true}});
      } else {
        const result = await signUpWithEmail(
          values.email,
          values.password,
          values.displayName?.trim() || values.email.split('@')[0],
        );
        if (result.needsConfirmation) {
          setPendingConfirmationEmail(values.email);
          setFeedback(
            isFr
              ? 'Compte créé. Vérifiez votre boîte mail pour confirmer votre inscription.'
              : 'Account created. Please check your email to confirm your registration.',
          );
        } else {
          setFeedback(isFr ? 'Compte créé et connecté.' : 'Account created.');
          navigate(destination, {replace: true, state: {welcome: true}});
        }
      }
    } catch (err) {
      if (
        err instanceof AuthActionError &&
        err.code === 'email_not_confirmed'
      ) {
        setPendingConfirmationEmail(values.email);
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isFr
            ? 'Erreur d’authentification.'
            : 'Authentication error.',
      );
    }
  };

  const handleResendConfirmation = async () => {
    if (!pendingConfirmationEmail) return;
    setErrorMsg(null);
    setFeedback(null);
    setResendingEmail(true);
    try {
      await resendConfirmationEmail(pendingConfirmationEmail);
      setFeedback(
        isFr
          ? `E-mail de confirmation renvoyé à ${pendingConfirmationEmail}.`
          : `Confirmation email resent to ${pendingConfirmationEmail}.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isFr
            ? 'Impossible de renvoyer l’e-mail de confirmation.'
            : 'Could not resend confirmation email.',
      );
    } finally {
      setResendingEmail(false);
    }
  };

  const onSubmitResetRequest = async (values: ResetRequestValues) => {
    setErrorMsg(null);
    setFeedback(null);
    try {
      await requestPasswordReset(values.email);
      setFeedback(
        isFr
          ? 'Un lien de réinitialisation vient d’être envoyé à cette adresse e-mail si un compte lui est associé.'
          : 'A password reset link has been sent to this email if an account exists.',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isFr
            ? 'Impossible d’envoyer le lien de réinitialisation.'
            : 'Could not send password reset link.',
      );
    }
  };

  return (
    <div className="w-full space-y-6">
      <div className="border-b border-border pb-5">
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          {isFr ? 'Se connecter' : 'Sign in'}
        </h1>
      </div>

      {safeRedirect && !userId && (
        <p
          role="status"
          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-medium text-foreground"
        >
          {isFr
            ? 'Connectez-vous pour accéder à la page demandée.'
            : 'Sign in to continue to the requested page.'}
        </p>
      )}

      {userId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>
              {isFr ? 'Connecté en tant que' : 'Signed in as'}{' '}
              <strong>{displayName}</strong>
            </span>
          </div>
          <Link to="/mon-compte">
            <Button variant="outline" size="sm">
              {isFr ? 'Mon compte' : 'My account'}
            </Button>
          </Link>
        </div>
      )}

      <FormLayout
        mainMaxWidth="xl"
        aside={
          <div className="space-y-6">
            <Card className="bg-muted/25">
              <CardHeader>
                <CardTitle className="font-display text-lg">
                  {isFr ? 'Pourquoi créer un compte ?' : 'Why create an account?'}
                </CardTitle>
                <CardDescription>
                  {isFr
                    ? 'Participez librement à la documentation des langues.'
                    : 'Take part in documenting Cameroonian languages.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted-foreground">
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    {isFr
                      ? 'Proposer de nouveaux mots, exemples et prononciations vocales.'
                      : 'Submit new words, usage examples, and voice recordings.'}
                  </li>
                  <li>
                    {isFr
                      ? 'Suivre la validation de vos contributions et enrichir vos langues.'
                      : 'Track the review status of your contributions and languages.'}
                  </li>
                  <li>
                    {isFr
                      ? 'Proposer une nouvelle langue à la communauté.'
                      : 'Propose a new language for the community.'}
                  </li>
                </ul>
                <div className="flex flex-wrap gap-4 border-t border-border pt-3 text-sm">
                  <Link
                    to="/a-propos"
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {isFr ? 'À propos de MboaLang' : 'About MboaLang'}
                  </Link>
                  <Link
                    to="/legal"
                    className="font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    {isFr ? 'Mentions légales' : 'Legal notice'}
                  </Link>
                </div>
              </CardContent>
            </Card>

            {showDevPreviewSwitcher && (
              <Card data-testid="dev-preview-role-switcher" className="w-full">
                <CardHeader>
                  <CardTitle className="font-display text-xl">
                    {isFr
                      ? 'Sélecteur de rôle en aperçu local (développement)'
                      : 'Local preview role switcher (development)'}
                  </CardTitle>
                  <CardDescription>
                    {isFr
                      ? 'Mode d’aperçu local actif : testez ici les permissions de chaque rôle avant la mise en ligne.'
                      : 'Local preview mode active: test role permissions here before going live.'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      'visitor',
                      'contributor',
                      'moderator',
                      'admin',
                    ] as GlobalRole[]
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
            )}
          </div>
        }
      >
        <div className="space-y-6">
          <Card className="w-full">
            <CardHeader>
              {authTab === 'forgot' ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => switchTab('login')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {isFr ? 'Retour à la connexion' : 'Back to sign in'}
                    </span>
                  </button>
                  <CardTitle className="font-display text-xl">
                    {isFr ? 'Mot de passe oublié' : 'Forgot password'}
                  </CardTitle>
                  <CardDescription>
                    {isFr
                      ? 'Entrez votre adresse e-mail pour recevoir un lien de réinitialisation.'
                      : 'Enter your email address to receive a password reset link.'}
                  </CardDescription>
                </div>
              ) : (
                <div className="flex gap-2" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === 'login'}
                    onClick={() => switchTab('login')}
                    className={`min-h-[44px] rounded-lg px-4 text-sm font-medium transition-colors cursor-pointer ${
                      authTab === 'login'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {isFr ? 'Connexion' : 'Sign in'}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === 'signup'}
                    onClick={() => switchTab('signup')}
                    className={`min-h-[44px] rounded-lg px-4 text-sm font-medium transition-colors cursor-pointer ${
                      authTab === 'signup'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {isFr ? 'Créer un compte' : 'Create account'}
                  </button>
                </div>
              )}
            </CardHeader>

            <CardContent className="space-y-4">
              {authTab === 'forgot' ? (
                <form
                  onSubmit={handleResetSubmit(onSubmitResetRequest)}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="reset-email">E-mail</Label>
                    <Input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      {...registerReset('email')}
                    />
                    {resetErrors.email && (
                      <p className="text-xs text-destructive">
                        {resetErrors.email.message}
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
                    disabled={isResetSubmitting}
                    className="w-full"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {isFr
                        ? 'Envoyer le lien de réinitialisation'
                        : 'Send reset link'}
                    </span>
                  </Button>
                </form>
              ) : (
                <>
                  <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                    {authTab === 'signup' && (
                      <div className="space-y-1.5">
                        <Label htmlFor="displayName">
                          {isFr ? 'Nom affiché' : 'Display name'}
                        </Label>
                        <Input
                          id="displayName"
                          {...register('displayName')}
                          placeholder="Ex. Aminata N."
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
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="password">
                          {isFr ? 'Mot de passe' : 'Password'}
                        </Label>
                        {authTab === 'login' && (
                          <button
                            type="button"
                            onClick={() => switchTab('forgot')}
                            className="text-xs font-medium text-primary underline underline-offset-4 hover:opacity-80 cursor-pointer"
                          >
                            {isFr
                              ? 'Mot de passe oublié ?'
                              : 'Forgot password?'}
                          </button>
                        )}
                      </div>
                      <div className="relative flex items-center">
                        <Input
                          id="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={
                            authTab === 'login'
                              ? 'current-password'
                              : 'new-password'
                          }
                          className="pr-12"
                          {...register('password')}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={
                            showPassword
                              ? isFr
                                ? 'Masquer le mot de passe'
                                : 'Hide password'
                              : isFr
                                ? 'Afficher le mot de passe'
                                : 'Show password'
                          }
                          className="absolute right-1 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {authTab === 'signup' && (
                        <p className="text-xs text-muted-foreground">
                          {isFr
                            ? '8 caractères minimum.'
                            : 'Minimum 8 characters.'}
                        </p>
                      )}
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

                  {pendingConfirmationEmail && (
                    <div
                      data-testid="resend-confirmation-box"
                      className="rounded-lg bg-muted/40 p-3 text-xs"
                    >
                      <p className="mb-2 text-muted-foreground">
                        {isFr
                          ? `Vous n’avez pas reçu l’e-mail de confirmation pour ${pendingConfirmationEmail} ?`
                          : `Didn’t receive the confirmation email for ${pendingConfirmationEmail}?`}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={resendingEmail}
                        onClick={() => void handleResendConfirmation()}
                      >
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {isFr
                            ? "Renvoyer l'e-mail de confirmation"
                            : 'Resend confirmation email'}
                        </span>
                      </Button>
                    </div>
                  )}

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
                </>
              )}
            </CardContent>
          </Card>

          {showDevPreviewSwitcher && (
            <Card
              data-testid="dev-preview-role-switcher-mobile"
              className="w-full lg:hidden"
            >
              <CardHeader>
                <CardTitle className="font-display text-xl">
                  {isFr
                    ? 'Sélecteur de rôle en aperçu local (développement)'
                    : 'Local preview role switcher (development)'}
                </CardTitle>
                <CardDescription>
                  {isFr
                    ? 'Mode d’aperçu local actif : testez ici les permissions de chaque rôle avant la mise en ligne.'
                    : 'Local preview mode active: test role permissions here before going live.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    'visitor',
                    'contributor',
                    'moderator',
                    'admin',
                  ] as GlobalRole[]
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
          )}
        </div>
      </FormLayout>
    </div>
  );
}
