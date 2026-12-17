import {
  CheckCircle2,
  Play,
  ShieldAlert,
  Volume2,
  XCircle,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Link, useSearchParams} from 'react-router-dom';
import {ReadingLayout, SplitLayout} from '@/src/components/layout';
import {Button} from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import {Input} from '@/src/components/ui/input';
import {useAuth} from '@/src/hooks/useAuth';
import {useI18n} from '@/src/i18n';
import {formatBytesKB, formatDurationMs} from '@/src/lib/audio/recorder';
import {getLexiconRepository, isSupabaseConfigured} from '@/src/lib/lexicon';
import {isLanguageStaff} from '@/src/lib/lexicon/permissions';
import type {
  AudioRecording,
  Entry,
  Language,
  ModerationDecision,
  Review,
} from '@/src/lib/lexicon/types';
import {cn} from '@/src/lib/utils';

type ModerationTabId = 'entrees' | 'audios' | 'historique';

export function ModerationPage() {
  const {locale} = useI18n();
  const isFr = locale === 'fr';
  const {userId, roleContext, getAccessToken} = useAuth();
  const repo = useMemo(() => getLexiconRepository(), []);
  const supabaseReady = isSupabaseConfigured();

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedLanguageId = searchParams.get('lang') ?? '';

  const [languages, setLanguages] = useState<Language[]>([]);
  const [selectedLanguageId, setSelectedLanguageId] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [recentReviews, setRecentReviews] = useState<Review[]>([]);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [selectedAudioId, setSelectedAudioId] = useState<string | null>(null);

  const tabRefs = useRef<
    Partial<Record<ModerationTabId, HTMLButtonElement | null>>
  >({});

  const canModerate = Boolean(
    selectedLanguageId &&
      userId &&
      isLanguageStaff(roleContext, selectedLanguageId, ['moderator', 'steward']),
  );

  const loadQueue = useCallback(
    async (langId: string) => {
      if (!langId) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const [allEntries, stats] = await Promise.all([
          repo.searchEntries({
            languageId: langId,
            includeNonValidated: true,
          }),
          repo.getAdminStats(langId),
        ]);
        setEntries(allEntries);
        setRecentReviews(stats.recentReviews);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Impossible de charger la file de modération.',
        );
      } finally {
        setLoading(false);
      }
    },
    [repo],
  );

  useEffect(() => {
    let active = true;
    repo.listManageableLanguages().then((allLangs) => {
      if (!active) return;
      const langs = allLangs.filter(
        (l) => l.status !== 'archived' || l.id === requestedLanguageId,
      );
      setLanguages(langs);
      if (
        requestedLanguageId &&
        langs.some((l) => l.id === requestedLanguageId)
      ) {
        setSelectedLanguageId(requestedLanguageId);
      } else if (langs[0]) {
        setSelectedLanguageId((prev) =>
          prev && langs.some((l) => l.id === prev) ? prev : langs[0]!.id,
        );
      } else {
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [repo, requestedLanguageId]);

  useEffect(() => {
    if (!selectedLanguageId) return;
    void loadQueue(selectedLanguageId);
  }, [selectedLanguageId, loadQueue]);

  const pendingEntries = useMemo(
    () => entries.filter((e) => e.status === 'pending'),
    [entries],
  );

  const pendingAudios = useMemo(() => {
    const items: Array<{entry: Entry; audio: AudioRecording}> = [];
    for (const entry of entries) {
      for (const audio of entry.audio_recordings) {
        if (audio.status === 'pending') {
          items.push({entry, audio});
        }
      }
    }
    return items;
  }, [entries]);

  const selectedEntry = useMemo(
    () =>
      pendingEntries.find((e) => e.id === selectedEntryId) ??
      pendingEntries[0] ??
      null,
    [pendingEntries, selectedEntryId],
  );

  const selectedAudioItem = useMemo(
    () =>
      pendingAudios.find(({audio}) => audio.id === selectedAudioId) ??
      pendingAudios[0] ??
      null,
    [pendingAudios, selectedAudioId],
  );

  const tabs = useMemo(
    () => [
      {
        id: 'entrees' as ModerationTabId,
        label: isFr ? 'Entrées' : 'Entries',
        badge: pendingEntries.length,
      },
      {
        id: 'audios' as ModerationTabId,
        label: 'Audios',
        badge: pendingAudios.length,
      },
      {
        id: 'historique' as ModerationTabId,
        label: isFr ? 'Historique' : 'History',
        badge: recentReviews.length,
      },
    ],
    [isFr, pendingAudios.length, pendingEntries.length, recentReviews.length],
  );

  const requestedTab = searchParams.get('onglet') as ModerationTabId | null;
  const activeTab: ModerationTabId =
    requestedTab && tabs.some((t) => t.id === requestedTab)
      ? requestedTab
      : 'entrees';

  const selectTab = (tabId: ModerationTabId) => {
    const next = new URLSearchParams(searchParams);
    next.set('onglet', tabId);
    setSearchParams(next, {replace: true});
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const nextIndex = (currentIndex + delta + tabs.length) % tabs.length;
    const nextTab = tabs[nextIndex];
    if (nextTab) {
      selectTab(nextTab.id);
      tabRefs.current[nextTab.id]?.focus();
    }
  };

  const loadAudioPlaybackUrl = async (audio: AudioRecording) => {
    if (audio.preview_url) {
      setSignedUrls((prev) => ({...prev, [audio.id]: audio.preview_url!}));
      return;
    }
    setErrorMsg(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error('Jeton de session requis pour écouter cet audio privé.');
      }
      const res = await fetch(`/api/audio/${audio.id}/url`, {
        headers: {Authorization: `Bearer ${token}`},
      });
      const body = (await res.json()) as {url?: string; error?: string};
      if (!res.ok || !body.url) {
        throw new Error(body.error ?? 'Impossible de charger le flux audio.');
      }
      setSignedUrls((prev) => ({...prev, [audio.id]: body.url!}));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur de lecture audio.',
      );
    }
  };

  const handleModerateEntry = async (
    entryId: string,
    decision: ModerationDecision,
  ) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setBusyId(entryId);
    try {
      const token = await getAccessToken();
      await repo.moderateEntry({
        entryId,
        decision,
        comment: comments[entryId],
        accessToken: token,
      });
      setComments((prev) => ({...prev, [entryId]: ''}));
      setNoticeMsg(
        decision === 'approved'
          ? isFr
            ? 'Entrée validée et publiée.'
            : 'Entry validated and published.'
          : isFr
            ? 'Entrée rejetée et motif enregistré.'
            : 'Entry rejected and reason logged.',
      );
      await loadQueue(selectedLanguageId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Échec de modération.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleModerateAudio = async (
    audioId: string,
    decision: ModerationDecision,
  ) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setBusyId(audioId);
    try {
      const token = await getAccessToken();
      await repo.moderateAudio({
        audioId,
        decision,
        comment: comments[audioId],
        accessToken: token,
      });
      setComments((prev) => ({...prev, [audioId]: ''}));
      setNoticeMsg(
        decision === 'approved'
          ? isFr
            ? 'Audio validé et promu dans le bucket public.'
            : 'Audio validated and promoted to public bucket.'
          : isFr
            ? 'Audio rejeté et motif enregistré.'
            : 'Audio rejected and reason logged.',
      );
      await loadQueue(selectedLanguageId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Échec de modération audio.',
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="w-full space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            {isFr ? 'Modération' : 'Moderation'}
          </p>
          <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            {isFr
              ? 'File de validation'
              : 'Moderation queue'}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            {isFr
              ? 'Relisez les contributions en attente, écoutez les enregistrements privés avant publication et consignez chaque décision.'
              : 'Review awaiting submissions, listen to private audio clips before publication, and log every moderation decision.'}
          </p>
        </div>

        <div className="w-full max-w-xs">
          <label
            htmlFor="mod-lang"
            className="mb-1.5 block text-xs font-medium text-muted-foreground"
          >
            {isFr ? 'Langue à modérer' : 'Language to moderate'}
          </label>
          <select
            id="mod-lang"
            value={selectedLanguageId}
            onChange={(e) => setSelectedLanguageId(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
          >
            {languages.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({l.native_name})
                {l.status === 'draft'
                  ? isFr
                    ? ' — Brouillon'
                    : ' — Draft'
                  : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!canModerate && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert
              className="h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300"
              aria-hidden="true"
            />
            <span>
              {supabaseReady
                ? isFr
                  ? 'Rôle modérateur, responsable (steward) ou administrateur requis.'
                  : 'Moderator, steward, or admin role required.'
                : isFr
                  ? 'En aperçu local, sélectionnez le rôle « moderator » ou « admin » sur /connexion.'
                  : 'In local preview, pick "moderator" or "admin" on /connexion.'}
            </span>
          </div>
          <Link to="/connexion">
            <Button variant="outline" size="sm">
              {isFr ? 'Changer de rôle / Connexion' : 'Account / Role'}
            </Button>
          </Link>
        </div>
      )}

      {errorMsg && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {errorMsg}
        </p>
      )}

      {noticeMsg && (
        <p
          role="status"
          className="rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm text-foreground"
        >
          {noticeMsg}
        </p>
      )}

      <div className="space-y-6">
        <div
          role="tablist"
          aria-label={isFr ? 'Files de modération' : 'Moderation queues'}
          className="flex flex-wrap gap-1 border-b border-border"
        >
          {tabs.map((tab, index) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`mod-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`mod-tabpanel-${tab.id}`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => selectTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={cn(
                  'inline-flex min-h-[44px] items-center gap-2 border-b-2 px-4 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isSelected
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <span>{tab.label}</span>
                <span
                  data-testid={`mod-badge-${tab.id}`}
                  className={cn(
                    'inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums',
                    tab.badge > 0
                      ? 'bg-tint-gold text-gold-ink dark:text-gold'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>

        {/* 1. Entrées en attente */}
        {activeTab === 'entrees' && (
          <section
            id="mod-tabpanel-entrees"
            role="tabpanel"
            aria-labelledby="mod-tab-entrees"
            className="space-y-4"
          >
            {loading ? (
              <div className="h-28 animate-pulse rounded-xl border border-border bg-card" />
            ) : pendingEntries.length === 0 ? (
              <Card>
                <CardContent className="py-6 text-sm text-muted-foreground">
                  {isFr
                    ? 'Aucune entrée en attente pour cette langue.'
                    : 'No entries awaiting review for this language.'}
                </CardContent>
              </Card>
            ) : (
              <SplitLayout
                listWidth="24rem"
                list={
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="font-display text-lg">
                        {isFr
                          ? `À relire (${pendingEntries.length})`
                          : `To review (${pendingEntries.length})`}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="max-h-[420px] divide-y divide-border overflow-y-auto xl:max-h-[calc(100vh-16rem)]">
                        {pendingEntries.map((entry) => {
                          const isSelected = selectedEntry?.id === entry.id;
                          return (
                            <li key={entry.id}>
                              <button
                                type="button"
                                data-testid={`mod-entry-row-${entry.id}`}
                                aria-current={isSelected ? 'true' : undefined}
                                onClick={() => setSelectedEntryId(entry.id)}
                                className={cn(
                                  'flex min-h-[52px] w-full flex-col gap-0.5 rounded-lg px-2.5 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                  isSelected
                                    ? 'bg-primary/10 ring-1 ring-primary/30'
                                    : 'hover:bg-muted/40',
                                )}
                              >
                                <span className="font-target text-base font-semibold text-foreground">
                                  {entry.headword}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {entry.entry_type} · {entry.senses.length}{' '}
                                  {isFr ? 'sens' : 'sense(s)'} · {entry.source}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </CardContent>
                  </Card>
                }
                detail={
                  selectedEntry ? (
                    <Card data-testid={`mod-entry-detail-${selectedEntry.id}`}>
                      <CardHeader>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <CardTitle className="font-target text-2xl font-bold">
                            {selectedEntry.headword}
                          </CardTitle>
                          <p className="text-xs text-muted-foreground">
                            {selectedEntry.entry_type} · {selectedEntry.source}
                            {selectedEntry.variant
                              ? ` · ${selectedEntry.variant}`
                              : ''}
                          </p>
                        </div>
                        {(selectedEntry.ipa || selectedEntry.tone_notes) && (
                          <CardDescription>
                            {selectedEntry.ipa && (
                              <span className="font-target mr-3">
                                /{selectedEntry.ipa}/
                              </span>
                            )}
                            {selectedEntry.tone_notes}
                          </CardDescription>
                        )}
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-2 border-t border-border pt-3 text-sm">
                          {selectedEntry.senses.map((s) => (
                            <div key={s.id}>
                              <p className="text-xs text-muted-foreground">
                                <span className="tabular-nums">
                                  {s.position}.
                                </span>{' '}
                                {s.part_of_speech ?? '—'}
                              </p>
                              {s.translations.map((tr) => (
                                <p key={tr.id}>
                                  <span className="text-xs uppercase text-muted-foreground">
                                    [{tr.lang_code}]
                                  </span>{' '}
                                  {tr.text}
                                </p>
                              ))}
                              {s.examples.map((ex) => (
                                <p
                                  key={ex.id}
                                  className="mt-1 text-xs text-muted-foreground"
                                >
                                  <span className="font-target text-foreground">
                                    « {ex.text_source} »
                                  </span>{' '}
                                  — {ex.text_fr}
                                </p>
                              ))}
                            </div>
                          ))}
                        </div>

                        {selectedEntry.notes && (
                          <p className="text-xs text-muted-foreground">
                            {selectedEntry.notes}
                          </p>
                        )}

                        <div className="space-y-3 border-t border-border pt-3">
                          <Input
                            value={comments[selectedEntry.id] ?? ''}
                            onChange={(e) =>
                              setComments((prev) => ({
                                ...prev,
                                [selectedEntry.id]: e.target.value,
                              }))
                            }
                            placeholder={
                              isFr
                                ? 'Commentaire de révision (obligatoire en cas de rejet)...'
                                : 'Review comment (required on rejection)...'
                            }
                          />
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="min-h-[44px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                              disabled={
                                !canModerate || busyId === selectedEntry.id
                              }
                              onClick={() =>
                                void handleModerateEntry(
                                  selectedEntry.id,
                                  'rejected',
                                )
                              }
                            >
                              <XCircle className="h-4 w-4" aria-hidden="true" />
                              <span>{isFr ? 'Rejeter' : 'Reject'}</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              className="min-h-[44px]"
                              disabled={
                                !canModerate || busyId === selectedEntry.id
                              }
                              onClick={() =>
                                void handleModerateEntry(
                                  selectedEntry.id,
                                  'approved',
                                )
                              }
                            >
                              <CheckCircle2
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                              <span>{isFr ? 'Valider' : 'Approve'}</span>
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ) : null
                }
              />
            )}
          </section>
        )}

        {/* 2. Audios en attente */}
        {activeTab === 'audios' && (
          <section
            id="mod-tabpanel-audios"
            role="tabpanel"
            aria-labelledby="mod-tab-audios"
            className="space-y-4"
          >
            {pendingAudios.length === 0 ? (
              <Card>
                <CardContent className="py-6 text-sm text-muted-foreground">
                  {isFr
                    ? 'Aucun enregistrement audio en attente.'
                    : 'No audio recordings awaiting review.'}
                </CardContent>
              </Card>
            ) : (
              <SplitLayout
                listWidth="24rem"
                list={
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="font-display text-lg">
                        {isFr
                          ? `Audios à écouter (${pendingAudios.length})`
                          : `Audios to review (${pendingAudios.length})`}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="max-h-[420px] divide-y divide-border overflow-y-auto xl:max-h-[calc(100vh-16rem)]">
                        {pendingAudios.map(({entry, audio}) => {
                          const isSelected =
                            selectedAudioItem?.audio.id === audio.id;
                          return (
                            <li key={audio.id}>
                              <button
                                type="button"
                                data-testid={`mod-audio-row-${audio.id}`}
                                aria-current={isSelected ? 'true' : undefined}
                                onClick={() => setSelectedAudioId(audio.id)}
                                className={cn(
                                  'flex min-h-[52px] w-full flex-col gap-0.5 rounded-lg px-2.5 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                  isSelected
                                    ? 'bg-primary/10 ring-1 ring-primary/30'
                                    : 'hover:bg-muted/40',
                                )}
                              >
                                <span className="font-target text-base font-semibold text-foreground">
                                  {entry.headword}
                                </span>
                                <span className="text-xs tabular-nums text-muted-foreground">
                                  {formatDurationMs(audio.duration_ms)} ·{' '}
                                  {formatBytesKB(audio.file_size_bytes)} ·{' '}
                                  {audio.speaker_name ?? 'Locuteur'}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </CardContent>
                  </Card>
                }
                detail={
                  selectedAudioItem ? (
                    (() => {
                      const {entry, audio} = selectedAudioItem;
                      const playUrl =
                        signedUrls[audio.id] ?? audio.preview_url;
                      return (
                        <Card data-testid={`mod-audio-detail-${audio.id}`}>
                          <CardHeader>
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <CardTitle className="font-target text-xl font-bold">
                                <Volume2
                                  className="mr-2 inline h-4 w-4 text-primary"
                                  aria-hidden="true"
                                />
                                {entry.headword}
                              </CardTitle>
                              <span className="text-xs tabular-nums text-muted-foreground">
                                {formatDurationMs(audio.duration_ms)} ·{' '}
                                {formatBytesKB(audio.file_size_bytes)} ·{' '}
                                {audio.speaker_name ?? 'Locuteur'}
                              </span>
                            </div>
                            <CardDescription>
                              Consentement locuteur : {audio.consent_version}
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="space-y-4">
                            {playUrl ? (
                              <audio
                                controls
                                preload="none"
                                src={playUrl}
                                className="w-full"
                              />
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => void loadAudioPlaybackUrl(audio)}
                              >
                                <Play className="h-4 w-4" aria-hidden="true" />
                                <span>
                                  {isFr
                                    ? 'Charger URL signée pour écoute'
                                    : 'Load signed URL to listen'}
                                </span>
                              </Button>
                            )}

                            <div className="space-y-3 border-t border-border pt-3">
                              <Input
                                value={comments[audio.id] ?? ''}
                                onChange={(e) =>
                                  setComments((prev) => ({
                                    ...prev,
                                    [audio.id]: e.target.value,
                                  }))
                                }
                                placeholder={
                                  isFr
                                    ? 'Commentaire audio (obligatoire si rejet)...'
                                    : 'Audio comment (required on rejection)...'
                                }
                              />
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="min-h-[44px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                                  disabled={!canModerate || busyId === audio.id}
                                  onClick={() =>
                                    void handleModerateAudio(
                                      audio.id,
                                      'rejected',
                                    )
                                  }
                                >
                                  <XCircle
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                  <span>{isFr ? 'Rejeter' : 'Reject'}</span>
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  className="min-h-[44px]"
                                  disabled={!canModerate || busyId === audio.id}
                                  onClick={() =>
                                    void handleModerateAudio(
                                      audio.id,
                                      'approved',
                                    )
                                  }
                                >
                                  <CheckCircle2
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {isFr
                                      ? 'Approuver & promouvoir'
                                      : 'Approve & publish'}
                                  </span>
                                </Button>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })()
                  ) : null
                }
              />
            )}
          </section>
        )}

        {/* 3. Historique */}
        {activeTab === 'historique' && (
          <section
            id="mod-tabpanel-historique"
            role="tabpanel"
            aria-labelledby="mod-tab-historique"
          >
            <ReadingLayout>
              <Card>
                <CardHeader>
                  <CardTitle className="font-display text-xl">
                    {isFr
                      ? 'Dernières décisions de révision'
                      : 'Recent review decisions'}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {recentReviews.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {isFr
                        ? 'Aucune décision enregistrée récemment pour cette langue.'
                        : 'No recent review decisions for this language.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-border">
                      {recentReviews.map((rev) => (
                        <div
                          key={rev.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs first:pt-0 last:pb-0"
                        >
                          <span>
                            <strong>{rev.target_type}</strong> · {rev.decision}
                            {rev.comment ? ` — ${rev.comment}` : ''}
                          </span>
                          <span className="tabular-nums text-muted-foreground">
                            {new Date(rev.created_at).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </ReadingLayout>
          </section>
        )}
      </div>
    </div>
  );
}
