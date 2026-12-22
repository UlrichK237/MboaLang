import {
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {Link, NavLink, useLocation, useNavigate} from 'react-router-dom';
import {BrandLogo} from '@/src/components/BrandLogo';
import {Button} from '@/src/components/ui/button';
import {useAuth} from '@/src/hooks/useAuth';
import {useOnlineStatus} from '@/src/hooks/useOnlineStatus';
import type {ThemeMode} from '@/src/hooks/useTheme';
import {useI18n} from '@/src/i18n';
import {canProposeLanguage} from '@/src/lib/lexicon/permissions';
import type {GlobalRole} from '@/src/lib/lexicon/types';
import {MobileBottomNav} from '@/src/components/MobileBottomNav';
import {cn} from '@/src/lib/utils';

interface LayoutShellProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  children: React.ReactNode;
}

export const SHELL_MAX_WIDTH = 'max-w-[1920px]';

export const SHELL_PADDING_CLASS = 'px-4 sm:px-6 lg:px-8 xl:px-10';

export const SHELL_CONTAINER_CLASS = `mx-auto w-full ${SHELL_MAX_WIDTH} ${SHELL_PADDING_CLASS}`;

export const HEADER_CONTAINER_CLASS = SHELL_CONTAINER_CLASS;

const ROLE_LABELS_FR: Record<GlobalRole, string> = {
  visitor: 'Visiteur',
  contributor: 'Contributeur',
  moderator: 'Modérateur',
  admin: 'Administrateur',
};

const ROLE_LABELS_EN: Record<GlobalRole, string> = {
  visitor: 'Visitor',
  contributor: 'Contributor',
  moderator: 'Moderator',
  admin: 'Administrator',
};

function getUserInitial(displayName: string, email: string | null): string {
  const source = (displayName || email || 'M').trim();
  return (source[0] ?? 'M').toUpperCase();
}

