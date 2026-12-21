import {
  AlertTriangle,
  CheckCircle2,
  Play,
  ShieldAlert,
  SkipForward,
  Volume2,
  XCircle,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Link, useSearchParams} from 'react-router-dom';
import {
  insertCharacterAtCursor,
  SpecialCharBar,
} from '@/src/components/SpecialCharBar';
import {TranscriptionAudioPlayer} from '@/src/components/TranscriptionAudioPlayer';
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
import {Label} from '@/src/components/ui/label';
import {useAuth} from '@/src/hooks/useAuth';
import {useI18n} from '@/src/i18n';
import {formatBytesKB, formatDurationMs} from '@/src/lib/audio/recorder';
import {getLexiconRepository, isSupabaseConfigured} from '@/src/lib/lexicon';
import {findDuplicateCandidates} from '@/src/lib/lexicon/duplicates';
import {isLanguageStaff} from '@/src/lib/lexicon/permissions';
import type {
  AudioRecording,
  Entry,
  Language,
  ModerationDecision,
  Review,
} from '@/src/lib/lexicon/types';
import {normalizeNFC} from '@/src/lib/lexicon/unicode';
import {cn} from '@/src/lib/utils';

type ModerationTabId = 'entrees' | 'transcrire' | 'audios' | 'historique';

