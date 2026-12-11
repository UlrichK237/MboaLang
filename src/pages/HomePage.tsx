import {AlertTriangle, ArrowRight, CheckCircle2, HardDrive} from 'lucide-react';
import {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {PWAInstallButton} from '@/src/components/PWAInstallButton';
import {Button} from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import {useStoragePersistence} from '@/src/hooks/useStoragePersistence';
import {useI18n} from '@/src/i18n';
import {getLexiconRepository, isSupabaseConfigured} from '@/src/lib/lexicon';
import type {Entry, Language} from '@/src/lib/lexicon/types';

export function HomePage() {
  const {t, locale, toggleLocale} = useI18n();
  const {status: persistStatus, requestPersistence} = useStoragePersistence();
  const [languages, setLanguages] = useState<Language[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);

  const supabaseReady = isSupabaseConfigured();

  useEffect(() => {
    let active = true;
    async function load() {
      const repo = getLexiconRepository();
      const langs = await repo.listLanguages();
      const firstLangId = langs[0]?.id;
      const list = firstLangId
        ? await repo.searchEntries({languageId: firstLangId})
        : [];
      if (!active) return;
      setLanguages(langs);
      setEntries(list);
      setLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-10">
      {/* Section héro éditoriale */}
      <section className="border-b border-border pb-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-medium tracking-wide text-muted-foreground">
            {t.home.kicker}
            <span aria-hidden="true"> · </span>
            {supabaseReady
              ? t.home.modeSupabaseLabel
              : t.home.modePreviewLabel}
          </p>
          <button
            type="button"
            onClick={toggleLocale}
            className="min-h-[36px] rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer md:hidden"
          >
            {locale.toUpperCase()} / {t.actions.switchLang}
          </button>
        </div>

        <h1 className="font-display mt-4 max-w-3xl text-3xl font-semibold leading-tight tracking-tight text-balance sm:text-4xl lg:text-5xl">
          {t.home.title}
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
          {t.home.subtitle}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link to="/dictionnaire">
            <Button size="lg">
              <span>{t.nav.dictionary}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
          <Link to="/typo-test">
            <Button variant="outline" size="lg">
              <span>{t.actions.openTypoTest}</span>
            </Button>
          </Link>
          <PWAInstallButton />
        </div>
      </section>

      {/* Grille principale : Persistance PWA + Test typographique */}
      <section className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <HardDrive className="h-4 w-4" aria-hidden="true" />
              <span>{t.home.storageTitle}</span>
            </div>
            <CardTitle className="font-display mt-1 text-xl">
              {persistStatus === 'persisted'
                ? 'Stockage persistant actif'
                : persistStatus === 'unsupported'
                  ? 'Persistance non prise en charge'
                  : 'Stockage non garanti persistant'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {persistStatus === 'persisted' ? (
              <div className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <p>{t.home.storagePersisted}</p>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <p>
                  {persistStatus === 'unsupported'
                    ? t.home.storageUnsupported
                    : t.home.storageNotPersisted}
                </p>
              </div>
            )}

            {persistStatus === 'not-persisted' && (
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void requestPersistence()}
                >
                  {t.actions.requestPersist}
                </Button>
                <PWAInstallButton />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {t.home.typoCardTitle}
            </CardTitle>
            <CardDescription>{t.home.typoCardDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-border bg-background p-4">
              <p className="font-target text-2xl leading-relaxed tracking-wide text-foreground">
                ɛ ɔ ŋ ɓ ɗ ə ʉ · ɛ́ ɔ̀ ŋ̌ ə̂ ʉ̄
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Charis SIL · NFC · clair &amp; sombre
              </p>
            </div>
            <Link to="/typo-test">
              <Button variant="secondary" size="sm">
                <span>{t.actions.openTypoTest}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </section>

      {/* Aperçu du gabarit [EXEMPLE] */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight">
            {t.home.sampleSectionTitle}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t.home.sampleSectionDesc}
          </p>
        </div>

        {loading ? (
          <div className="h-32 animate-pulse rounded-xl border border-border bg-card" />
        ) : (
          <div className="space-y-4">
            {languages.map((lang) => (
              <div
                key={lang.id}
                className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
              >
                <span className="font-medium text-foreground">{lang.name}</span>
                <span aria-hidden="true">·</span>
                <span>{lang.native_name}</span>
                <span aria-hidden="true">·</span>
                <span>{lang.license}</span>
              </div>
            ))}

            {entries.map((entry) => (
              <article
                key={entry.id}
                className="rounded-xl border border-border bg-card p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link
                    to={`/entry/${entry.id}`}
                    className="font-target text-2xl font-bold text-foreground hover:text-primary"
                  >
                    {entry.headword}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {entry.entry_type}
                    {entry.variant ? ` · ${entry.variant}` : ''}
                    {` · ${entry.source}`}
                  </p>
                </div>

                {entry.forms.length > 0 && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {entry.forms.map((f, idx) => (
                      <span key={`${f.label}-${idx}`}>
                        {idx > 0 ? ' · ' : ''}
                        <span>{f.label} : </span>
                        <span className="font-target text-foreground">
                          {f.form}
                        </span>
                      </span>
                    ))}
                  </p>
                )}

                <div className="mt-4 divide-y divide-border border-t border-border">
                  {entry.senses.map((sense) => (
                    <div key={sense.id} className="py-3 first:pt-3 last:pb-0">
                      <p className="text-xs font-medium text-muted-foreground">
                        <span className="tabular-nums">{sense.position}.</span>{' '}
                        {sense.part_of_speech ?? '—'}
                      </p>
                      <ul className="mt-1 space-y-1 text-sm">
                        {sense.translations.map((tr) => (
                          <li key={tr.id}>
                            <span className="text-xs uppercase text-muted-foreground">
                              [{tr.lang_code}]
                            </span>{' '}
                            <span className="text-foreground">{tr.text}</span>
                          </li>
                        ))}
                      </ul>
                      {sense.examples.map((ex) => (
                        <div
                          key={ex.id}
                          className="mt-2 text-sm text-muted-foreground"
                        >
                          <p className="font-target text-foreground">
                            « {ex.text_source} »
                          </p>
                          <p>{ex.text_fr}</p>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Accès directs aux espaces V1 */}
      <section className="border-t border-border pt-6">
        <h2 className="font-display text-lg font-semibold">
          {t.home.roadmapTitle}
        </h2>
        <div className="mt-3 grid gap-3 text-sm text-muted-foreground sm:grid-cols-3">
          <Link to="/saisie-rapide" className="hover:text-foreground underline-offset-4 hover:underline">
            {t.home.roadmapM1}
          </Link>
          <Link to="/import" className="hover:text-foreground underline-offset-4 hover:underline">
            {t.home.roadmapM2}
          </Link>
          <Link to="/moderation" className="hover:text-foreground underline-offset-4 hover:underline">
            {t.home.roadmapM3}
          </Link>
        </div>
      </section>
    </div>
  );
}
