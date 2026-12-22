import {BookOpen, Home, Mic, User, Volume2} from 'lucide-react';
import {useEffect, useState} from 'react';
import {NavLink} from 'react-router-dom';
import {cn} from '@/src/lib/utils';
import {useAuth} from '@/src/hooks/useAuth';
import {useI18n} from '@/src/i18n';

type Item = {to: string; label: string; icon: typeof Home; end?: boolean; highlight?: boolean};

/** Barre de navigation fixe en bas de l'écran sur téléphone (masquée dès la largeur md). */
export function MobileBottomNav() {
  const {t} = useI18n();
  const {userId} = useAuth();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Masque la barre pendant la saisie pour qu'elle ne recouvre pas les boutons du formulaire.
  useEffect(() => {
    const isField = (el: EventTarget | null) =>
      el instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
    const onIn = (e: FocusEvent) => isField(e.target) && setKeyboardOpen(true);
    const onOut = () => setKeyboardOpen(false);
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => {
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
    };
  }, []);

  const items: Item[] = [
    {to: '/', label: t.nav.home, icon: Home, end: true},
    {to: '/dictionnaire', label: t.nav.dictionary, icon: BookOpen},
    {to: '/contribuer', label: t.nav.contribute, icon: Mic, highlight: true},
    {to: '/dis-le', label: t.nav.sayIt, icon: Volume2},
    userId
      ? {to: '/mon-compte', label: t.nav.myAccount, icon: User}
      : {to: '/connexion', label: t.nav.login, icon: User},
  ];

  return (
    <nav
      aria-label="Navigation rapide"
      data-testid="mobile-bottom-nav"
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden',
        keyboardOpen && 'hidden',
      )}
    >
      <ul className="mx-auto flex max-w-xl items-stretch justify-around">
        {items.map(({to, label, icon: Icon, end, highlight}) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({isActive}) =>
                cn(
                  'flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isActive ? 'text-primary' : 'text-muted-foreground',
                )
              }
            >
              {({isActive}) => (
                <>
                  <span
                    className={cn(
                      'flex h-7 w-12 items-center justify-center rounded-full',
                      highlight && 'bg-primary text-primary-foreground',
                      !highlight && isActive && 'bg-primary/10',
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="max-w-full truncate">{label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
