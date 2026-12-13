import {ShieldAlert} from 'lucide-react';
import React from 'react';
import {Link, Navigate, useLocation} from 'react-router-dom';
import {Button} from '@/src/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/src/components/ui/card';
import {useAuth} from '@/src/hooks/useAuth';
import {useI18n} from '@/src/i18n';
import type {GlobalRole, LanguageMemberRole} from '@/src/lib/lexicon/types';

interface RequireRoleProps {
  allowedGlobalRoles: GlobalRole[];
  allowedLanguageRoles?: LanguageMemberRole[];
  children: React.ReactNode;
}

export function RequireRole({
  allowedGlobalRoles,
  allowedLanguageRoles,
  children,
}: RequireRoleProps) {
  const {locale} = useI18n();
  const isFr = locale === 'fr';
  const location = useLocation();
  const {loading, userId, globalRole, memberships} = useAuth();

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-20 animate-pulse rounded-xl border border-border bg-card" />
        <div className="h-64 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    );
  }

  if (!userId) {
    const redirectTarget = `${location.pathname}${location.search}`;
    return (
      <Navigate
        to={`/connexion?redirect=${encodeURIComponent(redirectTarget)}`}
        replace
      />
    );
  }

  const hasGlobalAccess = allowedGlobalRoles.includes(globalRole);
  const hasLanguageAccess = Boolean(
    allowedLanguageRoles &&
      allowedLanguageRoles.length > 0 &&
      memberships.some((m) => allowedLanguageRoles.includes(m.role)),
  );

  if (!hasGlobalAccess && !hasLanguageAccess) {
    return (
      <div className="py-8">
        <Card data-testid="require-role-forbidden" className="w-full max-w-xl">
          <CardHeader>
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              <CardTitle className="font-display text-xl">
                {isFr ? 'Accès réservé' : 'Restricted access'}
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p>
              {isFr
                ? 'Votre compte ne dispose pas des autorisations nécessaires pour accéder à cet espace.'
                : 'Your account does not have the required permissions to access this page.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link to="/">
                <Button variant="outline">
                  {isFr ? 'Retour à l’accueil' : 'Back to home'}
                </Button>
              </Link>
              <Link to="/mon-compte">
                <Button variant="ghost">
                  {isFr ? 'Mon compte' : 'My account'}
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
