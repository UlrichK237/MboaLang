import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import {AudioRecorderPanel} from '@/src/components/AudioRecorderPanel';
import {FormLayout} from '@/src/components/layout';
import {
  insertCharacterAtCursor,
  SpecialCharBar,
} from '@/src/components/SpecialCharBar';
import {Button, buttonVariants} from '@/src/components/ui/button';
import {Card, CardContent} from '@/src/components/ui/card';
import {Input} from '@/src/components/ui/input';
import {Label} from '@/src/components/ui/label';
import {useAuth} from '@/src/hooks/useAuth';
import {useOutbox} from '@/src/hooks/useOutbox';
import {useI18n} from '@/src/i18n';
import {getLexiconRepository, isSupabaseConfigured} from '@/src/lib/lexicon';
import {
  resolveCurrentLanguageId,
  setStoredCurrentLanguageId,
} from '@/src/lib/lexicon/current-language';
import {isLanguageStaff} from '@/src/lib/lexicon/permissions';
import {
  addSkippedPromptId,
  buildThemeSummaries,
  clearSkippedPromptIds,
  getSkippedPromptIds,
  type SayItThemeSummary,
} from '@/src/lib/lexicon/say-it-progress';
import type {
  AttachAudioInput,
  AudioRecording,
  Category,
  CreateEntryInput,
  Entry,
  Language,
  LanguagePrompt,
} from '@/src/lib/lexicon/types';
import {normalizeNFC} from '@/src/lib/lexicon/unicode';
import {createEntrySchema} from '@/src/lib/lexicon/validation';
import type {PendingAudioAttachment} from '@/src/lib/offline/outbox';
import {cn} from '@/src/lib/utils';

