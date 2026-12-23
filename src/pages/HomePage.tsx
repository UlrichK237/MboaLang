import {
  ArrowRight,
  BookOpen,
  Mic,
  PlusCircle,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {Link, useLocation, useNavigate} from 'react-router-dom';
import {GridLayout} from '@/src/components/layout';
import {Button, buttonVariants} from '@/src/components/ui/button';
import {Card, CardContent} from '@/src/components/ui/card';
import {useI18n} from '@/src/i18n';
import {getLexiconRepository} from '@/src/lib/lexicon';
import {
  getLanguageMonogram,
  setStoredCurrentLanguageId,
} from '@/src/lib/lexicon/current-language';
import type {Entry, Language} from '@/src/lib/lexicon/types';
import {getBrowserSupabaseClient} from '@/src/lib/supabase/client';
import {cn} from '@/src/lib/utils';

interface WordOfDayData {
  entry: Entry;
  language: Language;
  audioUrl: string | null;
}

export function HomePage() {
  const {t, locale, toggleLocale} = useI18n();
  const isFr = locale === 'fr';
  const navigate = useNavigate();
  const location = useLocation();

  // Bandeau de bienvenue après connexion : il disparaît tout seul et ne revient pas au rechargement.
  const [showWelcome, setShowWelcome] = useState(
    Boolean((location.state as {welcome?: boolean} | null)?.welcome),
  );
  const welcomeCleared = useRef(false);
  useEffect(() => {
    if (!showWelcome) return;
    if (!welcomeCleared.current) {
      welcomeCleared.current = true;
      navigate(location.pathname, {replace: true, state: null});
    }
    const timer = window.setTimeout(() => setShowWelcome(false), 8000);
    return () => window.clearTimeout(timer);
  }, [showWelcome, navigate, location.pathname]);

  const [searchQuery, setSearchQuery] = useState('');
  const [languages, setLanguages] = useState<Language[]>([]);
  const [entryCountsByLanguage, setEntryCountsByLanguage] = useState<
    Record<string, number>
  >({});
  const [validatedEntriesCount, setValidatedEntriesCount] = useState<
    number | null
  >(null);
  const [validatedAudiosCount, setValidatedAudiosCount] = useState<
    number | null
  >(null);
  const [wordOfDay, setWordOfDay] = useState<WordOfDayData | null>(null);
  const [loadingLanguages, setLoadingLanguages] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadPublicStats() {
      try {
        const repo = getLexiconRepository();
        const langs = await repo.listLanguages();
        const activeLanguages = langs.filter((l) => l.status === 'active');
        const entriesByLang = await Promise.all(
          activeLanguages.map(async (lang) => {
            const entries = await repo.searchEntries({languageId: lang.id});
            return {lang, entries};
          }),
        );
        if (!active) return;

        const countsMap: Record<string, number> = {};
        let totalEntries = 0;
        let totalAudios = 0;
        const audioCandidates: Array<{entry: Entry; language: Language}> = [];

        for (const {lang, entries} of entriesByLang) {
          countsMap[lang.id] = entries.length;
          totalEntries += entries.length;
          for (const entry of entries) {
            const validatedRecs = entry.audio_recordings.filter(
              (rec) => rec.status === 'validated',
            );
            totalAudios += validatedRecs.length;
            if (
              validatedRecs.length > 0 &&
              entry.headword &&
              !entry.needsTranscription
            ) {
              audioCandidates.push({entry, language: lang});
            }
          }
        }

        setLanguages(activeLanguages);
        setEntryCountsByLanguage(countsMap);
        setValidatedEntriesCount(totalEntries);
        setValidatedAudiosCount(totalAudios);

        if (audioCandidates.length > 0) {
          const dayIndex = Math.floor(Date.now() / 86_400_000);
          const picked =
            audioCandidates[dayIndex % audioCandidates.length] ??
            audioCandidates[0];
          const rec = picked.entry.audio_recordings.find(
            (r) => r.status === 'validated',
          );
          let resolvedAudioUrl: string | null = rec?.preview_url ?? null;
          if (!resolvedAudioUrl && rec?.bucket_name === 'audio-validated') {
            const supabase = getBrowserSupabaseClient();
            if (supabase) {
              const {data} = supabase.storage
                .from('audio-validated')
                .getPublicUrl(rec.storage_path);
              resolvedAudioUrl = data?.publicUrl ?? null;
            }
          }
          setWordOfDay({
            entry: picked.entry,
            language: picked.language,
            audioUrl: resolvedAudioUrl,
          });
        } else {
          setWordOfDay(null);
        }
      } catch {
        if (!active) return;
        setLanguages([]);
        setEntryCountsByLanguage({});
        setValidatedEntriesCount(0);
        setValidatedAudiosCount(0);
        setWordOfDay(null);
      } finally {
        if (active) {
          setLoadingLanguages(false);
        }
      }
    }
    void loadPublicStats();
    return () => {
      active = false;
    };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    navigate(
      trimmed
        ? `/dictionnaire?q=${encodeURIComponent(trimmed)}`
        : '/dictionnaire',
    );
  };

  const wordOfDayTranslation =
    wordOfDay?.entry.senses[0]?.translations.find((tr) => tr.lang_code === 'fr')
      ?.text ??
    wordOfDay?.entry.senses[0]?.translations[0]?.text ??
    '';

  return (
    <div className="w-full space-y-8">
    {showWelcome && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 rounded-2xl border border-primary/30 bg-primary/10 p-4 text-lg font-medium"
        >
          <p>
            {isFr
              ? 'Bienvenue ! Vous êtes connecté.'
              : 'Welcome! You are signed in.'}
          </p>
          <button
            type="button"
            onClick={() => setShowWelcome(false)}
            className="min-h-[44px] shrink-0 cursor-pointer rounded-lg border border-border bg-background px-4 text-base font-medium hover:bg-muted"
          >
            {t.actions.close}
          </button>
        </div>
      )}
      <section className="grid gap-8 border-b border-border pb-8 lg:grid-cols-12 lg:items-center">
        <div className="space-y-6 lg:col-span-8">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold tracking-wider text-gold-ink dark:text-gold uppercase">
              {t.home.kicker}
            </p>
            <button
              type="button"
              onClick={toggleLocale}
              className="min-h-[36px] rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted cursor-pointer md:hidden"
            >
              {locale.toUpperCase()} / {t.actions.switchLang}
            </button>
          </div>

          <div className="space-y-3">
            <h1 className="font-display max-w-3xl text-3xl font-semibold leading-tight tracking-tight text-balance sm:text-4xl lg:text-5xl">
              {t.home.title}
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {t.home.subtitle}
            </p>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="w-full max-w-2xl space-y-4"
            role="search"
          >
            <div>
              <label htmlFor="home-search" className="sr-only">
                {t.home.searchLabel}
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  id="home-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.home.searchPlaceholder}
                  className="font-target min-h-[54px] w-full rounded-[14px] border-[1.5px] border-input bg-card pl-11 pr-4 text-base text-foreground placeholder:font-sans placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="submit"
                size="lg"
                className="min-h-[54px] w-full sm:w-auto text-base font-semibold"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>{t.home.searchButton}</span>
              </Button>
              <Link
                to="/contribuer"
                className={cn(
                  buttonVariants({variant: 'outline', size: 'lg'}),
                  'min-h-[54px] w-full sm:w-auto text-base font-semibold',
                )}
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
                <span>{t.home.contributeButton}</span>
              </Link>
              <Link
                to="/dis-le"
                data-testid="home-sayit-cta"
                className={cn(
                  buttonVariants({variant: 'outline', size: 'lg'}),
                  'min-h-[54px] w-full sm:w-auto text-base font-semibold',
                )}
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.home.sayItCta}</span>
              </Link>
            </div>
          </form>
        </div>

        {/* Deux compteurs globaux : Entrées validées et Voix */}
        <div
          aria-label={
            isFr ? 'Statistiques de la plateforme' : 'Platform statistics'
          }
          className="grid grid-cols-2 gap-4 lg:col-span-4"
        >
          <Card className="bg-tint-green/60 border-primary/20">
            <CardContent className="space-y-2 p-5 sm:p-6">
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>{t.home.statsEntriesLabel}</span>
              </div>
              <p
                data-testid="home-validated-entries-count"
                className="font-display text-3xl font-semibold tabular-nums text-foreground sm:text-4xl"
              >
                {validatedEntriesCount === null ? '—' : validatedEntriesCount}
              </p>
            </CardContent>
          </Card>

          <Card className="bg-tint-gold/70 border-gold/30">
            <CardContent className="space-y-2 p-5 sm:p-6">
              <div className="flex items-center gap-2 text-xs font-medium text-gold-ink dark:text-gold">
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.home.statsAudiosLabel}</span>
              </div>
              <p
                data-testid="home-validated-audios-count"
                className="font-display text-3xl font-semibold tabular-nums text-foreground sm:text-4xl"
              >
                {validatedAudiosCount === null ? '—' : validatedAudiosCount}
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Mot du jour : affiché uniquement s'il existe au moins une entrée validée avec audio validé */}
      {wordOfDay && (
        <section aria-labelledby="word-of-day-heading">
          <Card className="border-gold/40 bg-card">
            <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gold-ink dark:text-gold">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span id="word-of-day-heading">{t.home.wordOfDayTitle}</span>
                  </span>
                  <span className="rounded-full bg-tint-green px-2.5 py-0.5 text-xs font-medium text-primary">
                    {wordOfDay.language.name}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline gap-3">
                  <h2 className="font-target text-2xl font-bold text-foreground sm:text-3xl">
                    {wordOfDay.entry.headword ?? ''}
                  </h2>
                  {wordOfDayTranslation && (
                    <p className="text-base text-muted-foreground">
                      — {wordOfDayTranslation}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:items-end">
                {wordOfDay.audioUrl && (
                  <audio
                    controls
                    preload="none"
                    src={wordOfDay.audioUrl}
                    aria-label={t.home.wordOfDayListen}
                    className="max-w-full sm:w-64"
                  />
                )}
                <Link
                  to={`/entry/${wordOfDay.entry.id}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  <span>{t.home.wordOfDayViewEntry}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Section "Choisis une langue" */}
      <section aria-labelledby="choose-language-heading" className="space-y-4">
        <h2
          id="choose-language-heading"
          className="font-display text-xl font-semibold tracking-tight sm:text-2xl"
        >
          {t.home.chooseLanguageTitle}
        </h2>

        {loadingLanguages ? (
          <GridLayout>
            <div className="h-32 animate-pulse rounded-xl border border-border bg-card" />
            <div className="h-32 animate-pulse rounded-xl border border-border bg-card" />
          </GridLayout>
        ) : (
          <GridLayout>
            {languages.map((lang) => {
              const monogram = getLanguageMonogram(lang);
              const count = entryCountsByLanguage[lang.id] ?? 0;

              return (
                <Link
                  key={lang.id}
                  to={`/dictionnaire?lang=${encodeURIComponent(lang.id)}`}
                  onClick={() => setStoredCurrentLanguageId(lang.id)}
                  data-testid={`language-card-${lang.id}`}
                  className="group flex min-h-[128px] items-start gap-4 rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div
                    aria-hidden="true"
                    className="font-display flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-tint-green text-lg font-bold text-primary"
                  >
                    {monogram}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-lg font-semibold text-foreground group-hover:text-primary">
                        {lang.name}
                      </h3>
                      <ArrowRight
                        className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </div>
                    {lang.native_name && lang.native_name !== lang.name && (
                      <p className="font-target text-sm text-muted-foreground">
                        {lang.native_name}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {lang.region}
                    </p>
                    <p className="pt-1 text-xs font-medium tabular-nums text-foreground">
                      {count}{' '}
                      {count > 1
                        ? isFr
                          ? 'entrées validées'
                          : 'validated entries'
                        : isFr
                          ? 'entrée validée'
                          : 'validated entry'}
                    </p>
                  </div>
                </Link>
              );
            })}

            {/* Carte en pointillés : "Ta langue n'est pas là ?" -> "Propose-la" */}
            <Link
              to="/langues/proposer"
              className="group flex min-h-[128px] flex-col justify-between rounded-xl border-2 border-dashed border-border bg-background p-5 transition-colors hover:border-primary/60 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="font-display text-lg font-semibold text-foreground">
                    {t.home.proposeTitle}
                  </h3>
                  <p className="text-sm font-semibold text-gold-ink dark:text-gold">
                    {t.home.proposeAction}
                  </p>
                </div>
                <PlusCircle
                  className="h-6 w-6 shrink-0 text-primary transition-transform group-hover:scale-105"
                  aria-hidden="true"
                />
              </div>
              <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground group-hover:text-foreground">
                <span>
                  {isFr
                    ? 'Ouvrir un espace pour votre langue'
                    : 'Open a dictionary for your language'}
                </span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>
          </GridLayout>
        )}
      </section>
    </div>
  );
}
