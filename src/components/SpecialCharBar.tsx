import {normalizeNFC} from '@/src/lib/lexicon/unicode';

const TONE_NAMES: Record<string, string> = {
  '\u0301': 'ton haut',
  '\u0300': 'ton bas',
  '\u0302': 'ton descendant',
  '\u030C': 'ton montant',
  '\u0304': 'ton moyen',
  '\u0303': 'ton nasal',
};

export function getToneAccessibleLabel(ch: string): string {
  const nfd = ch.normalize('NFD');
  return TONE_NAMES[ch] ?? TONE_NAMES[nfd] ?? 'signe tonal';
}

export function isToneCharacter(ch: string): boolean {
  return ch in TONE_NAMES || /^\p{Mn}+$/u.test(ch);
}

export function insertCharacterAtCursor(
  currentValue: string,
  char: string,
  selectionStart: number | null,
  selectionEnd: number | null,
): {nextValue: string; nextCursor: number} {
  const start = selectionStart ?? currentValue.length;
  const end = selectionEnd ?? currentValue.length;
  const rawNext =
    currentValue.slice(0, start) + char + currentValue.slice(end);
  const nextValue = rawNext.normalize('NFC');
  const delta = nextValue.length - currentValue.length;
  const nextCursor = Math.max(0, start + (delta > 0 ? delta : char.length));
  return {nextValue, nextCursor};
}

export function formatSpecialCharLabel(ch: string): string {
  if (isToneCharacter(ch)) {
    return normalizeNFC(`a${ch}`);
  }
  return ch;
}

interface SpecialCharBarProps {
  characters: string[];
  onInsert: (char: string) => void;
}

export function SpecialCharBar({characters, onInsert}: SpecialCharBarProps) {
  if (characters.length === 0) {
    return null;
  }

  const letters = characters.filter((ch) => !isToneCharacter(ch));
  const tones = characters.filter((ch) => isToneCharacter(ch));

  return (
    <div
      className="space-y-2.5 rounded-xl border border-border bg-card p-3"
      role="region"
      aria-label="Barre de caractères spéciaux"
    >
      {letters.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Lettres</p>
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1">
            {letters.map((ch, idx) => (
              <button
                key={`letter-${ch}-${idx}`}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onInsert(ch)}
                title={`Lettre ${ch}`}
                aria-label={`Insérer ${ch}`}
                className="font-target flex h-10 min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-border bg-background px-2.5 text-lg text-foreground transition-colors hover:bg-muted active:scale-95 cursor-pointer"
              >
                {ch}
              </button>
            ))}
          </div>
        </div>
      )}

      {tones.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Tons</p>
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1">
            {tones.map((ch, idx) => {
              const toneLabel = getToneAccessibleLabel(ch);
              return (
                <button
                  key={`tone-${ch}-${idx}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onInsert(ch)}
                  title={toneLabel}
                  aria-label={`Insérer ${toneLabel}`}
                  className="font-target flex h-10 min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-border bg-background px-2.5 text-lg text-foreground transition-colors hover:bg-muted active:scale-95 cursor-pointer"
                >
                  {formatSpecialCharLabel(ch)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
