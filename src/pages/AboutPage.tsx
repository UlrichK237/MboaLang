import {ArrowRight} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {Button} from '@/src/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/src/components/ui/card';
import {useI18n} from '@/src/i18n';
import {getLexiconRepository} from '@/src/lib/lexicon';
import type {Language} from '@/src/lib/lexicon/types';

export function AboutPage() {
  const {locale} = useI18n();
  const isFr = locale === 'fr';
  const repo = useMemo(() => getLexiconRepository(), []);

  const [languages, setLanguages] = useState<Language[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const langs = await repo.listLanguages();
        const entriesByLang = await Promise.all(
          langs.map(async (lang) => {
            const entries = await repo.searchEntries({languageId: lang.id});
            return [lang.id, entries.length] as const;
          }),
        );
        if (!active) return;
        setLanguages(langs);
        setCounts(Object.fromEntries(entriesByLang));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [repo]);

  return (
    <div className="space-y-8">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-medium text-muted-foreground">
          {isFr ? 'À propos de MboaLang' : 'About MboaLang'}
        </p>
        <h1 className="font-display mt-2 max-w-3xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {isFr
            ? 'Préserver les langues par la documentation rigoureuse'
            : 'Preserving languages through rigorous documentation'}
        </h1>
      </div>

      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr ? 'Principes fondateurs' : 'Founding principles'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p className="max-w-prose">
              {isFr
                ? 'Toutes les données linguistiques publiées sur la plateforme proviennent exclusivement des locuteurs, du terrain et des contributeurs vérifiés. Aucune entrée ni prononciation n’est générée automatiquement.'
                : 'All linguistic data published on the platform comes exclusively from speakers, fieldwork, and verified contributors. No entry or pronunciation is ever generated automatically.'}
            </p>
            <p className="max-w-prose">
              {isFr
                ? 'L’architecture est conçue dès le premier jour autour d’une table multi-langues (languages), avec normalisation Unicode NFC, gestion multi-sens (senses), enregistrements vocaux sous consentement explicite du locuteur et licence ouverte configurable (CC BY-SA 4.0 par défaut).'
                : 'The architecture is built around a multi-language schema from day one, with NFC Unicode normalization, multi-sense entries, voice recordings with explicit speaker consent, and configurable open licensing (CC BY-SA 4.0 by default).'}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link to="/dictionnaire">
                <Button size="sm">
                  <span>
                    {isFr ? 'Parcourir le dictionnaire' : 'Browse dictionary'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link to="/legal">
                <Button variant="outline" size="sm">
                  {isFr
                    ? 'Mentions légales & consentement vocal'
                    : 'Legal & voice consent'}
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>

        <section className="space-y-4 lg:col-span-7">
          <h2 className="font-display text-2xl font-semibold tracking-tight">
            {isFr
              ? 'Langues documentées sur la plateforme'
              : 'Languages documented on the platform'}
          </h2>

          {loading ? (
            <div className="h-32 animate-pulse rounded-xl border border-border bg-card" />
          ) : languages.length === 0 ? (
            <Card>
              <CardContent className="py-6 text-sm text-muted-foreground">
                {isFr
                  ? 'Aucune langue active n’est encore configurée.'
                  : 'No active languages are configured yet.'}
              </CardContent>
            </Card>
          ) : (
            <div
              className={
                languages.length > 1
                  ? 'grid gap-4 xl:grid-cols-2'
                  : 'space-y-4'
              }
            >
              {languages.map((lang) => (
                <Card key={lang.id}>
                  <CardHeader>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <CardTitle className="font-display text-xl">
                        {lang.name}{' '}
                        <span className="font-target font-normal text-muted-foreground">
                          ({lang.native_name})
                        </span>
                      </CardTitle>
                      <p className="text-xs tabular-nums text-muted-foreground">
                        {counts[lang.id] ?? 0}{' '}
                        {(counts[lang.id] ?? 0) > 1
                          ? isFr
                            ? 'entrées validées'
                            : 'validated entries'
                          : isFr
                            ? 'entrée validée'
                            : 'validated entry'}
                      </p>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {lang.region} · {lang.country} · {lang.license}
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm text-muted-foreground">
                    <p className="max-w-prose leading-relaxed">
                      {lang.description}
                    </p>
                    {lang.special_chars.length > 0 && (
                      <div className="rounded-lg border border-border bg-background p-3">
                        <p className="text-xs text-muted-foreground">
                          {isFr
                            ? 'Caractères spéciaux configurés :'
                            : 'Configured special characters:'}
                        </p>
                        <p className="font-target mt-1 text-lg tracking-wider text-foreground">
                          {lang.special_chars.join('  ')}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