export function SayItPage() {
  const {t, locale} = useI18n();
  const {userId, globalRole, roleContext, getAccessToken} = useAuth();
  const repo = useMemo(() => getLexiconRepository(), []);
  const supabaseReady = isSupabaseConfigured();

  const [languages, setLanguages] = useState<Language[]>([]);
  const [languageId, setLanguageId] = useState('');
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);

  const [prompts, setPrompts] = useState<LanguagePrompt[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [answerCounts, setAnswerCounts] = useState<Record<string, number>>({});
  const [answeredIds, setAnsweredIds] = useState<Set<string>>(new Set());
  const [skippedIds, setSkippedIds] = useState<Set<string>>(new Set());
  const [todayCount, setTodayCount] = useState(0);
  const [loadingPrompts, setLoadingPrompts] = useState(false);

  const [selectedThemeId, setSelectedThemeId] = useState<string | null>(null);
  const [sessionQueue, setSessionQueue] = useState<LanguagePrompt[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [recordedCount, setRecordedCount] = useState(0);
  const [skippedCount, setSkippedCount] = useState(0);
  const [offlineQueuedCount, setOfflineQueuedCount] = useState(0);
  const [completed, setCompleted] = useState(false);

  const [writtenAnswer, setWrittenAnswer] = useState('');
  const writtenRef = useRef<HTMLInputElement | null>(null);
  const [pendingAudio, setPendingAudio] =
    useState<PendingAudioAttachment | null>(null);
  const [hasUnconsentedClip, setHasUnconsentedClip] = useState(false);
  const [audioResetToken, setAudioResetToken] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isAuthenticated = Boolean(userId && globalRole !== 'visitor');

  const submitEntry = useCallback(
    async (payload: CreateEntryInput): Promise<Entry> => {
      return repo.createEntry(payload);
    },
    [repo],
  );

  const submitAudio = useCallback(
    async (input: AttachAudioInput): Promise<AudioRecording> => {
      const token = await getAccessToken();
      return repo.attachAudio({
        ...input,
        publish_directly: false,
        access_token: token,
      });
    },
    [repo, getAccessToken],
  );

  const {isOnline, enqueueAndTrySync} = useOutbox(submitEntry, submitAudio);

  useEffect(() => {
    let active = true;
    repo
      .listLanguages()
      .then((langs) => {
        if (!active) return;
        const activeLanguages = langs.filter((l) => l.status === 'active');
        setLanguages(activeLanguages);
        const initialId = resolveCurrentLanguageId(activeLanguages);
        if (initialId) {
          setLanguageId(initialId);
        }
      })
      .catch(() => {
        if (!active) return;
        setLanguages([]);
      });
    return () => {
      active = false;
    };
  }, [repo]);

  useEffect(() => {
    if (!languageId || !isAuthenticated || !userId) {
      setPrompts([]);
      setCategories([]);
      setAnswerCounts({});
      setAnsweredIds(new Set());
      setSkippedIds(new Set());
      setTodayCount(0);
      setSelectedThemeId(null);
      setSessionQueue([]);
      return;
    }

    let active = true;
    setLoadingPrompts(true);
    setErrorMsg(null);

    Promise.all([
      repo.listLanguagePrompts(languageId),
      repo.listCategories(languageId),
      repo.listPromptAnswerCounts(languageId).catch(() => ({})),
      repo.listUserAnsweredPromptIds(languageId, userId).catch(() => []),
      repo.countUserEntriesToday(languageId, userId).catch(() => 0),
    ])
      .then(([promptRows, catRows, countsMap, userAnswered, entriesToday]) => {
        if (!active) return;
        const storedSkipped = getSkippedPromptIds(userId, languageId);
        setPrompts(promptRows);
        setCategories(catRows);
        setAnswerCounts(countsMap);
        setAnsweredIds(new Set(userAnswered));
        setSkippedIds(new Set(storedSkipped));
        setTodayCount(entriesToday);
        setSelectedThemeId(null);
        setSessionQueue([]);
        setCurrentIndex(0);
        setRecordedCount(0);
        setSkippedCount(0);
        setOfflineQueuedCount(0);
        setCompleted(false);
        setPendingAudio(null);
        setHasUnconsentedClip(false);
        setAudioResetToken((prev) => prev + 1);
      })
      .catch((err) => {
        if (!active) return;
        setPrompts([]);
        setErrorMsg(
          err instanceof Error ? err.message : t.sayIt.emptyDescription,
        );
      })
      .finally(() => {
        if (active) setLoadingPrompts(false);
      });

    return () => {
      active = false;
    };
  }, [repo, languageId, userId, isAuthenticated, t.sayIt.emptyDescription]);

  const selectedLanguage = useMemo(
    () => languages.find((l) => l.id === languageId),
    [languages, languageId],
  );

  const canManageLanguagePrompts = Boolean(
    languageId &&
      isAuthenticated &&
      isLanguageStaff(roleContext, languageId, ['steward']),
  );

  const themeSummaries = useMemo(
    () =>
      buildThemeSummaries({
        prompts,
        categories,
        answeredIds,
        skippedIds,
        answerCounts,
        locale,
        generalLabel: t.sayIt.generalThemeName,
      }),
    [
      prompts,
      categories,
      answeredIds,
      skippedIds,
      answerCounts,
      locale,
      t.sayIt.generalThemeName,
    ],
  );

  const recommendedTheme = useMemo(
    () => themeSummaries.find((theme) => !theme.completed) ?? null,
    [themeSummaries],
  );

  const activeTheme = useMemo(
    () => themeSummaries.find((theme) => theme.id === selectedThemeId) ?? null,
    [themeSummaries, selectedThemeId],
  );

  const nextUnfinishedTheme = useMemo(
    () =>
      themeSummaries.find(
        (theme) => !theme.completed && theme.id !== selectedThemeId,
      ) ?? null,
    [themeSummaries, selectedThemeId],
  );

  const currentPrompt = sessionQueue[currentIndex] ?? null;

  const startTheme = (theme: SayItThemeSummary) => {
    setSelectedThemeId(theme.id);
    setSessionQueue(theme.remainingPrompts);
    setCurrentIndex(0);
    setRecordedCount(0);
    setSkippedCount(0);
    setOfflineQueuedCount(0);
    setCompleted(theme.remainingPrompts.length === 0);
    setPendingAudio(null);
    setHasUnconsentedClip(false);
    setAudioResetToken((prev) => prev + 1);
    setErrorMsg(null);
  };

  const handleReturnToThemes = () => {
    setSelectedThemeId(null);
    setSessionQueue([]);
    setCurrentIndex(0);
    setCompleted(false);
    setPendingAudio(null);
    setWrittenAnswer('');
    setHasUnconsentedClip(false);
    setAudioResetToken((prev) => prev + 1);
    setErrorMsg(null);
  };

  const handleResetSkipped = () => {
    if (!userId || !languageId) return;
    clearSkippedPromptIds(userId, languageId);
    setSkippedIds(new Set());
    handleReturnToThemes();
  };

  const advanceToNextPrompt = () => {
    setPendingAudio(null);
    setWrittenAnswer('');
    setHasUnconsentedClip(false);
    setAudioResetToken((prev) => prev + 1);
    setErrorMsg(null);
    if (currentIndex + 1 >= sessionQueue.length) {
      setCompleted(true);
    } else {
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const handleInsertSpecialChar = (char: string) => {
    const field = writtenRef.current;
    const {nextValue, nextCursor} = insertCharacterAtCursor(
      writtenAnswer,
      char,
      field?.selectionStart ?? writtenAnswer.length,
      field?.selectionEnd ?? writtenAnswer.length,
    );
    setWrittenAnswer(nextValue);
    window.requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleNext = async () => {
    setErrorMsg(null);
    if (!isAuthenticated) {
      setErrorMsg(t.sayIt.signInRequired);
      return;
    }
    if (!currentPrompt) return;
    if (hasUnconsentedClip && !pendingAudio) {
      setErrorMsg(t.contribute.voiceConsentReminder);
      return;
    }
    const writtenWord = normalizeNFC(writtenAnswer.trim());
    if (!pendingAudio && !writtenWord) {
      setErrorMsg(t.sayIt.answerRequired);
      return;
    }

    const translations: CreateEntryInput['senses'][number]['translations'] = [
      {
        lang_code: 'fr',
        text: normalizeNFC(currentPrompt.text_fr),
        is_primary: true,
      },
    ];
    if (currentPrompt.text_en && currentPrompt.text_en.trim()) {
      translations.push({
        lang_code: 'en',
        text: normalizeNFC(currentPrompt.text_en),
        is_primary: false,
      });
    }

    const rawPayload: CreateEntryInput = {
      language_id: languageId,
      headword: writtenWord || null,
      needsTranscription: !writtenWord,
      entry_type: 'word',
      category_id: currentPrompt.category_id ?? null,
      prompt_id: currentPrompt.id,
      forms: [],
      source: 'communauté',
      status: 'pending',
      senses: [
        {
          position: 1,
          translations,
          examples: [],
        },
      ],
    };

    const parsed = createEntrySchema.safeParse(rawPayload);
    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? t.contribute.missingRequired,
      );
      return;
    }

    const audioAttachment: PendingAudioAttachment | null = pendingAudio
      ? {...pendingAudio, publish_directly: false}
      : null;

    setIsSubmitting(true);
    try {
      if (!isOnline) {
        const outboxResult = await enqueueAndTrySync(
          parsed.data,
          audioAttachment,
        );
        if (outboxResult.status === 'error') {
          setErrorMsg(
            outboxResult.errorMessage ?? t.contribute.audioUploadFailed,
          );
          return;
        }
        setAnsweredIds((prev) => new Set(prev).add(currentPrompt.id));
        setAnswerCounts((prev) => ({
          ...prev,
          [currentPrompt.id]: (prev[currentPrompt.id] ?? 0) + 1,
        }));
        setRecordedCount((prev) => prev + 1);
        setTodayCount((prev) => prev + 1);
        setOfflineQueuedCount((prev) => prev + 1);
        advanceToNextPrompt();
        return;
      }

      const created = await submitEntry(parsed.data);
      try {
        if (audioAttachment) {
          await submitAudio({
            entry_id: created.id,
            ...audioAttachment,
          });
        }
      } catch (audioError) {
        try {
          await repo.deleteEntry(created.id);
        } catch {
          // Conserve le message d'erreur de l'envoi audio
        }
        setErrorMsg(
          audioError instanceof Error
            ? audioError.message
            : t.contribute.audioUploadFailed,
        );
        return;
      }

      setAnsweredIds((prev) => new Set(prev).add(currentPrompt.id));
      setAnswerCounts((prev) => ({
        ...prev,
        [currentPrompt.id]: (prev[currentPrompt.id] ?? 0) + 1,
      }));
      setRecordedCount((prev) => prev + 1);
      setTodayCount((prev) => prev + 1);
      advanceToNextPrompt();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : t.contribute.audioUploadFailed,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkip = () => {
    if (isSubmitting || !currentPrompt) return;
    if (userId && languageId) {
      const nextSkipped = addSkippedPromptId(
        userId,
        languageId,
        currentPrompt.id,
      );
      setSkippedIds(new Set(nextSkipped));
    } else {
      setSkippedIds((prev) => new Set(prev).add(currentPrompt.id));
    }
    setSkippedCount((prev) => prev + 1);
    advanceToNextPrompt();
  };

  const progressPercent =
    sessionQueue.length > 0
      ? Math.round(((currentIndex + 1) / sessionQueue.length) * 100)
      : 0;

  return (
    <div className="w-full space-y-8">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-medium text-muted-foreground">
          {t.sayIt.kicker}
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {t.sayIt.titleForLanguage(selectedLanguage?.name)}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          {t.sayIt.subtitle}
        </p>
      </div>

      {!isAuthenticated && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
        >
          <p>
            {supabaseReady
              ? t.sayIt.signInRequired
              : t.contribute.signInPromptPreview}
          </p>
          <Link
            to="/connexion"
            className={buttonVariants({variant: 'outline', size: 'sm'})}
          >
            {t.nav.login}
          </Link>
        </div>
      )}

      <FormLayout
        mainMaxWidth="xl"
        aside={
          <Card className="bg-muted/25">
            <CardContent className="space-y-4 p-6">
              <h2 className="font-display text-lg font-semibold text-foreground">
                {t.sayIt.guideTitle}
              </h2>
              <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
                <p>{t.sayIt.guideStep1}</p>
                <p>{t.sayIt.guideStep2}</p>
                <p>{t.sayIt.guideStep3}</p>
              </div>
              <div className="border-t border-border pt-4">
                <Link
                  to="/contribuer"
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t.sayIt.freeContributeLink}
                </Link>
              </div>
            </CardContent>
          </Card>
        }
      >
        <div className="space-y-6">
          {languages.length > 1 && selectedLanguage && (
            <div className="space-y-2 rounded-lg bg-muted/40 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-foreground">
                  <span className="text-muted-foreground">
                    {t.contribute.languageLabel} :{' '}
                  </span>
                  <span>{selectedLanguage.name}</span>
                </p>
                <button
                  type="button"
                  id="sayit-lang-toggle"
                  aria-expanded={showLanguagePicker}
                  onClick={() => setShowLanguagePicker((prev) => !prev)}
                  className="min-h-[44px] rounded-lg px-3 text-sm font-medium text-primary transition-colors hover:bg-muted cursor-pointer"
                >
                  {t.contribute.changeLanguage}
                </button>
              </div>

              {showLanguagePicker && (
                <div className="pt-1">
                  <Label htmlFor="sayit-lang" className="sr-only">
                    {t.contribute.languageLabel}
                  </Label>
                  <select
                    id="sayit-lang"
                    value={languageId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setLanguageId(nextId);
                      setStoredCurrentLanguageId(nextId);
                      setShowLanguagePicker(false);
                    }}
                    className="min-h-[48px] w-full rounded-[14px] border-[1.5px] border-input bg-background px-3 text-base text-foreground"
                  >
                    {languages.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.native_name})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {isAuthenticated && todayCount > 0 && (
            <div
              role="status"
              data-testid="sayit-today-banner"
              className="flex items-center gap-3 rounded-xl border border-primary/25 bg-primary/8 px-4 py-3 text-sm font-semibold text-foreground"
            >
              <Sparkles
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span className="tabular-nums">
                {t.sayIt.todayCountBanner(todayCount)}
              </span>
            </div>
          )}

          {!isAuthenticated ? null : loadingPrompts ? (
            <div
              className="h-64 animate-pulse rounded-xl border border-border bg-card"
              aria-busy="true"
            />
          ) : prompts.length === 0 ? (
            <Card data-testid="sayit-empty">
              <CardContent className="space-y-4 p-6 sm:p-8">
                <h2 className="font-display text-xl font-semibold text-foreground">
                  {t.sayIt.emptyTitle}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t.sayIt.emptyDescription}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  {canManageLanguagePrompts && (
                    <Link
                      to="/admin?onglet=langues"
                      className={buttonVariants({
                        variant: 'outline',
                        size: 'sm',
                      })}
                    >
                      {t.sayIt.managePromptsLink}
                    </Link>
                  )}
                  <Link
                    to="/contribuer"
                    className={buttonVariants({
                      variant: 'default',
                      size: 'sm',
                    })}
                  >
                    {t.sayIt.freeContributeLink}
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : selectedThemeId === null ? (
            <div className="space-y-6" data-testid="sayit-theme-picker">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <h2 className="font-display text-2xl font-semibold text-foreground">
                    {t.sayIt.themesTitle}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {t.sayIt.themesSubtitle}
                  </p>
                </div>

                {recommendedTheme && (
                  <Button
                    type="button"
                    size="lg"
                    data-testid="sayit-start-btn"
                    onClick={() => startTheme(recommendedTheme)}
                    className="min-h-[52px] w-full sm:w-auto text-base font-semibold"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>{t.sayIt.startButton}</span>
                  </Button>
                )}
              </div>

              {!recommendedTheme && (
                <Card
                  data-testid="sayit-all-completed"
                  className="border-primary/30"
                >
                  <CardContent className="space-y-4 p-6">
                    <div className="flex items-start gap-3">
                      <CheckCircle2
                        className="mt-0.5 h-6 w-6 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <div className="space-y-1">
                        <h3 className="font-display text-lg font-semibold text-foreground">
                          {t.sayIt.allThemesCompletedTitle}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          {t.sayIt.allThemesCompletedDescription}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {skippedIds.size > 0 && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleResetSkipped}
                          className="min-h-[44px] w-full sm:w-auto"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>{t.sayIt.resetSkippedButton}</span>
                        </Button>
                      )}
                      <Link
                        to="/dictionnaire"
                        className={cn(
                          buttonVariants({variant: 'default'}),
                          'min-h-[44px] w-full sm:w-auto',
                        )}
                      >
                        {t.sayIt.browseDictionary}
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                {themeSummaries.map((theme) => {
                  const isRecommended = recommendedTheme?.id === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      disabled={theme.completed}
                      data-testid={`sayit-theme-card-${theme.id}`}
                      onClick={() => startTheme(theme)}
                      className={cn(
                        'flex min-h-[124px] w-full min-w-0 flex-col justify-between gap-4 rounded-xl border p-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        theme.completed
                          ? 'border-border bg-muted/30 text-muted-foreground cursor-default'
                          : isRecommended
                            ? 'border-primary bg-card shadow-xs hover:bg-primary/5 cursor-pointer'
                            : 'border-border bg-card hover:border-primary/50 hover:bg-muted/30 cursor-pointer',
                      )}
                    >
                      <div className="flex w-full items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <p className="font-display text-lg font-semibold leading-snug text-foreground break-words">
                            {theme.name}
                          </p>
                          <p className="text-sm tabular-nums text-muted-foreground">
                            {t.sayIt.remainingLabel(theme.remainingCount)}
                          </p>
                        </div>
                        {theme.completed ? (
                          <CheckCircle2
                            className="mt-0.5 h-5 w-5 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                        ) : isRecommended ? (
                          <span className="shrink-0 text-xs font-semibold text-primary">
                            {t.sayIt.recommendedLabel}
                          </span>
                        ) : null}
                      </div>

                      <div className="w-full space-y-1.5">
                        <div className="flex items-center justify-between text-xs tabular-nums text-muted-foreground">
                          <span>
                            {t.sayIt.themeProgressCounts(
                              theme.doneCount,
                              theme.totalPrompts,
                            )}
                          </span>
                          <span>{theme.progressPercent}%</span>
                        </div>
                        <div
                          className="h-2 w-full overflow-hidden rounded-full bg-muted"
                          aria-hidden="true"
                        >
                          <div
                            className="h-full bg-primary transition-all duration-200"
                            style={{width: `${theme.progressPercent}%`}}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : completed ? (
            <Card
              data-testid="sayit-completed"
              className="w-full border-primary/30"
            >
              <CardContent className="space-y-5 p-6 sm:p-8">
                <div className="flex items-start gap-3">
                  <CheckCircle2
                    className="mt-0.5 h-7 w-7 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <div className="space-y-2">
                    <h2 className="font-display text-xl font-semibold text-foreground sm:text-2xl">
                      {activeTheme
                        ? t.sayIt.themeCompletedTitle(activeTheme.name)
                        : t.sayIt.completedTitle}
                    </h2>
                    <p className="text-base leading-relaxed text-muted-foreground">
                      {t.sayIt.completedSummary(recordedCount, skippedCount)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {t.sayIt.themeCompletedDescription}
                    </p>
                    {offlineQueuedCount > 0 && (
                      <p className="text-sm text-muted-foreground">
                        {t.sayIt.completedOfflineNote}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {nextUnfinishedTheme ? (
                    <Button
                      type="button"
                      size="lg"
                      data-testid="sayit-next-theme-btn"
                      onClick={() => startTheme(nextUnfinishedTheme)}
                      className="min-h-[52px] w-full sm:w-auto text-base font-semibold"
                    >
                      <span>{t.sayIt.nextThemeButton}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  ) : skippedIds.size > 0 ? (
                    <Button
                      type="button"
                      size="lg"
                      onClick={handleResetSkipped}
                      className="min-h-[52px] w-full sm:w-auto text-base font-semibold"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>{t.sayIt.resetSkippedButton}</span>
                    </Button>
                  ) : null}

                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    data-testid="sayit-change-theme-btn"
                    onClick={handleReturnToThemes}
                    className="min-h-[52px] w-full sm:w-auto text-base font-semibold"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>{t.sayIt.changeThemeButton}</span>
                  </Button>

                  <Link
                    to="/dictionnaire"
                    className={cn(
                      buttonVariants({variant: 'ghost', size: 'lg'}),
                      'min-h-[52px] w-full sm:w-auto text-base font-semibold',
                    )}
                  >
                    {t.sayIt.browseDictionary}
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : (
            currentPrompt && (
              <div className="space-y-6" data-testid="sayit-active-prompt">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid="sayit-change-theme-btn"
                    onClick={handleReturnToThemes}
                    className="min-h-[44px]"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>{t.sayIt.changeThemeButton}</span>
                  </Button>

                  {activeTheme && (
                    <span
                      data-testid="sayit-active-theme-name"
                      className="text-sm font-semibold text-foreground"
                    >
                      {activeTheme.name}
                    </span>
                  )}
                </div>

                <Card className="border-primary/25 bg-card">
                  <CardContent className="space-y-4 p-6 sm:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        data-testid="sayit-progress"
                        className="text-xs font-semibold tabular-nums text-muted-foreground"
                      >
                        {t.sayIt.progressLabel(
                          currentIndex + 1,
                          sessionQueue.length,
                        )}
                      </span>
                      {activeTheme && (
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {t.sayIt.themeRemainingProgress(
                            activeTheme.remainingCount,
                          )}
                        </span>
                      )}
                    </div>

                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full bg-primary transition-all duration-200"
                        style={{width: `${progressPercent}%`}}
                      />
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <p
                        data-testid="sayit-prompt-fr"
                        className="font-display text-2xl font-semibold leading-snug text-foreground sm:text-3xl"
                      >
                        {currentPrompt.text_fr}
                      </p>
                      {locale === 'en' && currentPrompt.text_en && (
                        <p
                          data-testid="sayit-prompt-en"
                          className="text-sm text-muted-foreground"
                        >
                          {currentPrompt.text_en}
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <AudioRecorderPanel
                  value={pendingAudio}
                  onChange={setPendingAudio}
                  onHasUnconsentedClipChange={setHasUnconsentedClip}
                  resetToken={audioResetToken}
                  allowDirectPublish={false}
                  mode="simple"
                  hideSpeakerName
                  hintText={t.sayIt.recordHint}
                />

                <div className="space-y-2">
                  <p className="text-center text-sm font-medium text-muted-foreground">
                    {t.sayIt.orWrite}
                  </p>
                  <Label
                    htmlFor="sayit-written"
                    className="text-base font-semibold text-foreground"
                  >
                    {t.sayIt.writeLabel(selectedLanguage?.name)}
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    {t.sayIt.writeHelper}
                  </p>
                  <Input
                    ref={writtenRef}
                    id="sayit-written"
                    data-testid="sayit-written-input"
                    value={writtenAnswer}
                    onChange={(e) => setWrittenAnswer(e.target.value)}
                    className="font-target min-h-[54px] text-xl"
                    placeholder={t.sayIt.writePlaceholder}
                  />
                  {selectedLanguage && (
                    <SpecialCharBar
                      characters={selectedLanguage.special_chars}
                      onInsert={handleInsertSpecialChar}
                    />
                  )}
                </div>

                {errorMsg && (
                  <p
                    className="text-sm font-medium text-destructive"
                    role="alert"
                  >
                    {errorMsg}
                  </p>
                )}

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Button
                    type="button"
                    size="lg"
                    data-testid="sayit-next-btn"
                    disabled={
                      isSubmitting || (!pendingAudio && !writtenAnswer.trim())
                    }
                    onClick={() => void handleNext()}
                    className="min-h-[54px] w-full sm:w-auto text-base font-semibold"
                  >
                    <span>
                      {isSubmitting
                        ? t.sayIt.submittingButton
                        : t.sayIt.nextButton}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    data-testid="sayit-skip-btn"
                    disabled={isSubmitting}
                    onClick={handleSkip}
                    className="min-h-[54px] w-full sm:w-auto text-base font-medium"
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                    <span>{t.sayIt.skipButton}</span>
                  </Button>
                </div>
              </div>
            )
          )}
        </div>
      </FormLayout>
    </div>
  );
}
