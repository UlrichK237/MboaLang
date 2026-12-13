import {Moon, RotateCcw, ShieldAlert, Sun} from 'lucide-react';
import {useMemo, useState} from 'react';
import {Link, Navigate} from 'react-router-dom';
import {Button} from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import {Input} from '@/src/components/ui/input';
import {Label} from '@/src/components/ui/label';
import {useAuth} from '@/src/hooks/useAuth';
import type {ThemeMode} from '@/src/hooks/useTheme';
import {useI18n} from '@/src/i18n';
import {inspectCodepoints, normalizeNFC} from '@/src/lib/lexicon/unicode';

const BASE_GLYPHS = [
  {lower: 'ɛ', upper: 'Ɛ', name: 'Epsilon ouvert'},
  {lower: 'ɔ', upper: 'Ɔ', name: 'O ouvert'},
  {lower: 'ŋ', upper: 'Ŋ', name: 'Eng (nasale vélaire)'},
  {lower: 'ɓ', upper: 'Ɓ', name: 'B implosif'},
  {lower: 'ɗ', upper: 'Ɗ', name: 'D implosif'},
  {lower: 'ə', upper: 'Ə', name: 'Schwa'},
  {lower: 'ʉ', upper: 'Ʉ', name: 'U barré'},
];

const TONE_MARKS = [
  {label: 'Haut', mark: '\u0301', preview: '◌́'},
  {label: 'Bas', mark: '\u0300', preview: '◌̀'},
  {label: 'Tombant', mark: '\u0302', preview: '◌̂'},
  {label: 'Montant', mark: '\u030C', preview: '◌̌'},
  {label: 'Moyen', mark: '\u0304', preview: '◌̄'},
  {label: 'Nasal', mark: '\u0303', preview: '◌̃'},
];

const TONE_BASES = ['ɛ', 'ɔ', 'ə', 'ʉ', 'a', 'e', 'i', 'o', 'u', 'ŋ'];

const QUICK_BUTTONS = [
  'ɛ',
  'ɔ',
  'ŋ',
  'ɓ',
  'ɗ',
  'ə',
  'ʉ',
  'Ɛ',
  'Ɔ',
  'Ŋ',
  'Ɓ',
  'Ɗ',
  'Ə',
  'Ʉ',
  '\u0301',
  '\u0300',
  '\u0302',
  '\u030C',
  '\u0304',
  '\u0303',
];

interface TypoTestPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function TypoTestPage({theme, onToggleTheme}: TypoTestPageProps) {
  const {t} = useI18n();
  const {loading: authLoading, userId, globalRole} = useAuth();
  const [sampleText, setSampleText] = useState('ɛ́ ɔ̀ ŋ̌ ɓə́ ɗʉ̂ Ɛ̄ Ɔ̃');
  const [weightMode, setWeightMode] = useState<'normal' | 'bold'>('normal');

  const nfcText = useMemo(() => normalizeNFC(sampleText), [sampleText]);
  const nfcPoints = useMemo(
    () => inspectCodepoints(sampleText, 'NFC'),
    [sampleText],
  );
  const nfdPoints = useMemo(
    () => inspectCodepoints(sampleText, 'NFD'),
    [sampleText],
  );