export function LayoutShell({
  theme,
  onToggleTheme,
  children,
}: LayoutShellProps) {
  const {t, locale, toggleLocale} = useI18n();
  const isOnline = useOnlineStatus();
  const {userId, email, displayName, globalRole, memberships, signOut} =
    useAuth();
  const {pathname} = useLocation();
  const navigate = useNavigate();
  const contactEmail = (import.meta.env.VITE_CONTACT_EMAIL ?? '').trim();
  const isAuthRoute =
    pathname === '/connexion' || pathname.startsWith('/connexion/');
  const roleDisplay =
    locale === 'fr' ? ROLE_LABELS_FR[globalRole] : ROLE_LABELS_EN[globalRole];

  const [manageOpen, setManageOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const manageRef = useRef<HTMLDivElement | null>(null);
  const manageTriggerRef = useRef<HTMLButtonElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);
  const accountTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileDrawerCloseRef = useRef<HTMLButtonElement | null>(null);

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

  const hasTeamAccess =
    canQuickEntry || canBulkImport || canModerate || canAccessAdmin;
  const isManageRouteActive = [
    '/saisie-rapide',
    '/import',
    '/moderation',
    '/admin',
  ].some((r) => pathname === r || pathname.startsWith(`${r}/`));
  const isAccountRouteActive = [
    '/mon-compte',
    '/mes-langues',
    '/langues/proposer',
  ].some((r) => pathname === r || pathname.startsWith(`${r}/`));

  const userInitial = getUserInitial(displayName, email);

  // Ferme menus et tiroir lors d'un changement de page
  useEffect(() => {
    setManageOpen(false);
    setAccountOpen(false);
    setMobileDrawerOpen(false);
  }, [pathname]);

  // Fermeture au clic extérieur pour les menus déroulants
  useEffect(() => {
    if (!manageOpen && !accountOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (manageOpen && manageRef.current && !manageRef.current.contains(target)) {
        setManageOpen(false);
      }
      if (
        accountOpen &&
        accountRef.current &&
        !accountRef.current.contains(target)
      ) {
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [manageOpen, accountOpen]);

  // Fermeture au clavier (Échap) avec restauration du focus
  useEffect(() => {
    if (!manageOpen && !accountOpen && !mobileDrawerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (mobileDrawerOpen) {
        setMobileDrawerOpen(false);
        mobileMenuTriggerRef.current?.focus();
      } else if (manageOpen) {
        setManageOpen(false);
        manageTriggerRef.current?.focus();
      } else if (accountOpen) {
        setAccountOpen(false);
        accountTriggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [manageOpen, accountOpen, mobileDrawerOpen]);

  // Focus sur le bouton de fermeture à l'ouverture du tiroir mobile
  useEffect(() => {
    if (mobileDrawerOpen) {
      mobileDrawerCloseRef.current?.focus();
    }
  }, [mobileDrawerOpen]);

  const handleSignOut = async () => {
    setAccountOpen(false);
    setMobileDrawerOpen(false);
    await signOut();
    navigate('/connexion');
  };

  const navLinkClass = ({isActive}: {isActive: boolean}) =>
    cn(
      'whitespace-nowrap shrink-0 border-b-2 py-1 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-xs',
      isActive
        ? 'border-primary text-foreground'
        : 'border-transparent text-muted-foreground hover:text-foreground',
    );

  const dropdownItemClass = ({isActive}: {isActive: boolean}) =>
    cn(
      'flex min-h-[40px] w-full items-center rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      isActive
        ? 'bg-primary/10 text-primary'
        : 'text-foreground hover:bg-muted',
    );

  const drawerLinkClass = ({isActive}: {isActive: boolean}) =>
    cn(
      'flex min-h-[44px] w-full min-w-0 items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      isActive
        ? 'bg-primary/10 text-primary'
        : 'text-foreground hover:bg-muted',
    );

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Aller au contenu principal
      </a>

      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
        <div
          className={cn(
            SHELL_CONTAINER_CLASS,
            'flex h-14 items-center justify-between gap-3 lg:gap-8',
          )}
        >
          {/* Zone 1 : Logo (toujours visible, ne déborde pas à 360px) */}
          <Link
            to="/"
            aria-label={t.brand}
            className="whitespace-nowrap shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandLogo variant="full" size={32} />
          </Link>

          {/* Zone 2 : Liens publics + menu déroulant "Gérer" pour l'équipe */}
          <nav
            aria-label="Navigation principale"
            className="hidden items-center gap-3 md:flex lg:gap-6"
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
            <NavLink to="/dis-le" className={navLinkClass}>
              {t.nav.sayIt}
            </NavLink>
            <NavLink to="/a-propos" className={navLinkClass}>
              {t.nav.about}
            </NavLink>

            {hasTeamAccess && (
              <div ref={manageRef} className="relative shrink-0">
                <button
                  ref={manageTriggerRef}
                  type="button"
                  data-testid="nav-manage-trigger"
                  aria-haspopup="menu"
                  aria-expanded={manageOpen}
                  aria-controls="desktop-manage-menu"
                  onClick={() => {
                    setManageOpen((prev) => !prev);
                    setAccountOpen(false);
                  }}
                  className={cn(
                    'inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 px-1 py-1 text-sm font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-xs',
                    isManageRouteActive || manageOpen
                      ? 'border-primary text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span>{t.nav.manage}</span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 transition-transform duration-150',
                      manageOpen && 'rotate-180',
                    )}
                    aria-hidden="true"
                  />
                </button>

                <div
                  id="desktop-manage-menu"
                  role="menu"
                  aria-label={t.nav.manage}
                  hidden={!manageOpen}
                  className="absolute left-0 top-full z-50 mt-2 w-56 rounded-xl border border-border bg-card p-1.5 shadow-lg"
                >
                  {canQuickEntry && (
                    <NavLink
                      to="/saisie-rapide"
                      role="menuitem"
                      className={dropdownItemClass}
                      onClick={() => setManageOpen(false)}
                    >
                      {t.nav.quickEntry}
                    </NavLink>
                  )}
                  {canBulkImport && (
                    <NavLink
                      to="/import"
                      role="menuitem"
                      className={dropdownItemClass}
                      onClick={() => setManageOpen(false)}
                    >
                      {t.nav.bulkImport}
                    </NavLink>
                  )}
                  {canModerate && (
                    <NavLink
                      to="/moderation"
                      role="menuitem"
                      className={dropdownItemClass}
                      onClick={() => setManageOpen(false)}
                    >
                      {t.nav.moderation}
                    </NavLink>
                  )}
                  {canAccessAdmin && (
                    <NavLink
                      to="/admin"
                      role="menuitem"
                      className={dropdownItemClass}
                      onClick={() => setManageOpen(false)}
                    >
                      {t.nav.admin}
                    </NavLink>
                  )}
                </div>
              </div>
            )}
          </nav>

          {/* Zone 3 : Compte (desktop) + bouton menu unique (mobile) */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex md:items-center">
              {userId ? (
                <div ref={accountRef} className="relative">
                  <button
                    ref={accountTriggerRef}
                    type="button"
                    data-testid="nav-account-trigger"
                    aria-haspopup="menu"
                    aria-expanded={accountOpen}
                    aria-controls="desktop-account-menu"
                    onClick={() => {
                      setAccountOpen((prev) => !prev);
                      setManageOpen(false);
                    }}
                    className={cn(
                      'inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isAccountRouteActive || accountOpen
                        ? 'border-primary/40 bg-primary/10 text-foreground'
                        : 'border-border bg-background text-foreground hover:bg-muted',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
                    >
                      {userInitial}
                    </span>
                    <span>{t.nav.myAccount}</span>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 text-muted-foreground transition-transform duration-150',
                        accountOpen && 'rotate-180',
                      )}
                      aria-hidden="true"
                    />
                  </button>

                  <div
                    id="desktop-account-menu"
                    role="menu"
                    aria-label={t.nav.myAccount}
                    hidden={!accountOpen}
                    className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-border bg-card p-1.5 shadow-lg"
                  >
                    <div className="border-b border-border px-3 py-2">
                      <p className="truncate text-sm font-medium text-foreground">
                        {displayName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {roleDisplay}
                        {email ? ` · ${email}` : ''}
                      </p>
                    </div>
                    <div className="py-1">
                      <NavLink
                        to="/mon-compte"
                        role="menuitem"
                        className={dropdownItemClass}
                        onClick={() => setAccountOpen(false)}
                      >
                        {t.nav.myAccount}
                      </NavLink>
                      {canPropose && (
                        <>
                          <NavLink
                            to="/mes-langues"
                            role="menuitem"
                            className={dropdownItemClass}
                            onClick={() => setAccountOpen(false)}
                          >
                            {t.nav.myLanguages}
                          </NavLink>
                          <NavLink
                            to="/langues/proposer"
                            role="menuitem"
                            className={dropdownItemClass}
                            onClick={() => setAccountOpen(false)}
                          >
                            {t.nav.proposeLanguage}
                          </NavLink>
                        </>
                      )}
                    </div>
                    <div className="border-t border-border pt-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleSignOut()}
                        className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-destructive transition-colors hover:bg-muted cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{t.nav.signOut}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : !isAuthRoute ? (
                <Link to="/connexion">
                  <Button variant="default" size="sm" className="whitespace-nowrap">
                    {t.nav.login}
                  </Button>
                </Link>
              ) : null}
            </div>

            {/* Un seul bouton menu sur mobile */}
            <button
              ref={mobileMenuTriggerRef}
              type="button"
              data-testid="mobile-menu-trigger"
              aria-expanded={mobileDrawerOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileDrawerOpen ? t.actions.close : t.nav.menu}
              onClick={() => setMobileDrawerOpen((prev) => !prev)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted cursor-pointer md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {mobileDrawerOpen ? (
                <X className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="whitespace-nowrap">{t.nav.menu}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Tiroir mobile avec les 3 groupes séparés par des titres */}
      {mobileDrawerOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navigation"
          className="fixed inset-0 z-50 md:hidden"
        >
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <nav
            aria-label="Navigation mobile"
            className="fixed inset-y-0 right-0 flex w-full max-w-xs flex-col overflow-y-auto border-l border-border bg-background shadow-xl"
          >
            <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
              <Link
                to="/"
                aria-label={t.brand}
                onClick={() => setMobileDrawerOpen(false)}
                className="shrink-0"
              >
                <BrandLogo variant="full" size={28} />
              </Link>
              <button
                ref={mobileDrawerCloseRef}
                type="button"
                aria-label={t.actions.close}
                onClick={() => {
                  setMobileDrawerOpen(false);
                  mobileMenuTriggerRef.current?.focus();
                }}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border text-foreground hover:bg-muted cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-6 px-4 py-5">
              {/* Groupe 1 : Liens publics */}
              <section aria-labelledby="drawer-group-public">
                <h2
                  id="drawer-group-public"
                  className="px-3 text-xs font-semibold text-muted-foreground"
                >
                  {t.nav.navigationGroup}
                </h2>
                <div className="mt-2 space-y-1">
                  <NavLink
                    to="/"
                    end
                    className={drawerLinkClass}
                    onClick={() => setMobileDrawerOpen(false)}
                  >
                    <span className="truncate">{t.nav.home}</span>
                  </NavLink>
                  <NavLink
                    to="/dictionnaire"
                    className={drawerLinkClass}
                    onClick={() => setMobileDrawerOpen(false)}
                  >
                    <span className="truncate">{t.nav.dictionary}</span>
                  </NavLink>
                  <NavLink
                    to="/contribuer"
                    className={drawerLinkClass}
                    onClick={() => setMobileDrawerOpen(false)}
                  >
                    <span className="truncate">{t.nav.contribute}</span>
                  </NavLink>
                  <NavLink
                    to="/dis-le"
                    className={drawerLinkClass}
                    onClick={() => setMobileDrawerOpen(false)}
                  >
                    <span className="truncate">{t.nav.sayIt}</span>
                  </NavLink>
                  <NavLink
                    to="/a-propos"
                    className={drawerLinkClass}
                    onClick={() => setMobileDrawerOpen(false)}
                  >
                    <span className="truncate">{t.nav.about}</span>
                  </NavLink>
                </div>
              </section>

              {/* Groupe 2 : Gérer (équipe uniquement) */}
              {hasTeamAccess && (
                <section
                  aria-labelledby="drawer-group-manage"
                  className="border-t border-border pt-5"
                >
                  <h2
                    id="drawer-group-manage"
                    className="px-3 text-xs font-semibold text-muted-foreground"
                  >
                    {t.nav.manage}
                  </h2>
                  <div className="mt-2 space-y-1">
                    {canQuickEntry && (
                      <NavLink
                        to="/saisie-rapide"
                        className={drawerLinkClass}
                        onClick={() => setMobileDrawerOpen(false)}
                      >
                        <span className="truncate">{t.nav.quickEntry}</span>
                      </NavLink>
                    )}
                    {canBulkImport && (
                      <NavLink
                        to="/import"
                        className={drawerLinkClass}
                        onClick={() => setMobileDrawerOpen(false)}
                      >
                        <span className="truncate">{t.nav.bulkImport}</span>
                      </NavLink>
                    )}
                    {canModerate && (
                      <NavLink
                        to="/moderation"
                        className={drawerLinkClass}
                        onClick={() => setMobileDrawerOpen(false)}
                      >
                        <span className="truncate">{t.nav.moderation}</span>
                      </NavLink>
                    )}
                    {canAccessAdmin && (
                      <NavLink
                        to="/admin"
                        className={drawerLinkClass}
                        onClick={() => setMobileDrawerOpen(false)}
                      >
                        <span className="truncate">{t.nav.admin}</span>
                      </NavLink>
                    )}
                  </div>
                </section>
              )}

              {/* Groupe 3 : Mon compte / Se connecter */}
              <section
                aria-labelledby="drawer-group-account"
                className="border-t border-border pt-5"
              >
                <h2
                  id="drawer-group-account"
                  className="px-3 text-xs font-semibold text-muted-foreground"
                >
                  {userId ? t.nav.myAccount : t.nav.accountGroup}
                </h2>
                {userId ? (
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center gap-2.5 px-3 py-2">
                      <span
                        aria-hidden="true"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
                      >
                        {userInitial}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {displayName}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {roleDisplay}
                        </p>
                      </div>
                    </div>
                    <NavLink
                      to="/mon-compte"
                      className={drawerLinkClass}
                      onClick={() => setMobileDrawerOpen(false)}
                    >
                      <span className="truncate">{t.nav.myAccount}</span>
                    </NavLink>
                    {canPropose && (
                      <>
                        <NavLink
                          to="/mes-langues"
                          className={drawerLinkClass}
                          onClick={() => setMobileDrawerOpen(false)}
                        >
                          <span className="truncate">{t.nav.myLanguages}</span>
                        </NavLink>
                        <NavLink
                          to="/langues/proposer"
                          className={drawerLinkClass}
                          onClick={() => setMobileDrawerOpen(false)}
                        >
                          <span className="truncate">
                            {t.nav.proposeLanguage}
                          </span>
                        </NavLink>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="flex min-h-[44px] w-full min-w-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-destructive transition-colors hover:bg-muted cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t.nav.signOut}</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 px-1">
                    <Link
                      to="/connexion"
                      onClick={() => setMobileDrawerOpen(false)}
                      className="block w-full"
                    >
                      <Button className="min-h-[44px] w-full">
                        {t.nav.login}
                      </Button>
                    </Link>
                  </div>
                )}
              </section>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-4">
              <button
                type="button"
                onClick={onToggleTheme}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted cursor-pointer"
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
                className="min-h-[44px] rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted cursor-pointer"
              >
                {t.actions.switchLang}
              </button>
            </div>
          </nav>
        </div>
      )}

      {!isOnline && (
        <div
          role="status"
          className="border-b border-border bg-secondary py-2 text-center text-xs font-medium text-secondary-foreground"
        >
          <div className={SHELL_CONTAINER_CLASS}>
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
        className={cn(SHELL_CONTAINER_CLASS, 'flex-1 pb-12 pt-8 outline-none max-md:pb-[calc(6rem+env(safe-area-inset-bottom))]')}
      >
        {children}
      </main>

      <footer className="border-t border-border bg-background py-6">
        <div
          className={cn(
            SHELL_CONTAINER_CLASS,
            'flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground',
          )}
        >
          <div className="flex flex-wrap items-center gap-3">
            <BrandLogo variant="mark" size={24} />
            <span aria-hidden="true">·</span>
            <span>{t.footer.notice}</span>
            <span aria-hidden="true">·</span>
            <span>{t.footer.license}</span>
            <span aria-hidden="true">·</span>
            <Link to="/a-propos" className="underline hover:text-foreground">
              {t.nav.about}
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/legal" className="underline hover:text-foreground">
              {t.nav.legal}
            </Link>
            {contactEmail && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={`mailto:${contactEmail}`}
                  className="underline hover:text-foreground"
                >
                  {t.nav.contact}
                </a>
              </>
            )}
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
      <MobileBottomNav />
    </div>
  );
}
