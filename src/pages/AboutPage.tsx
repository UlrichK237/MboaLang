import {ArrowRight, Mail} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {GridLayout, ReadingLayout} from '@/src/components/layout';
import {Button} from '@/src/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/src/components/ui/card';
import {useI18n} from '@/src/i18n';
import {getLexiconRepository} from '@/src/lib/lexicon';
import type {Language} from '@/src/lib/lexicon/types';

export function AboutPage() {
  const {locale} = useI18n();
  const isFr = locale === 'fr';
  const repo = useMemo(() => getLexiconRepository(), []);
  const contactEmail = (
    (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) ?? ''
  ).trim();

  const [languages, setLanguages] = useState<Language[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!contactEmail) {
      console.warn(
        '[MboaLang] VITE_CONTACT_EMAIL non renseigné : le bouton de contact par e-mail est masqué.',
      );
    }
  }, [contactEmail]);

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

  const mailtoSubject = encodeURIComponent(
    isFr
      ? 'Proposition d’ajout de langue sur MboaLang'
      : 'Proposal to add a language on MboaLang',
  );

  return (
    <div className="w-full space-y-8">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-medium text-muted-foreground">
          {isFr ? 'À propos' : 'About'}
        </p>
        <h1 className="font-display mt-2 max-w-3xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {isFr
            ? 'Documenter et transmettre les langues du Cameroun'
            : 'Documenting and passing on the languages of Cameroon'}
        </h1>
      </div>

      <ReadingLayout
        toc={
          <nav
            aria-label={isFr ? 'Sommaire' : 'Table of contents'}
            className="space-y-4 rounded-xl border border-border bg-card p-5"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {isFr ? 'Sur cette page' : 'On this page'}
            </p>
            <ol className="space-y-2 text-sm">
              <li>
                <a
                  href="#principes"
                  className="inline-flex min-h-[32px] items-center text-primary underline-offset-4 hover:underline"
                >
                  1. {isFr ? 'Principes fondateurs' : 'Founding principles'}
                </a>
              </li>
              <li>
                <a
                  href="#langues"
                  className="inline-flex min-h-[32px] items-center text-primary underline-offset-4 hover:underline"
                >
                  2. {isFr ? 'Langues documentées' : 'Documented languages'}
                </a>
              </li>
              <li>
                <a
                  href="#proposer"
                  className="inline-flex min-h-[32px] items-center text-primary underline-offset-4 hover:underline"
                >
                  3. {isFr ? 'Proposer une langue' : 'Propose a language'}
                </a>
              </li>
            </ol>
            <div className="space-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
              <Link
                to="/dictionnaire"
                className="block font-medium text-foreground underline-offset-4 hover:underline"
              >
                {isFr ? 'Explorer le dictionnaire' : 'Explore the dictionary'}
              </Link>
              <Link
                to="/contribuer"
                className="block font-medium text-foreground underline-offset-4 hover:underline"
              >
                {isFr ? 'Contribuer un mot' : 'Contribute a word'}
              </Link>
              <Link
                to="/legal"
                className="block font-medium text-foreground underline-offset-4 hover:underline"
              >
                {isFr ? 'Mentions légales' : 'Legal notice'}
              </Link>
            </div>
          </nav>
        }
      >
        <div className="space-y-8">
          <Card id="principes" className="scroll-mt-20">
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
                  ? 'MboaLang est conçu pour accueillir toutes les langues du Cameroun dans une même architecture respectueuse des caractères spéciaux, des tons et du consentement vocal explicite sous licence ouverte (CC BY-SA 4.0 par défaut).'
                  : 'MboaLang is built to welcome all languages of Cameroon in a shared architecture supporting special characters, tone marks, and explicit speaker consent under an open license (CC BY-SA 4.0 by default).'}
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

          <section id="langues" className="scroll-mt-20 space-y-4">
            <h2 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">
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
              <GridLayout
                className={
                  languages.length > 1
                    ? 'xl:grid-cols-2 2xl:grid-cols-2'
                    : 'md:grid-cols-1 xl:grid-cols-1 2xl:grid-cols-1'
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
                        <div className="rounded-lg bg-muted/35 p-3">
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
              </GridLayout>
            )}
          </section>

          <section
            id="proposer"
            aria-labelledby="proposer-heading"
            className="scroll-mt-20 rounded-xl border border-border bg-card p-6 sm:p-8"
          >
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-gold-ink dark:text-gold">
                  {isFr ? 'Nouvelle langue' : 'New language'}
                </p>
                <h2
                  id="proposer-heading"
                  className="font-display text-xl font-semibold tracking-tight sm:text-2xl"
                >
                  {isFr
                    ? 'Proposer l’ajout d’une langue du Cameroun'
                    : 'Propose adding a language of Cameroon'}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {contactEmail
                    ? isFr
                      ? 'Vous souhaitez ouvrir un dictionnaire collaboratif pour votre langue et réunir des locuteurs ou chercheurs ? Écrivez à l’équipe de coordination.'
                      : 'Want to open a collaborative dictionary for your language with local speakers or linguists? Contact the coordination team.'
                    : isFr
                      ? 'Vous souhaitez ouvrir un dictionnaire collaboratif pour votre langue et réunir des locuteurs ou chercheurs ? Proposez-la directement depuis votre espace contributeur.'
                      : 'Want to open a collaborative dictionary for your language with local speakers or linguists? Propose it directly from your contributor account.'}
                </p>
              </div>

              {contactEmail && (
                <div className="shrink-0">
                  <a href={`mailto:${contactEmail}?subject=${mailtoSubject}`}>
                    <Button size="lg" className="w-full sm:w-auto">
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {isFr ? 'Écrire à l’équipe' : 'Email the team'}
                      </span>
                    </Button>
                  </a>
                </div>
              )}
            </div>
          </section>
        </div>
      </ReadingLayout>
    </div>
  );
}
