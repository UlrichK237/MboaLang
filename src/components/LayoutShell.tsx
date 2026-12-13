import {
  BookOpen,
  Home,
  Info,
  LogIn,
  Mic,
  Moon,
  PenSquare,
  Sun,
  WifiOff,
} from 'lucide-react';
import React from 'react';
import {Link, NavLink, useLocation} from 'react-router-dom';
import {BrandLogo} from '@/src/components/BrandLogo';
import {Button} from '@/src/components/ui/button';
import {useAuth} from '@/src/hooks/useAuth';
import {useOnlineStatus} from '@/src/hooks/useOnlineStatus';
import type {ThemeMode} from '@/src/hooks/useTheme';
import {useI18n} from '@/src/i18n';
import {canProposeLanguage} from '@/src/lib/lexicon/permissions';
import {cn} from '@/src/lib/utils';

interface LayoutShellProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  children: React.ReactNode;
}

const APP_ROUTES = [
  '/contribuer',
  '/langues/proposer',
  '/mes-langues',
  '/saisie-rapide',
  '/import',
  '/moderation',
  '/admin',
];

export const SHELL_PADDING_CLASS = 'px-4 sm:px-6 lg:px-8 xl:px-10';

export function getShellContainerMaxWidthClass(pathname: string): string {
  if (pathname === '/connexion' || pathname.startsWith('/connexion/')) {
    return 'max-w-[1600px]';
  }
  if (
    APP_ROUTES.some(
      (route) => pathname === route || pathname.startsWith(`${route}/`),
    )
  ) {
    return 'max-w-[1920px]';
  }
  return 'max-w-[1760px]';
}