  if (authLoading) {
    return (
      <div className="space-y-6">
        <div className="h-24 animate-pulse rounded-xl border border-border bg-card" />
        <div className="h-64 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    );
  }

  if (!userId) {
    return <Navigate to="/connexion?redirect=%2Ftypo-test" replace />;
  }

  if (globalRole !== 'admin') {
    return (
      <div className="mx-auto max-w-xl py-8">
        <Card data-testid="typo-test-forbidden">
          <CardHeader>
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              <CardTitle className="font-display text-xl">
                Accès réservé aux administrateurs
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p>
              Cet outil technique de test typographique est réservé à
              l&apos;administration de la plateforme.
            </p>
            <Link to="/">
              <Button variant="outline">Retour à l&apos;accueil</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const insertChar = (ch: string) => {
    setSampleText((prev) => normalizeNFC(prev + ch));
  };

  return (
    <div className="space-y-8">
      {/* En-tête de la page de test typographique avec bascule clair/sombre directe */}
      <section className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground">
            {t.typo.kicker}
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            {t.typo.title}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t.typo.subtitle}
          </p>
          <p className="text-xs font-medium text-foreground">
            {t.typo.fontNotice}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={onToggleTheme}>
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {theme === 'dark'
                ? t.actions.toggleThemeLight
                : t.actions.toggleThemeDark}
            </span>
          </Button>
          <div className="flex items-center rounded-lg border border-border bg-muted p-1">
            <button
              type="button"
              onClick={() => setWeightMode('normal')}
              className={`min-h-[36px] rounded-md px-3 text-xs font-medium transition-colors cursor-pointer ${
                weightMode === 'normal'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Regular 400
            </button>
            <button
              type="button"
              onClick={() => setWeightMode('bold')}
              className={`min-h-[36px] rounded-md px-3 text-xs font-medium transition-colors cursor-pointer ${
                weightMode === 'bold'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Bold 700
            </button>
          </div>
        </div>
      </section>

      {/* 1. Caractères de base */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">
            {t.typo.baseCharsTitle}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {BASE_GLYPHS.map((item) => (
              <div
                key={item.lower}
                className="rounded-lg border border-border bg-background p-4 text-center"
              >
                <p
                  className={`font-target text-3xl text-foreground sm:text-4xl ${
                    weightMode === 'bold' ? 'font-bold' : 'font-normal'
                  }`}
                >
                  {item.lower} {item.upper}
                </p>
                <p className="mt-2 text-xs font-medium text-foreground">
                  {item.name}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                  U+
                  {item.lower
                    .codePointAt(0)
                    ?.toString(16)
                    .toUpperCase()
                    .padStart(4, '0')}
                  {' / U+'}
                  {item.upper
                    .codePointAt(0)
                    ?.toString(16)
                    .toUpperCase()
                    .padStart(4, '0')}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 2. Matrice des diacritiques combinants */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">
            {t.typo.tonesTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Ton / Marque</th>
                {TONE_BASES.map((base) => (
                  <th
                    key={base}
                    className="font-target px-2 py-2 text-center text-base font-normal text-foreground"
                  >
                    {base}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {TONE_MARKS.map((tone) => (
                <tr key={tone.label}>
                  <td className="py-3 pr-4 text-xs font-medium text-muted-foreground">
                    {tone.label} ({tone.preview})
                  </td>
                  {TONE_BASES.map((base) => {
                    const combined = (base + tone.mark).normalize('NFC');
                    return (
                      <td
                        key={`${tone.label}-${base}`}
                        className={`font-target px-2 py-3 text-center text-2xl text-foreground ${
                          weightMode === 'bold' ? 'font-bold' : 'font-normal'
                        }`}
                      >
                        {combined}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <td className="py-3 pr-4 text-xs font-medium text-muted-foreground">
                  Double (nasal + haut/bas)
                </td>
                {TONE_BASES.map((base) => {
                  const isVowel = base !== 'ŋ';
                  const combined = isVowel
                    ? (base + '\u0303\u0301').normalize('NFC')
                    : '—';
                  return (
                    <td
                      key={`double-${base}`}
                      className={`font-target px-2 py-3 text-center text-2xl text-foreground ${
                        weightMode === 'bold' ? 'font-bold' : 'font-normal'
                      }`}
                    >
                      {combined}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* 3. Banc d'essai interactif + codepoints NFC/NFD */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">
            {t.typo.interactiveTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="typo-sandbox">{t.typo.interactiveTitle}</Label>
            <div className="flex gap-2">
              <Input
                id="typo-sandbox"
                value={sampleText}
                onChange={(e) => setSampleText(e.target.value)}
                placeholder={t.typo.interactivePlaceholder}
                className={`font-target text-xl ${
                  weightMode === 'bold' ? 'font-bold' : 'font-normal'
                }`}
              />
              <Button
                variant="outline"
                size="icon"
                onClick={() => setSampleText('')}
                aria-label={t.typo.clear}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Barre de test des caractères spéciaux"
          >
            {QUICK_BUTTONS.map((ch, idx) => (
              <button
                key={`${ch}-${idx}`}
                type="button"
                onClick={() => insertChar(ch)}
                className="font-target min-h-[44px] min-w-[44px] rounded-lg border border-border bg-background px-2.5 text-lg text-foreground hover:bg-muted active:scale-95 transition cursor-pointer"
              >
                {ch.startsWith('\u0301') ||
                ch.startsWith('\u0300') ||
                ch.startsWith('\u0302') ||
                ch.startsWith('\u030C') ||
                ch.startsWith('\u0304') ||
                ch.startsWith('\u0303')
                  ? `◌${ch}`
                  : ch}
              </button>
            ))}
          </div>

          <div className="grid gap-3 pt-2 md:grid-cols-2">
            <div className="rounded-lg border border-border bg-background p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                {t.typo.nfcCodepoints}
              </p>
              <p className="mt-1.5 break-all text-xs leading-relaxed text-foreground tabular-nums">
                {nfcText ? nfcPoints : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                {t.typo.nfdCodepoints}
              </p>
              <p className="mt-1.5 break-all text-xs leading-relaxed text-foreground tabular-nums">
                {nfcText ? nfdPoints : '—'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 4. Échelle de tailles */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">
            {t.typo.sizesTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {[14, 16, 20, 28, 36].map((px) => (
            <div
              key={px}
              className="flex flex-wrap items-baseline gap-4 border-b border-border pb-3 last:border-b-0 last:pb-0"
            >
              <span className="w-14 shrink-0 text-xs text-muted-foreground tabular-nums">
                {px} px
              </span>
              <span
                style={{fontSize: `${px}px`}}
                className={`font-target leading-snug text-foreground ${
                  weightMode === 'bold' ? 'font-bold' : 'font-normal'
                }`}
              >
                [EXEMPLE] {nfcText || 'ɛ́ ɔ̀ ŋ̌ ɓə́ ɗʉ̂'}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
