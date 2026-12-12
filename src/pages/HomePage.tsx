import {BookOpen, Mic, Search, Volume2} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {Button} from '@/src/components/ui/button';
import {Card, CardContent} from '@/src/components/ui/card';
import {useI18n} from '@/src/i18n';
import {getLexiconRepository} from '@/src/lib/lexicon';

export function HomePage() {
  const {t, locale, toggleLocale} = useI18n();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [validatedEntriesCount, setValidatedEntriesCount] = useState<
    number | null
  >(null);
  const [validatedAudiosCount, setValidatedAudiosCount] = useState<
    number | null
  >(null);

  useEffect(() => {
    let active = true;
    async function loadPublicStats() {
      try {
        const repo = getLexiconRepository();
        const langs = await repo.listLanguages();
        const activeLanguages = langs.filter((l) => l.status === 'active');
        const entriesByLang = await Promise.all(
          activeLanguages.map((lang) =>
            repo.searchEntries({languageId: lang.id}),
          ),
        );
        if (!active) return;

        const allValidated = entriesByLang.flat();
        const audioCount = allValidated.reduce(
          (sum, entry) =>
            sum +
            entry.audio_recordings.filter((rec) => rec.status === 'validated')
              .length,
          0,
        );
        setValidatedEntriesCount(allValidated.length);
        setValidatedAudiosCount(audioCount);
      } catch {
        if (!active) return;
        setValidatedEntriesCount(0);
        setValidatedAudiosCount(0);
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
      trimmed ? `/dictionnaire?q=${encodeURIComponent(trimmed)}` : '/dictionnaire',
    );
  };

  return (
    <div className="space-y-10">
      <section className="grid gap-8 border-b border-border pb-10 lg:grid-cols-12 lg:items-center">
        <div className="space-y-6 lg:col-span-8">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium tracking-wide text-muted-foreground">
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
                  className="font-target min-h-[54px] w-full rounded-xl border border-border bg-card pl-11 pr-4 text-base text-foreground placeholder:font-sans placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="submit"
                size="lg"
                className="min-h-[48px] w-full sm:w-auto text-base font-semibold"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>{t.home.searchButton}</span>
              </Button>
              <Link to="/contribuer" className="w-full sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="min-h-[48px] w-full sm:w-auto text-base font-semibold"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>{t.home.contributeButton}</span>
                </Button>
              </Link>
            </div>
          </form>
        </div>

        {/* Compteurs publics */}
        <div
          aria-label="Statistiques du dictionnaire"
          className="grid grid-cols-2 gap-4 lg:col-span-4"
        >
          <Card>
            <CardContent className="space-y-2 p-5 sm:p-6">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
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

          <Card>
            <CardContent className="space-y-2 p-5 sm:p-6">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Volume2 className="h-4 w-4 text-primary" aria-hidden="true" />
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
    </div>
  );
}
