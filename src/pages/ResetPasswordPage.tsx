import {zodResolver} from '@hookform/resolvers/zod';
import {CheckCircle2, Eye, EyeOff, KeyRound} from 'lucide-react';
import {useState} from 'react';
import {useForm} from 'react-hook-form';
import {Link} from 'react-router-dom';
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
import {useAuth} from '@/src/hooks/useAuth';
import {useI18n} from '@/src/i18n';

const resetSchema = z
  .object({
    password: z.string().min(8, 'Minimum 8 caractères'),
    confirmPassword: z.string().min(8, 'Minimum 8 caractères'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Les deux mots de passe ne correspondent pas.',
    path: ['confirmPassword'],
  });

type ResetValues = z.infer<typeof resetSchema>;

export function ResetPasswordPage() {
  const {locale} = useI18n();
  const isFr = locale === 'fr';
  const {updatePassword} = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: {errors, isSubmitting},
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: {password: '', confirmPassword: ''},
  });

  const onSubmit = async (values: ResetValues) => {
    setErrorMsg(null);
    try {
      await updatePassword(values.password);
      setDone(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isFr
            ? 'Impossible de mettre à jour le mot de passe.'
            : 'Could not update password.',
      );
    }
  };

  return (
    <div className="w-full space-y-6">
      <div className="border-b border-border pb-5">
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          {isFr ? 'Nouveau mot de passe' : 'Set a new password'}
        </h1>
      </div>

      <FormLayout
        mainMaxWidth="xl"
        aside={
          <Card className="bg-muted/25">
            <CardHeader>
              <CardTitle className="font-display text-lg">
                {isFr
                  ? 'Choisir un mot de passe sûr'
                  : 'Choosing a strong password'}
              </CardTitle>
              <CardDescription>
                {isFr
                  ? 'Quelques repères pour protéger votre compte.'
                  : 'Simple tips to keep your account safe.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  {isFr
                    ? 'Utilisez au moins 8 caractères.'
                    : 'Use at least 8 characters.'}
                </li>
                <li>
                  {isFr
                    ? 'Privilégiez une phrase secrète simple à retenir pour vous.'
                    : 'Pick a passphrase that is easy for you to remember.'}
                </li>
                <li>
                  {isFr
                    ? 'Évitez de réutiliser le même mot de passe sur d’autres sites.'
                    : 'Avoid reusing a password from another site.'}
                </li>
              </ul>
              <div className="border-t border-border pt-3">
                <Link
                  to="/connexion"
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  {isFr ? 'Retour à la connexion' : 'Back to sign in'}
                </Link>
              </div>
            </CardContent>
          </Card>
        }
      >
        <Card className="w-full">
            <CardHeader>
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isFr ? 'Réinitialisation' : 'Password reset'}
                </span>
              </div>
              <CardTitle className="font-display text-xl">
                {isFr
                  ? 'Choisir un nouveau mot de passe'
                  : 'Choose a new password'}
              </CardTitle>
              <CardDescription>
                {isFr
                  ? 'Votre nouveau mot de passe doit contenir au moins 8 caractères.'
                  : 'Your new password must be at least 8 characters long.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {done ? (
                <div className="space-y-4" data-testid="reset-password-success">
                  <div className="flex items-start gap-2.5 rounded-lg bg-primary/10 p-3 text-sm text-foreground">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span>
                      {isFr
                        ? 'Votre mot de passe a bien été mis à jour.'
                        : 'Your password has been updated.'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link to="/mon-compte">
                      <Button>{isFr ? 'Mon compte' : 'My account'}</Button>
                    </Link>
                    <Link to="/connexion">
                      <Button variant="outline">
                        {isFr ? 'Se connecter' : 'Sign in'}
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="new-password">
                      {isFr ? 'Nouveau mot de passe' : 'New password'}
                    </Label>
                    <div className="relative flex items-center">
                      <Input
                        id="new-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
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
                    {errors.password && (
                      <p className="text-xs text-destructive">
                        {errors.password.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="confirm-new-password">
                      {isFr
                        ? 'Confirmer le mot de passe'
                        : 'Confirm new password'}
                    </Label>
                    <Input
                      id="confirm-new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      {...register('confirmPassword')}
                    />
                    {errors.confirmPassword && (
                      <p className="text-xs text-destructive">
                        {errors.confirmPassword.message}
                      </p>
                    )}
                  </div>

                  {errorMsg && (
                    <p className="text-sm text-destructive" role="alert">
                      {errorMsg}
                    </p>
                  )}

                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full"
                  >
                    {isFr
                      ? 'Enregistrer le nouveau mot de passe'
                      : 'Save new password'}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
      </FormLayout>
    </div>
  );
}
