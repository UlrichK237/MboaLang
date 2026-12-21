import {
  ArrowLeft,
  Check,
  Share2,
  Volume2,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {Link, useParams} from 'react-router-dom';
import {ReadingLayout} from '@/src/components/layout';
import {Button} from '@/src/components/ui/button';
import {useAuth} from '@/src/hooks/useAuth';
import {useI18n} from '@/src/i18n';
import {formatBytesKB, formatDurationMs} from '@/src/lib/audio/recorder';
import {getLexiconRepository} from '@/src/lib/lexicon';
import type {
  AudioRecording,
  Category,
  Entry,
  Language,
} from '@/src/lib/lexicon/types';
import {getBrowserSupabaseClient} from '@/src/lib/supabase/client';

export function EntryDetailPage() {
  const {id} = useParams<{id: string}>();
  const {locale} = useI18n();
  const isFr = locale === 'fr';
  const {getAccessToken} = useAuth();
  const repo = useMemo(() => getLexiconRepository(), []);

  const [entry, setEntry] = useState<Entry | null>(null);
  const [language, setLanguage] = useState<Language | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    let active = true;

    async function load() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const found = await repo.getEntryById(id!);
        if (!active) return;
        setEntry(found);

        if (!found) {
          setLoading(false);
          return;
        }

        const [langs, cats] = await Promise.all([
          repo.listLanguages(),
          repo.listCategories(found.language_id),
        ]);
        if (!active) return;

        setLanguage(langs.find((l) => l.id === found.language_id) ?? null);
        setCategory(cats.find((c) => c.id === found.category_id) ?? null);

        // Résolution des URLs audio (public, prévisualisation locale, ou URL signée)
        const resolved: Record<string, string> = {};
        const supabase = getBrowserSupabaseClient();

        for (const rec of found.audio_recordings) {
          if (rec.preview_url) {
            resolved[rec.id] = rec.preview_url;
            continue;
          }
          if (rec.bucket_name === 'audio-validated' && supabase) {
            const {data} = supabase.storage
              .from('audio-validated')
              .getPublicUrl(rec.storage_path);
            if (data?.publicUrl) {
              resolved[rec.id] = data.publicUrl;
            }
            continue;
          }
          if (rec.bucket_name === 'audio-pending') {
            const token = await getAccessToken();
            if (token) {
              const res = await fetch(`/api/audio/${rec.id}/url`, {
                headers: {Authorization: `Bearer ${token}`},
              });
              if (res.ok) {
                const body = (await res.json()) as {url?: string};
                if (body.url) {
                  resolved[rec.id] = body.url;
                }
              }
            }
          }
        }

        if (active) {
          setAudioUrls(resolved);
        }
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Impossible de charger cette fiche lexicale.',
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [id, repo, getAccessToken]);

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full space-y-4">
        <div className="h-8 w-40 animate-pulse rounded-md bg-muted" />
        <div className="h-56 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    );
  }

  if (errorMsg || !entry) {
    return (
      <div className="w-full space-y-4">
        <Link
          to="/dictionnaire"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{isFr ? 'Retour au dictionnaire' : 'Back to dictionary'}</span>
        </Link>
        <div className="w-full rounded-xl border border-border bg-card p-6">
          <h1 className="font-display text-2xl font-semibold">
            {isFr ? 'Entrée introuvable' : 'Entry not found'}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {errorMsg ??
              (isFr
                ? 'Cette fiche lexicale n’existe pas ou n’est pas encore publiée publiquement.'
                : 'This lexical entry does not exist or is not publicly validated yet.')}
          </p>
        </div>
      </div>
    );
  }

  const visibleAudios: AudioRecording[] = entry.audio_recordings.filter(
    (rec) => rec.status === 'validated' || Boolean(audioUrls[rec.id]),
  );

  return (
    <article className="w-full space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dictionnaire"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{isFr ? 'Retour au dictionnaire' : 'Back to dictionary'}</span>
        </Link>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleCopyShareLink()}
        >
          {copied ? (
            <Check className="h-4 w-4 text-primary" aria-hidden="true" />
          ) : (
            <Share2 className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {copied
              ? isFr
                ? 'Lien copié'
                : 'Link copied'
              : isFr
                ? 'Copier le lien de partage'
                : 'Copy share link'}
          </span>
        </Button>
      </div>

      <ReadingLayout
        hideAsideBelowXl={false}
        asideClassName="space-y-6"
        aside={
          <div className="space-y-6">
            {/* Enregistrements vocaux */}
            <section className="rounded-xl border border-border bg-card p-6">
              <div className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="font-display text-xl font-semibold">
                  {isFr ? 'Prononciation audio' : 'Audio pronunciation'}
                </h2>
              </div>

              {visibleAudios.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  {isFr
                    ? 'Aucun enregistrement audio validé pour cette entrée.'
                    : 'No validated audio recording for this entry yet.'}
                </p>
              ) : (
                <div className="mt-4 divide-y divide-border">
                  {visibleAudios.map((rec) => {
                    const src = audioUrls[rec.id];
                    return (
                      <div
                        key={rec.id}
                        className="py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>
                            {rec.speaker_name
                              ? `${isFr ? 'Locuteur' : 'Speaker'} : ${rec.speaker_name}`
                              : isFr
                                ? 'Locuteur enregistré'
                                : 'Recorded speaker'}
                            {rec.status === 'pending' &&
                              (isFr ? ' · en attente' : ' · awaiting review')}
                          </span>
                          <span className="tabular-nums">
                            {formatDurationMs(rec.duration_ms)} ·{' '}
                            {formatBytesKB(rec.file_size_bytes)}
                          </span>
                        </div>

                        {src ? (
                          <audio
                            controls
                            preload="none"
                            src={src}
                            className="mt-3 w-full"
                          >
                            {isFr
                              ? 'Votre navigateur ne prend pas en charge la lecture audio.'
                              : 'Your browser does not support audio playback.'}
                          </audio>
                        ) : (
                          <p className="mt-2 text-xs text-muted-foreground">
                            {isFr
                              ? 'Flux audio indisponible dans ce contexte.'
                              : 'Audio stream unavailable in this context.'}
                          </p>
                        )}

                        <p className="mt-2 text-xs text-muted-foreground">
                          {isFr
                            ? `Consentement du locuteur confirmé (${rec.consent_version}).`
                            : `Speaker consent confirmed (${rec.consent_version}).`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <footer className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">
                {isFr ? 'Licence de la fiche' : 'Entry license'}
              </p>
              <p className="mt-1">{language?.license ?? 'CC BY-SA 4.0'}</p>
              <div className="mt-3 border-t border-border pt-3">
                <Link to="/legal" className="underline hover:text-foreground">
                  {isFr
                    ? 'Mentions légales et consentement vocal'
                    : 'Legal & voice consent'}
                </Link>
              </div>
            </footer>
          </div>
        }
      >
        <div className="space-y-6">
          {/* En-tête lexicale */}
          <header className="rounded-xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {language && (
                <span
                  data-testid="entry-language-pill"
                  className="inline-flex items-center rounded-full bg-tint-green px-2.5 py-0.5 text-xs font-semibold text-primary"
                >
                  {language.name}
                </span>
              )}
              <span
                data-testid="entry-status-label"
                className="font-medium text-foreground"
              >
                {entry.status === 'validated'
                  ? isFr
                    ? 'Validé'
                    : 'Validated'
                  : entry.status === 'pending'
                    ? isFr
                      ? 'En attente'
                      : 'Pending'
                    : entry.status === 'rejected'
                      ? isFr
                        ? 'Refusé'
                        : 'Rejected'
                      : isFr
                        ? 'Brouillon'
                        : 'Draft'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{entry.entry_type}</span>
              {category && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{isFr ? category.name_fr : category.name_en}</span>
                </>
              )}
              {entry.variant && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{entry.variant}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{entry.source}</span>
            </div>

            <h1 className="font-target mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              {entry.headword ??
                (isFr
                  ? 'Mot vocal à transcrire'
                  : 'Voice entry to transcribe')}
            </h1>

            {(entry.ipa || entry.tone_notes) && (
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                {entry.ipa && (
                  <span className="font-target text-base text-foreground">
                    /{entry.ipa}/
                  </span>
                )}
                {entry.tone_notes && <span>{entry.tone_notes}</span>}
              </div>
            )}

            {entry.forms.length > 0 && (
              <div className="mt-4 border-t border-border pt-3 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">
                  {isFr ? 'Formes liées : ' : 'Related forms: '}
                </span>
                {entry.forms.map((f, idx) => (
                  <span key={`${f.label}-${idx}`}>
                    {idx > 0 ? ' · ' : ''}
                    <span>{f.label} : </span>
                    <span className="font-target text-foreground">{f.form}</span>
                    {f.notes ? ` (${f.notes})` : ''}
                  </span>
                ))}
              </div>
            )}

            {entry.notes && (
              <p className="mt-4 max-w-prose border-t border-border pt-3 text-sm leading-relaxed text-muted-foreground">
                {entry.notes}
              </p>
            )}
          </header>

          {/* Sens, traductions et exemples */}
          <section className="rounded-xl border border-border bg-card p-6">
            <h2 className="font-display text-xl font-semibold">
              {isFr ? 'Sens et traductions' : 'Senses and translations'}
            </h2>

            <div className="mt-4 divide-y divide-border">
              {entry.senses.map((sense) => (
                <div key={sense.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline gap-2 text-xs text-muted-foreground">
                    <span className="tabular-nums font-semibold text-foreground">
                      {sense.position}.
                    </span>
                    {sense.part_of_speech && <span>{sense.part_of_speech}</span>}
                    {sense.usage_notes && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{sense.usage_notes}</span>
                      </>
                    )}
                  </div>

                  <ul className="mt-2 space-y-1.5 text-base">
                    {sense.translations.map((tr) => (
                      <li key={tr.id}>
                        <span className="text-xs font-medium uppercase text-muted-foreground">
                          [{tr.lang_code}]
                        </span>{' '}
                        <span
                          className={
                            tr.is_primary
                              ? 'font-medium text-foreground'
                              : 'text-foreground'
                          }
                        >
                          {tr.text}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {sense.examples.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {sense.examples.map((ex) => (
                        <div
                          key={ex.id}
                          className="rounded-lg bg-muted/35 p-3 text-sm"
                        >
                          <p className="font-target text-base text-foreground">
                            « {ex.text_source} »
                          </p>
                          <p className="text-muted-foreground">{ex.text_fr}</p>
                          {ex.text_en && (
                            <p className="text-xs text-muted-foreground">
                              [EN] {ex.text_en}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </ReadingLayout>
    </article>
  );
}
