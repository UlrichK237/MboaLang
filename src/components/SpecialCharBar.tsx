import {normalizeNFC} from '@/src/lib/lexicon/unicode';

const COMBINING_MARKS = new Set([
  '\u0301',
  '\u0300',
  '\u0302',
  '\u030C',
  '\u0304',
  '\u0303',
]);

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
  if (COMBINING_MARKS.has(ch)) {
    return `◌${ch}`;
  }
  return ch;
}

interface SpecialCharBarProps {
  characters: string[];
  activeFieldLabel?: string;
  onInsert: (char: string) => void;
}

export function SpecialCharBar({
  characters,
  activeFieldLabel,
  onInsert,
}: SpecialCharBarProps) {
  if (characters.length === 0) {
    return null;
  }

  return (
    <div
      className="rounded-xl border border-border bg-card p-3"
      role="region"
      aria-label="Barre de caractères spéciaux"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Caractères spéciaux de la langue</span>
        {activeFieldLabel && (
          <span>
            Champ actif :{' '}
            <strong className="font-medium text-foreground">
              {normalizeNFC(activeFieldLabel)}
            </strong>
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {characters.map((ch, idx) => (
          <button
            key={`${ch}-${idx}`}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onInsert(ch)}
            aria-label={`Insérer ${formatSpecialCharLabel(ch)}`}
            className="font-target min-h-[44px] min-w-[44px] rounded-lg border border-border bg-background px-2.5 text-lg text-foreground transition-colors hover:bg-muted active:scale-95 cursor-pointer"
          >
            {formatSpecialCharLabel(ch)}
          </button>
        ))}
      </div>
    </div>
  );
}