export function LayoutShell({
  theme,
  onToggleTheme,
  children,
}: LayoutShellProps) {
  const {t, toggleLocale} = useI18n();
  const isOnline = useOnlineStatus();
  const {userId, globalRole, memberships} = useAuth();
  const {pathname} = useLocation();

  const canQuickEntry = Boolean(
    userId &&
      (globalRole === 'admin' ||
        globalRole === 'moderator' ||
        memberships.some(
          (m) => m.role === 'moderator' || m.role === 'steward',
        )),
  );
  const canModerate = canQuickEntry;
  const canBulkImport = Boolean(
    userId &&
      (globalRole === 'admin' ||
        memberships.some((m) => m.role === 'steward')),
  );
  const canPropose = canProposeLanguage({userId, globalRole});
  const canAccessAdmin = Boolean(
    userId &&
      (globalRole === 'admin' ||
        globalRole === 'moderator' ||
        memberships.some(
          (m) => m.role === 'moderator' || m.role === 'steward',
        )),
  );

  const containerMaxWidth = getShellContainerMaxWidthClass(pathname);
  const containerClass = cn(
    'mx-auto w-full',
    containerMaxWidth,
    SHELL_PADDING_CLASS,
  );

  const navLinkClass = ({isActive}: {isActive: boolean}) =>
    cn(
      'whitespace-nowrap shrink-0 border-b-2 py-1 text-sm font-medium transition-colors duration-150',
      isActive
        ? 'border-primary text-foreground'
        : 'border-transparent text-muted-foreground hover:text-foreground',
    );

  const mobileTabClass = ({isActive}: {isActive: boolean}) =>
    cn(
      'flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors',
      isActive ? 'text-primary' : 'text-muted-foreground',
    );

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Aller au contenu principal
      </a>
      <header className="border-b border-border bg-background">
        <div
          className={cn(
            containerClass,
            'flex h-14 items-center justify-between gap-3 sm:gap-8',
          )}
        >
          <Link
            to="/"
            aria-label={t.brand}
            className="whitespace-nowrap shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandLogo variant="full" size={32} />
          </Link>

          <nav
            aria-label="Navigation principale"
            className="hidden items-center gap-4 overflow-x-auto md:flex lg:gap-5"
          >
            <NavLink to="/" end className={navLinkClass}>
              {t.nav.home}
            </NavLink>
            <NavLink to="/dictionnaire" className={navLinkClass}>
              {t.nav.dictionary}
            </NavLink>
            <NavLink to="/contribuer" className={navLinkClass}>
              {t.nav.contribute}
            </NavLink>
            {canPropose && (
              <>
                <NavLink to="/langues/proposer" className={navLinkClass}>
                  {t.nav.proposeLanguage}
                </NavLink>
                <NavLink to="/mes-langues" className={navLinkClass}>
                  {t.nav.myLanguages}
                </NavLink>
              </>
            )}
            {canQuickEntry && (
              <NavLink to="/saisie-rapide" className={navLinkClass}>
                {t.nav.quickEntry}
              </NavLink>
            )}
            {canBulkImport && (
              <NavLink to="/import" className={navLinkClass}>
                {t.nav.bulkImport}
              </NavLink>
            )}
            {canModerate && (
              <NavLink to="/moderation" className={navLinkClass}>
                {t.nav.moderation}
              </NavLink>
            )}
            {canAccessAdmin && (
              <NavLink to="/admin" className={navLinkClass}>
                {t.nav.admin}
              </NavLink>
            )}
            <NavLink to="/a-propos" className={navLinkClass}>
              {t.nav.about}
            </NavLink>
          </nav>

          <div className="flex items-center shrink-0">
            <Link to="/connexion">
              <Button variant={userId ? 'secondary' : 'default'} size="sm">
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>{userId ? globalRole : t.nav.login}</span>
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {!isOnline && (
        <div
          role="status"
          className="border-b border-border bg-secondary py-2 text-center text-xs font-medium text-secondary-foreground"
        >
          <div className={containerClass}>
            <span className="inline-flex items-center gap-2">
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              {t.home.offlineBanner}
            </span>
          </div>
        </div>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className={cn(containerClass, 'flex-1 pb-20 pt-8 outline-none md:pb-12')}
      >
        {children}
      </main>

      <footer className="hidden border-t border-border bg-background py-6 md:block">
        <div
          className={cn(
            containerClass,
            'flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground',
          )}
        >
          <div className="flex flex-wrap items-center gap-2">
            <BrandLogo variant="mark" size={24} />
            <span aria-hidden="true">·</span>
            <span>{t.footer.notice}</span>
            <span aria-hidden="true">·</span>
            <span>{t.footer.license}</span>
            {canPropose && (
              <>
                <span aria-hidden="true">·</span>
                <Link
                  to="/langues/proposer"
                  className="underline hover:text-foreground"
                >
                  {t.nav.proposeLanguage}
                </Link>
                <span aria-hidden="true">·</span>
                <Link
                  to="/mes-langues"
                  className="underline hover:text-foreground"
                >
                  {t.nav.myLanguages}
                </Link>
              </>
            )}
            {canBulkImport && (
              <>
                <span aria-hidden="true">·</span>
                <Link to="/import" className="underline hover:text-foreground">
                  {t.nav.bulkImport}
                </Link>
              </>
            )}
            {canModerate && (
              <>
                <span aria-hidden="true">·</span>
                <Link
                  to="/moderation"
                  className="underline hover:text-foreground"
                >
                  {t.nav.moderation}
                </Link>
              </>
            )}
            {canAccessAdmin && (
              <>
                <span aria-hidden="true">·</span>
                <Link to="/admin" className="underline hover:text-foreground">
                  {t.nav.admin}
                </Link>
                <span aria-hidden="true">·</span>
                <Link
                  to="/typo-test"
                  className="underline hover:text-foreground"
                >
                  {t.nav.typoTest}
                </Link>
              </>
            )}
            <span aria-hidden="true">·</span>
            <Link to="/legal" className="underline hover:text-foreground">
              {t.nav.legal}
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {theme === 'dark'
                  ? t.actions.toggleThemeLight
                  : t.actions.toggleThemeDark}
              </span>
            </button>
            <button
              type="button"
              onClick={toggleLocale}
              className="min-h-[36px] rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted cursor-pointer"
            >
              {t.actions.switchLang}
            </button>
          </div>
        </div>
      </footer>

      <nav
        aria-label="Navigation mobile"
        className={cn(
          'fixed bottom-0 left-0 right-0 z-40 grid h-14 border-t border-border bg-background/95 backdrop-blur-md md:hidden',
          canQuickEntry ? 'grid-cols-6' : 'grid-cols-5',
        )}
      >
        <NavLink to="/" end className={mobileTabClass}>
          <Home className="h-4 w-4" aria-hidden="true" />
          <span>{t.nav.home}</span>
        </NavLink>
        <NavLink to="/dictionnaire" className={mobileTabClass}>
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>Dico</span>
        </NavLink>
        <NavLink to="/contribuer" className={mobileTabClass}>
          <Mic className="h-4 w-4" aria-hidden="true" />
          <span>{t.nav.contribute}</span>
        </NavLink>
        {canQuickEntry && (
          <NavLink to="/saisie-rapide" className={mobileTabClass}>
            <PenSquare className="h-4 w-4" aria-hidden="true" />
            <span>Saisie</span>
          </NavLink>
        )}
        <NavLink to="/a-propos" className={mobileTabClass}>
          <Info className="h-4 w-4" aria-hidden="true" />
          <span>{t.nav.about}</span>
        </NavLink>
        <NavLink to="/connexion" className={mobileTabClass}>
          <LogIn className="h-4 w-4" aria-hidden="true" />
          <span>{userId ? globalRole : 'Compte'}</span>
        </NavLink>
      </nav>
    </div>
  );
}
