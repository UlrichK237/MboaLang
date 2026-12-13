import {AlertTriangle} from 'lucide-react';
import {BrandLogo} from '@/src/components/BrandLogo';

export function ProductionConfigErrorPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12 text-foreground">
      <div
        role="alert"
        data-testid="production-config-error"
        className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 text-center shadow-sm sm:p-8"
      >
        <div className="mb-6 flex justify-center">
          <BrandLogo variant="full" size={36} />
        </div>
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
          Le site n&apos;est pas correctement configuré
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Le service de base de données et d&apos;authentification est
          indisponible pour le moment. Contactez l&apos;administrateur de la
          plateforme pour vérifier la configuration de l&apos;environnement.
        </p>
      </div>
    </div>
  );
}