export function ModerationPage() {
  const {locale} = useI18n();
  const isFr = locale === 'fr';
  const {userId, roleContext, getAccessToken} = useAuth();
  const repo = useMemo(() => getLexiconRepository(), []);
  const supabaseReady = isSupabaseConfigured();

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedLanguageId = searchParams.get('lang') ?? '';

  const [rawLanguages, setRawLanguages] = useState<Language[]>([]);
  const [selectedLanguageId, setSelectedLanguageId] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [recentReviews, setRecentReviews] = useState<Review[]>([]);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [loadingAudioIds, setLoadingAudioIds] = useState<Record<string, boolean>>(
    {},
  );

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [selectedTranscribeId, setSelectedTranscribeId] = useState<
    string | null
  >(null);
  const [selectedAudioId, setSelectedAudioId] = useState<string | null>(null);

  // État du poste de transcription (VO2)
  const [transcribeHeadword, setTranscribeHeadword] = useState('');
  const [transcribeToneNotes, setTranscribeToneNotes] = useState('');
  const [transcribeIpa, setTranscribeIpa] = useState('');
  const [transcribeComment, setTranscribeComment] = useState('');
  const [activeTranscribeField, setActiveTranscribeField] = useState<
    'headword' | 'ipa'
  >('headword');
  const transcribeHeadwordRef = useRef<HTMLInputElement | null>(null);
  const transcribeIpaRef = useRef<HTMLInputElement | null>(null);

  const isTouchDevice = useMemo(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(pointer: coarse)').matches;
  }, []);

  const tabRefs = useRef<
    Partial<Record<ModerationTabId, HTMLButtonElement | null>>
  >({});

  // Limite les langues proposées à celles où l'utilisateur est modérateur/responsable/admin
  const languages = useMemo(() => {
    const nonArchived = rawLanguages.filter(
      (l) => l.status !== 'archived' || l.id === requestedLanguageId,
    );
    if (!userId) return nonArchived;
    const staffOnly = nonArchived.filter((l) =>
      isLanguageStaff(roleContext, l.id, ['moderator', 'steward']),
    );
    return staffOnly.length > 0 ? staffOnly : nonArchived;
  }, [rawLanguages, requestedLanguageId, roleContext, userId]);

  const selectedLanguage = useMemo(
    () => languages.find((l) => l.id === selectedLanguageId) ?? null,
    [languages, selectedLanguageId],
  );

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
      setRawLanguages(allLangs);
      if (allLangs.length === 0) {
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [repo]);

  useEffect(() => {
    if (languages.length === 0) {
      if (rawLanguages.length > 0) {
        setLoading(false);
      }
      return;
    }
    if (
      requestedLanguageId &&
      languages.some((l) => l.id === requestedLanguageId)
    ) {
      setSelectedLanguageId(requestedLanguageId);
      return;
    }
    setSelectedLanguageId((prev) =>
      prev && languages.some((l) => l.id === prev) ? prev : languages[0]!.id,
    );
  }, [languages, rawLanguages.length, requestedLanguageId]);

  useEffect(() => {
    if (!selectedLanguageId) return;
    void loadQueue(selectedLanguageId);
  }, [selectedLanguageId, loadQueue]);

  const pendingEntries = useMemo(
    () => entries.filter((e) => e.status === 'pending'),
    [entries],
  );

  const toTranscribeEntries = useMemo(
    () =>
      entries.filter(
        (e) =>
          e.needsTranscription &&
          e.status === 'pending' &&
          e.audio_recordings.length > 0,
      ),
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

  const selectedTranscribeEntry = useMemo(
    () =>
      toTranscribeEntries.find((e) => e.id === selectedTranscribeId) ??
      toTranscribeEntries[0] ??
      null,
    [toTranscribeEntries, selectedTranscribeId],
  );

  const selectedTranscribeAudio = useMemo(() => {
    if (!selectedTranscribeEntry) return null;
    return (
      selectedTranscribeEntry.audio_recordings.find(
        (a) => a.status === 'pending',
      ) ??
      selectedTranscribeEntry.audio_recordings[0] ??
      null
    );
  }, [selectedTranscribeEntry]);

  useEffect(() => {
    setTranscribeHeadword('');
    setTranscribeToneNotes(selectedTranscribeEntry?.tone_notes ?? '');
    setTranscribeIpa(selectedTranscribeEntry?.ipa ?? '');
    setTranscribeComment('');
    setActiveTranscribeField('headword');
  }, [selectedTranscribeEntry?.id, selectedTranscribeEntry?.ipa, selectedTranscribeEntry?.tone_notes]);

  const transcribeDuplicateCandidates = useMemo(() => {
    if (!selectedTranscribeEntry || !transcribeHeadword.trim()) return [];
    return findDuplicateCandidates(
      transcribeHeadword,
      entries.filter((e) => e.id !== selectedTranscribeEntry.id),
      selectedLanguage?.search_folding ?? {},
    );
  }, [
    entries,
    selectedLanguage?.search_folding,
    selectedTranscribeEntry,
    transcribeHeadword,
  ]);

  const selectedAudioItem = useMemo(
    () =>
      pendingAudios.find(({audio}) => audio.id === selectedAudioId) ??
      pendingAudios[0] ??
      null,
    [pendingAudios, selectedAudioId],
  );

  const tabs = useMemo(() => {
    const base = [
      {
        id: 'entrees' as ModerationTabId,
        label: isFr ? 'Entrées' : 'Entries',
        badge: pendingEntries.length,
      },
      ...(canModerate
        ? [
            {
              id: 'transcrire' as ModerationTabId,
              label: isFr ? 'À transcrire' : 'To transcribe',
              badge: toTranscribeEntries.length,
            },
          ]
        : []),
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
    ];
    return base;
  }, [
    canModerate,
    isFr,
    pendingAudios.length,
    pendingEntries.length,
    recentReviews.length,
    toTranscribeEntries.length,
  ]);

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

  const loadAudioPlaybackUrl = useCallback(
    async (audio: AudioRecording) => {
      if (audio.preview_url) {
        setSignedUrls((prev) => ({...prev, [audio.id]: audio.preview_url!}));
        return;
      }
      setErrorMsg(null);
      setLoadingAudioIds((prev) => ({...prev, [audio.id]: true}));
      try {
        const token = await getAccessToken();
        if (!token) {
          throw new Error(
            'Jeton de session requis pour écouter cet audio privé.',
          );
        }
        const res = await fetch(`/api/audio/${audio.id}/url`, {
          headers: {Authorization: `Bearer ${token}`},
        });
        const body = (await res.json()) as {url?: string; error?: string};
        if (!res.ok || !body.url) {
          throw new Error(
            body.error ?? 'Impossible de charger le flux audio.',
          );
        }
        setSignedUrls((prev) => ({...prev, [audio.id]: body.url!}));
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Erreur de lecture audio.',
        );
      } finally {
        setLoadingAudioIds((prev) => ({...prev, [audio.id]: false}));
      }
    },
    [getAccessToken],
  );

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

  const handleInsertTranscribeChar = (char: string) => {
    const targetRef =
      activeTranscribeField === 'headword'
        ? transcribeHeadwordRef.current
        : transcribeIpaRef.current;
    const currentValue =
      activeTranscribeField === 'headword' ? transcribeHeadword : transcribeIpa;
    const {nextValue, nextCursor} = insertCharacterAtCursor(
      currentValue,
      char,
      targetRef?.selectionStart ?? currentValue.length,
      targetRef?.selectionEnd ?? currentValue.length,
    );
    if (activeTranscribeField === 'headword') {
      setTranscribeHeadword(nextValue);
    } else {
      setTranscribeIpa(nextValue);
    }
    window.requestAnimationFrame(() => {
      if (targetRef) {
        targetRef.focus();
        targetRef.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const resolveNextTranscribeId = (currentId: string): string | null => {
    const idx = toTranscribeEntries.findIndex((e) => e.id === currentId);
    if (idx < 0 || toTranscribeEntries.length <= 1) return null;
    const remaining = toTranscribeEntries.filter((e) => e.id !== currentId);
    return remaining[idx % remaining.length]?.id ?? remaining[0]?.id ?? null;
  };

  const handleSkipTranscription = () => {
    if (!selectedTranscribeEntry) return;
    setErrorMsg(null);
    if (toTranscribeEntries.length <= 1) {
      setNoticeMsg(
        isFr
          ? 'Une seule entrée à transcrire dans la file.'
          : 'Only one entry left to transcribe.',
      );
      return;
    }
    const nextId = resolveNextTranscribeId(selectedTranscribeEntry.id);
    setSelectedTranscribeId(nextId);
    setNoticeMsg(
      isFr
        ? 'Entrée passée — passage à l’entrée suivante.'
        : 'Skipped — moved to the next entry.',
    );
  };

  const handleTranscribeAndValidate = async () => {
    if (!selectedTranscribeEntry || !canModerate) return;
    setErrorMsg(null);
    setNoticeMsg(null);

    const normalizedHeadword = normalizeNFC(transcribeHeadword);
    if (!normalizedHeadword) {
      setErrorMsg(
        isFr
          ? 'Écrivez le mot dans la langue avant de valider.'
          : 'Please type the written word before validating.',
      );
      return;
    }

    const nextId = resolveNextTranscribeId(selectedTranscribeEntry.id);
    setBusyId(selectedTranscribeEntry.id);
    try {
      const token = await getAccessToken();
      await repo.transcribeEntry({
        entryId: selectedTranscribeEntry.id,
        headword: normalizedHeadword,
        toneNotes: transcribeToneNotes.trim()
          ? normalizeNFC(transcribeToneNotes)
          : null,
        ipa: transcribeIpa.trim() ? normalizeNFC(transcribeIpa) : null,
        comment: transcribeComment.trim() || undefined,
        accessToken: token,
      });
      setSelectedTranscribeId(nextId);
      setNoticeMsg(
        isFr
          ? 'Mot transcrit, validé et audio publié dans le dictionnaire.'
          : 'Word transcribed, validated, and audio published.',
      );
      await loadQueue(selectedLanguageId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Échec de transcription et validation.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectTranscription = async () => {
    if (!selectedTranscribeEntry || !canModerate) return;
    setErrorMsg(null);
    setNoticeMsg(null);

    if (transcribeComment.trim().length < 3) {
      setErrorMsg(
        isFr
          ? 'Un commentaire explicatif (3 caractères minimum) est requis pour rejeter.'
          : 'A rejection comment (at least 3 characters) is required.',
      );
      return;
    }

    const nextId = resolveNextTranscribeId(selectedTranscribeEntry.id);
    setBusyId(selectedTranscribeEntry.id);
    try {
      const token = await getAccessToken();
      await repo.moderateEntry({
        entryId: selectedTranscribeEntry.id,
        decision: 'rejected',
        comment: transcribeComment.trim(),
        accessToken: token,
      });
      setSelectedTranscribeId(nextId);
      setNoticeMsg(
        isFr
          ? 'Entrée vocale rejetée et motif enregistré.'
          : 'Voice entry rejected and reason logged.',
      );
      await loadQueue(selectedLanguageId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Échec du rejet de l’entrée.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleTranscribeKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleTranscribeAndValidate();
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
                                  {entry.headword ??
                                    (isFr
                                      ? 'Mot vocal à transcrire'
                                      : 'Voice entry to transcribe')}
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
                            {selectedEntry.headword ??
                              (isFr
                                ? 'Mot vocal à transcrire'
                                : 'Voice entry to transcribe')}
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

        {/* 1 bis. Poste de transcription (VO2) */}
        {activeTab === 'transcrire' && canModerate && (
          <section
            id="mod-tabpanel-transcrire"
            role="tabpanel"
            aria-labelledby="mod-tab-transcrire"
            className="space-y-4"
          >
            {loading ? (
              <div className="h-28 animate-pulse rounded-xl border border-border bg-card" />
            ) : toTranscribeEntries.length === 0 ? (
              <Card>
                <CardContent className="py-6 text-sm text-muted-foreground">
                  {isFr
                    ? 'Aucune entrée vocale à transcrire pour cette langue.'
                    : 'No voice entries awaiting transcription for this language.'}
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
                          ? `À transcrire (${toTranscribeEntries.length})`
                          : `To transcribe (${toTranscribeEntries.length})`}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="max-h-[420px] divide-y divide-border overflow-y-auto xl:max-h-[calc(100vh-16rem)]">
                        {toTranscribeEntries.map((entry) => {
                          const isSelected =
                            selectedTranscribeEntry?.id === entry.id;
                          const primaryFr =
                            entry.senses
                              .flatMap((s) => s.translations)
                              .find((tr) => tr.lang_code === 'fr')?.text ??
                            (isFr ? 'Sens non précisé' : 'Meaning missing');
                          const firstAudio = entry.audio_recordings[0];
                          return (
                            <li key={entry.id}>
                              <button
                                type="button"
                                data-testid={`mod-transcribe-row-${entry.id}`}
                                aria-current={isSelected ? 'true' : undefined}
                                onClick={() => setSelectedTranscribeId(entry.id)}
                                className={cn(
                                  'flex min-h-[52px] w-full flex-col gap-0.5 rounded-lg px-2.5 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                  isSelected
                                    ? 'bg-primary/10 ring-1 ring-primary/30'
                                    : 'hover:bg-muted/40',
                                )}
                              >
                                <span className="text-sm font-semibold text-foreground">
                                  {primaryFr}
                                </span>
                                <span className="text-xs tabular-nums text-muted-foreground">
                                  {firstAudio
                                    ? `${formatDurationMs(firstAudio.duration_ms)} · ${firstAudio.speaker_name ?? (isFr ? 'Locuteur' : 'Speaker')}`
                                    : entry.source}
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
                  selectedTranscribeEntry && selectedTranscribeAudio ? (
                    <Card
                      data-testid={`mod-transcribe-detail-${selectedTranscribeEntry.id}`}
                    >
                      <CardHeader>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <CardTitle className="font-display text-xl font-semibold">
                            {isFr
                              ? 'Transcrire ce mot vocal'
                              : 'Transcribe voice entry'}
                          </CardTitle>
                          {!isTouchDevice && (
                            <span className="text-xs text-muted-foreground">
                              {isFr
                                ? 'Raccourci : Ctrl+Entrée pour transcrire et valider'
                                : 'Shortcut: Ctrl+Enter to transcribe and validate'}
                            </span>
                          )}
                        </div>
                        <CardDescription>
                          {selectedLanguage?.name} ·{' '}
                          {selectedTranscribeEntry.source}
                        </CardDescription>
                      </CardHeader>

                      <CardContent>
                        <form
                          className="space-y-5"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleTranscribeAndValidate();
                          }}
                        >
                          {/* Rappel du sens en français */}
                          <div
                            data-testid="transcribe-french-meaning"
                            className="space-y-1.5 rounded-xl border border-border bg-background p-4"
                          >
                            <p className="text-xs font-medium text-muted-foreground">
                              {isFr
                                ? 'Sens indiqué en français'
                                : 'French meaning'}
                            </p>
                            {selectedTranscribeEntry.senses.map((s) => (
                              <div key={s.id} className="space-y-0.5">
                                {s.translations
                                  .filter((tr) => tr.lang_code === 'fr')
                                  .map((tr) => (
                                    <p
                                      key={tr.id}
                                      className="text-lg font-semibold text-foreground"
                                    >
                                      {tr.text}
                                    </p>
                                  ))}
                                {s.translations
                                  .filter((tr) => tr.lang_code === 'en')
                                  .map((tr) => (
                                    <p
                                      key={tr.id}
                                      className="text-xs text-muted-foreground"
                                    >
                                      [EN] {tr.text}
                                    </p>
                                  ))}
                              </div>
                            ))}
                            {selectedTranscribeEntry.notes && (
                              <p className="text-xs text-muted-foreground">
                                {selectedTranscribeEntry.notes}
                              </p>
                            )}
                          </div>

                          {/* Lecteur audio (lecture, 1x / 0,75x, boucle, réécoute) */}
                          <TranscriptionAudioPlayer
                            audio={selectedTranscribeAudio}
                            playUrl={
                              signedUrls[selectedTranscribeAudio.id] ??
                              selectedTranscribeAudio.preview_url
                            }
                            loadingUrl={Boolean(
                              loadingAudioIds[selectedTranscribeAudio.id],
                            )}
                            onRequestUrl={loadAudioPlaybackUrl}
                            isFr={isFr}
                          />

                          {/* Écriture du mot + barre de caractères spéciaux */}
                          <div className="space-y-2.5">
                            <Label
                              htmlFor="transcribe-headword"
                              className="text-base font-semibold text-foreground"
                            >
                              {isFr ? 'Écriture du mot' : 'Written word'} *
                            </Label>
                            <Input
                              ref={transcribeHeadwordRef}
                              id="transcribe-headword"
                              value={transcribeHeadword}
                              onFocus={() =>
                                setActiveTranscribeField('headword')
                              }
                              onKeyDown={handleTranscribeKeyDown}
                              onChange={(e) =>
                                setTranscribeHeadword(e.target.value)
                              }
                              className="font-target min-h-[52px] text-xl"
                              placeholder={
                                isFr
                                  ? 'Écrivez le mot entendu…'
                                  : 'Write the spoken word…'
                              }
                            />

                            {transcribeDuplicateCandidates.length > 0 && (
                              <p
                                data-testid="transcribe-duplicate-warning"
                                className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200"
                              >
                                <AlertTriangle
                                  className="h-4 w-4 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>
                                  {isFr
                                    ? `Ce mot existe déjà dans la langue : ${transcribeDuplicateCandidates
                                        .map((d) => d.entry.headword)
                                        .filter((hw): hw is string =>
                                          Boolean(hw),
                                        )
                                        .join(', ')}`
                                    : `Word already exists in this language: ${transcribeDuplicateCandidates
                                        .map((d) => d.entry.headword)
                                        .filter((hw): hw is string =>
                                          Boolean(hw),
                                        )
                                        .join(', ')}`}
                                </span>
                              </p>
                            )}

                            {selectedLanguage && (
                              <SpecialCharBar
                                characters={selectedLanguage.special_chars}
                                onInsert={handleInsertTranscribeChar}
                              />
                            )}
                          </div>

                          {/* Champs facultatifs Notes de ton et Prononciation */}
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <Label htmlFor="transcribe-tone-notes">
                                {isFr
                                  ? 'Notes de ton (facultatif)'
                                  : 'Tone notes (optional)'}
                              </Label>
                              <Input
                                id="transcribe-tone-notes"
                                value={transcribeToneNotes}
                                onKeyDown={handleTranscribeKeyDown}
                                onChange={(e) =>
                                  setTranscribeToneNotes(e.target.value)
                                }
                                className="min-h-[44px]"
                                placeholder={
                                  isFr
                                    ? 'Ex. ton haut-bas'
                                    : 'E.g. high-low tone'
                                }
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label htmlFor="transcribe-ipa">
                                {isFr
                                  ? 'Prononciation (facultatif)'
                                  : 'Pronunciation (optional)'}
                              </Label>
                              <Input
                                ref={transcribeIpaRef}
                                id="transcribe-ipa"
                                value={transcribeIpa}
                                onFocus={() => setActiveTranscribeField('ipa')}
                                onKeyDown={handleTranscribeKeyDown}
                                onChange={(e) =>
                                  setTranscribeIpa(e.target.value)
                                }
                                className="font-target min-h-[44px]"
                                placeholder="/.../"
                              />
                            </div>
                          </div>

                          {/* Commentaire (obligatoire si rejet) */}
                          <div className="space-y-1.5 border-t border-border pt-4">
                            <Label htmlFor="transcribe-comment">
                              {isFr
                                ? 'Commentaire de révision (obligatoire pour rejeter)'
                                : 'Review comment (required on rejection)'}
                            </Label>
                            <Input
                              id="transcribe-comment"
                              value={transcribeComment}
                              onKeyDown={handleTranscribeKeyDown}
                              onChange={(e) =>
                                setTranscribeComment(e.target.value)
                              }
                              placeholder={
                                isFr
                                  ? 'Ex. audio inaudible ou hors sujet…'
                                  : 'E.g. inaudible audio or off-topic…'
                              }
                            />
                          </div>

                          {/* Boutons d'action */}
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                data-testid="transcribe-skip-btn"
                                disabled={
                                  busyId === selectedTranscribeEntry.id
                                }
                                onClick={handleSkipTranscription}
                                className="min-h-[44px]"
                              >
                                <SkipForward
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                                <span>{isFr ? 'Passer' : 'Skip'}</span>
                              </Button>

                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                data-testid="transcribe-reject-btn"
                                disabled={
                                  busyId === selectedTranscribeEntry.id
                                }
                                onClick={() => void handleRejectTranscription()}
                                className="min-h-[44px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                              >
                                <XCircle
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                                <span>{isFr ? 'Rejeter' : 'Reject'}</span>
                              </Button>
                            </div>

                            <Button
                              type="submit"
                              size="lg"
                              data-testid="transcribe-validate-btn"
                              disabled={busyId === selectedTranscribeEntry.id}
                              className="min-h-[48px] w-full sm:w-auto font-semibold"
                            >
                              <CheckCircle2
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                              <span>
                                {isFr
                                  ? isTouchDevice
                                    ? 'Transcrire et valider'
                                    : 'Transcrire et valider (Ctrl+Entrée)'
                                  : isTouchDevice
                                    ? 'Transcribe and validate'
                                    : 'Transcribe and validate (Ctrl+Enter)'}
                              </span>
                            </Button>
                          </div>
                        </form>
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
                                  {entry.headword ??
                                    (isFr
                                      ? 'Mot vocal à transcrire'
                                      : 'Voice entry to transcribe')}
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
                                {entry.headword ??
                                  (isFr
                                    ? 'Mot vocal à transcrire'
                                    : 'Voice entry to transcribe')}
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
