import {cn} from '@/src/lib/utils';

type BrandLogoProps = {
  /** "mark" = symbole seul, "full" = symbole + nom. */
  variant?: 'mark' | 'full';
  /** Taille du symbole en pixels. */
  size?: number;
  className?: string;
};

/**
 * Logo MboaLang : bulle de dialogue (la parole) + barres d'onde sonore (la voix).
 * Couleurs via les tokens du thème (clair et sombre). Nécessite dans @theme :
 * --color-gold: #e3a83b; --color-gold-ink: #7a4e0c;
 */
export function BrandLogo({variant = 'full', size = 36, className}: BrandLogoProps) {
  const isFull = variant === 'full';
  const mark = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      className="shrink-0"
      role={isFull ? undefined : 'img'}
      aria-label={isFull ? undefined : 'MboaLang'}
      aria-hidden={isFull ? true : undefined}
    >
      <rect x="8" y="8" width="80" height="64" rx="24" className="fill-primary dark:fill-[#3a8f69]" />
      <path d="M24 62h24L24 88z" className="fill-primary dark:fill-[#3a8f69]" />
      <rect x="26" y="32" width="8" height="16" rx="4" fill="#fff" />
      <rect x="38" y="24" width="8" height="32" rx="4" fill="#fff" />
      <rect x="50" y="28" width="8" height="24" rx="4" className="fill-gold" />
      <rect x="62" y="34" width="8" height="12" rx="4" fill="#fff" />
    </svg>
  );

  if (!isFull) {
    return <span className={cn('inline-flex', className)}>{mark}</span>;
  }

  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      {mark}
      <span
        className="font-display leading-none tracking-tight"
        style={{fontSize: Math.round(size * 0.62)}}
      >
        <span className="font-bold text-primary dark:text-foreground">Mboa</span>
        <span className="font-semibold text-gold-ink dark:text-gold">Lang</span>
      </span>
    </span>
  );
}
