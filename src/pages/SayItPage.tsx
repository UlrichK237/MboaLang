import {ArrowRight, CheckCircle2, RotateCcw, SkipForward} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {AudioRecorderPanel} from '@/src/components/AudioRecorderPanel';
import {FormLayout} from '@/src/components/layout';
import {Button} from '@/src/components/ui/button';
import {Card, CardContent} from '@/src/components/ui/card';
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
  const [loadingPrompts, setLoadingPrompts] = useState(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [recordedCount, setRecordedCount] = useState(0);
  const [skippedCount, setSkippedCount] = useState(0);
  const [offlineQueuedCount, setOfflineQueuedCount] = useState(0);
  const [completed, setCompleted] = useState(false);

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
    if (!languageId || !isAuthenticated) {
      setPrompts([]);
      setCategories([]);
      return;
    }

    let active = true;
    setLoadingPrompts(true);
    setErrorMsg(null);

    Promise.all([
      repo.listLanguagePrompts(languageId),
      repo.listCategories(languageId),
    ])
      .then(([promptRows, catRows]) => {
        if (!active) return;
        setPrompts(promptRows);
        setCategories(catRows);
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
  }, [repo, languageId, isAuthenticated, t.sayIt.emptyDescription]);

  const selectedLanguage = useMemo(
    () => languages.find((l) => l.id === languageId),
    [languages, languageId],
  );

  const canManageLanguagePrompts = Boolean(
    languageId &&
      isAuthenticated &&
      isLanguageStaff(roleContext, languageId, ['steward']),
  );

  const currentPrompt = prompts[currentIndex] ?? null;
  const currentCategory = useMemo(() => {
    if (!currentPrompt?.category_id) return null;
    return categories.find((c) => c.id === currentPrompt.category_id) ?? null;
  }, [categories, currentPrompt]);

  const advanceToNextPrompt = () => {
    setPendingAudio(null);
    setHasUnconsentedClip(false);
    setAudioResetToken((prev) => prev + 1);
    setErrorMsg(null);
    if (currentIndex + 1 >= prompts.length) {
      setCompleted(true);
    } else {
      setCurrentIndex((prev) => prev + 1);
    }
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
    if (!pendingAudio) {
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
      headword: null,
      needsTranscription: true,
      entry_type: 'word',
      category_id: currentPrompt.category_id ?? null,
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

    const audioAttachment: PendingAudioAttachment = {
      ...pendingAudio,
      publish_directly: false,
    };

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
        setRecordedCount((prev) => prev + 1);
        setOfflineQueuedCount((prev) => prev + 1);
        advanceToNextPrompt();
        return;
      }

      const created = await submitEntry(parsed.data);
      try {
        await submitAudio({
          entry_id: created.id,
          ...audioAttachment,
        });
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

      setRecordedCount((prev) => prev + 1);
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
    setSkippedCount((prev) => prev + 1);
    advanceToNextPrompt();
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setRecordedCount(0);
    setSkippedCount(0);
    setOfflineQueuedCount(0);
    setCompleted(false);
    setPendingAudio(null);
    setHasUnconsentedClip(false);
    setAudioResetToken((prev) => prev + 1);
    setErrorMsg(null);
  };

  const progressPercent =
    prompts.length > 0
      ? Math.round(((currentIndex + 1) / prompts.length) * 100)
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
          <Link to="/connexion">
            <Button variant="outline" size="sm">
              {t.nav.login}
            </Button>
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
                    <Link to="/admin?onglet=langues">
                      <Button variant="outline" size="sm">
                        {t.sayIt.managePromptsLink}
                      </Button>
                    </Link>
                  )}
                  <Link to="/contribuer">
                    <Button variant="default" size="sm">
                      {t.sayIt.freeContributeLink}
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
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
                      {t.sayIt.completedTitle}
                    </h2>
                    <p className="text-base leading-relaxed text-muted-foreground">
                      {t.sayIt.completedSummary(recordedCount, skippedCount)}
                    </p>
                    {offlineQueuedCount > 0 && (
                      <p className="text-sm text-muted-foreground">
                        {t.sayIt.completedOfflineNote}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    size="lg"
                    onClick={handleRestart}
                    className="min-h-[52px] w-full sm:w-auto text-base font-semibold"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>{t.sayIt.restartButton}</span>
                  </Button>
                  <Link to="/dictionnaire" className="w-full sm:w-auto">
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      className="min-h-[52px] w-full sm:w-auto text-base font-semibold"
                    >
                      <span>{t.sayIt.browseDictionary}</span>
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : (
            currentPrompt && (
              <div className="space-y-6" data-testid="sayit-active-prompt">
                <Card className="border-primary/25 bg-card">
                  <CardContent className="space-y-4 p-6 sm:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        data-testid="sayit-progress"
                        className="text-xs font-semibold tabular-nums text-muted-foreground"
                      >
                        {t.sayIt.progressLabel(
                          currentIndex + 1,
                          prompts.length,
                        )}
                      </span>
                      {currentCategory && (
                        <span className="rounded-md bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                          {locale === 'en'
                            ? currentCategory.name_en
                            : currentCategory.name_fr}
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
                    disabled={isSubmitting || !pendingAudio}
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
