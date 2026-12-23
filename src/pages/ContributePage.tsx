import {AlertTriangle, CheckCircle2, ChevronDown, PlusCircle, Send, Volume2} from 'lucide-react';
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
import {findDuplicateCandidates} from '@/src/lib/lexicon/duplicates';
import type {
  AttachAudioInput,
  AudioRecording,
  CreateEntryInput,
  Entry,
  Language,
} from '@/src/lib/lexicon/types';
import {normalizeNFC} from '@/src/lib/lexicon/unicode';
import {createEntrySchema} from '@/src/lib/lexicon/validation';
import type {PendingAudioAttachment} from '@/src/lib/offline/outbox';
import {cn} from '@/src/lib/utils';

export function ContributePage() {
  const {t} = useI18n();
  const {userId, globalRole, getAccessToken} = useAuth();
  const repo = useMemo(() => getLexiconRepository(), []);
  const supabaseReady = isSupabaseConfigured();

  const [languages, setLanguages] = useState<Language[]>([]);
  const [languageId, setLanguageId] = useState('');
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);
  const [existingEntries, setExistingEntries] = useState<Entry[]>([]);

  const [headword, setHeadword] = useState('');
  const [translationFr, setTranslationFr] = useState('');
  const [pendingAudio, setPendingAudio] =
    useState<PendingAudioAttachment | null>(null);
  const [hasUnconsentedClip, setHasUnconsentedClip] = useState(false);
  const [audioResetToken, setAudioResetToken] = useState(0);

  // Détails facultatifs et guide repliés par défaut
  const [showDetails, setShowDetails] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [translationEn, setTranslationEn] = useState('');
  const [partOfSpeech, setPartOfSpeech] = useState('');
  const [ipa, setIpa] = useState('');
  const [toneNotes, setToneNotes] = useState('');
  const [variant, setVariant] = useState('');
  const [exampleSource, setExampleSource] = useState('');
  const [exampleFr, setExampleFr] = useState('');
  const [notes, setNotes] = useState('');

  const [activeTarget, setActiveTarget] = useState<
    'headword' | 'ipa' | 'exampleSource'
  >('headword');
  const headwordRef = useRef<HTMLInputElement | null>(null);
  const ipaRef = useRef<HTMLInputElement | null>(null);
  const exampleRef = useRef<HTMLInputElement | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedState, setSubmittedState] = useState<
    'synced' | 'synced-voice' | 'offline' | null
  >(null);

  const submitEntry = useCallback(
    async (payload: CreateEntryInput): Promise<Entry> => {
      const created = await repo.createEntry(payload);
      setExistingEntries((prev) => [created, ...prev]);
      return created;
    },
    [repo],
  );

  const submitAudio = useCallback(
    async (input: AttachAudioInput): Promise<AudioRecording> => {
      const token = await getAccessToken();
      return repo.attachAudio({...input, access_token: token});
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
    if (!languageId) return;
    let active = true;
    repo
      .searchEntries({languageId, includeNonValidated: true})
      .then((entries) => {
        if (!active) return;
        setExistingEntries(entries);
      })
      .catch(() => {
        if (!active) return;
        setExistingEntries([]);
      });
    return () => {
      active = false;
    };
  }, [repo, languageId]);

  const selectedLanguage = useMemo(
    () => languages.find((l) => l.id === languageId),
    [languages, languageId],
  );

  const duplicateCandidates = useMemo(
    () =>
      headword.trim()
        ? findDuplicateCandidates(
            headword,
            existingEntries,
            selectedLanguage?.search_folding ?? {},
          )
        : [],
    [headword, existingEntries, selectedLanguage],
  );

  const handleInsertSpecialChar = (char: string) => {
    const targetRef =
      activeTarget === 'headword'
        ? headwordRef.current
        : activeTarget === 'ipa'
          ? ipaRef.current
          : exampleRef.current;

    const currentValue =
      activeTarget === 'headword'
        ? headword
        : activeTarget === 'ipa'
          ? ipa
          : exampleSource;

    const {nextValue, nextCursor} = insertCharacterAtCursor(
      currentValue,
      char,
      targetRef?.selectionStart ?? currentValue.length,
      targetRef?.selectionEnd ?? currentValue.length,
    );

    if (activeTarget === 'headword') setHeadword(nextValue);
    else if (activeTarget === 'ipa') setIpa(nextValue);
    else setExampleSource(nextValue);

    window.requestAnimationFrame(() => {
      if (targetRef) {
        targetRef.focus();
        targetRef.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const resetForm = () => {
    setHeadword('');
    setTranslationFr('');
    setPendingAudio(null);
    setHasUnconsentedClip(false);
    setAudioResetToken((prev) => prev + 1);
    setTranslationEn('');
    setPartOfSpeech('');
    setIpa('');
    setToneNotes('');
    setVariant('');
    setExampleSource('');
    setExampleFr('');
    setNotes('');
    setShowDetails(false);
    setActiveTarget('headword');
    setErrorMsg(null);
  };

  const handleAddAnother = () => {
    setSubmittedState(null);
    resetForm();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!userId || globalRole === 'visitor') {
      setErrorMsg(t.contribute.signInRequired);
      return;
    }

    if (hasUnconsentedClip && !pendingAudio) {
      setErrorMsg(t.contribute.voiceConsentReminder);
      return;
    }

    const trimmedHeadword = headword.trim();
    const hasWrittenWord = trimmedHeadword.length > 0;
    const hasVoice = Boolean(pendingAudio);
    const hasFrenchMeaning = translationFr.trim().length > 0;

    if (!hasWrittenWord && !hasVoice && !hasFrenchMeaning) {
      setErrorMsg(t.contribute.missingRequired);
      return;
    }

    if (!hasWrittenWord && !hasVoice) {
      setErrorMsg(t.contribute.missingVoiceOrWord);
      return;
    }

    if (!hasFrenchMeaning) {
      setErrorMsg(t.contribute.missingFrenchMeaning);
      return;
    }

    if (
      (exampleSource.trim() && !exampleFr.trim()) ||
      (!exampleSource.trim() && exampleFr.trim())
    ) {
      setErrorMsg(t.contribute.examplePairRequired);
      return;
    }

    const translations: CreateEntryInput['senses'][number]['translations'] = [
      {
        lang_code: 'fr',
        text: normalizeNFC(translationFr),
        is_primary: true,
      },
    ];
    if (translationEn.trim()) {
      translations.push({
        lang_code: 'en',
        text: normalizeNFC(translationEn),
        is_primary: false,
      });
    }

    const isVoiceOnly = !hasWrittenWord && hasVoice;

    const rawPayload: CreateEntryInput = {
      language_id: languageId,
      headword: hasWrittenWord ? normalizeNFC(trimmedHeadword) : null,
      needsTranscription: !hasWrittenWord,
      ipa: ipa.trim() ? normalizeNFC(ipa) : null,
      tone_notes: toneNotes.trim() ? normalizeNFC(toneNotes) : null,
      entry_type: 'word',
      category_id: null,
      variant: variant.trim() ? normalizeNFC(variant) : null,
      forms: [],
      notes: notes.trim() ? normalizeNFC(notes) : null,
      source: 'communauté',
      status: 'pending',
      senses: [
        {
          position: 1,
          part_of_speech: partOfSpeech.trim()
            ? normalizeNFC(partOfSpeech)
            : null,
          translations,
          examples:
            exampleSource.trim() && exampleFr.trim()
              ? [
                  {
                    text_source: normalizeNFC(exampleSource),
                    text_fr: normalizeNFC(exampleFr),
                    text_en: null,
                  },
                ]
              : [],
        },
      ],
    };

    const parsed = createEntrySchema.safeParse(rawPayload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? t.contribute.missingRequired);
      return;
    }

    setIsSubmitting(true);
    try {
      if (!isOnline) {
        const outboxResult = await enqueueAndTrySync(
          parsed.data,
          pendingAudio ?? undefined,
        );

        if (outboxResult.status === 'error') {
          setErrorMsg(
            outboxResult.errorMessage ?? t.contribute.thankYouOffline,
          );
          return;
        }

        resetForm();
        setSubmittedState('offline');
        return;
      }

      const created = await submitEntry(parsed.data);
      if (pendingAudio) {
        try {
          await submitAudio({
            entry_id: created.id,
            ...pendingAudio,
          });
        } catch (audioError) {
          try {
            await repo.deleteEntry(created.id);
            setExistingEntries((prev) =>
              prev.filter((item) => item.id !== created.id),
            );
          } catch {
            // Préserve le message d'erreur de l'envoi audio
          }
          setErrorMsg(
            audioError instanceof Error
              ? audioError.message
              : t.contribute.audioUploadFailed,
          );
          return;
        }
      }

      resetForm();
      setSubmittedState(isVoiceOnly ? 'synced-voice' : 'synced');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : t.contribute.missingRequired,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full space-y-8">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-medium text-muted-foreground">
          {t.contribute.kicker}
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {t.contribute.title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          {t.contribute.subtitle}
        </p>
        <div className="mt-4">
          <Link
            to="/dis-le"
            data-testid="contribute-sayit-cta"
            className={cn(
              buttonVariants({variant: 'outline', size: 'sm'}),
              'min-h-[44px] w-full sm:w-auto text-sm font-semibold',
            )}
          >
            <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.home.sayItCta}</span>
          </Link>
        </div>
      </div>

      {(!userId || globalRole === 'visitor') && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
        >
          <p>
            {supabaseReady
              ? t.contribute.signInPromptSupabase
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
                {t.contribute.guideTitle}
              </h2>
              <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
                <p>{t.contribute.guideStep1}</p>
                <p>{t.contribute.guideStep2}</p>
                <p>{t.contribute.guideStep3}</p>
              </div>
              <div className="flex flex-col gap-2 border-t border-border pt-4">
                <Link
                  to="/dis-le"
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t.nav.sayIt}
                </Link>
                <Link
                  to="/dictionnaire"
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t.contribute.browseDictionary}
                </Link>
              </div>
            </CardContent>
          </Card>
        }
      >
        <div className="space-y-6">
          {submittedState !== null ? (
        <Card className="w-full border-primary/30">
          <CardContent className="space-y-5 p-6 sm:p-8">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 h-7 w-7 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div className="space-y-2">
                <h2 className="font-display text-xl font-semibold text-foreground sm:text-2xl">
                  {t.contribute.thankYouTitle}
                </h2>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {submittedState === 'synced-voice'
                    ? t.contribute.thankYouVoiceOnly
                    : submittedState === 'synced'
                      ? t.contribute.thankYouSynced
                      : t.contribute.thankYouOffline}
                </p>
              </div>
            </div>

            <Button
              type="button"
              size="lg"
              onClick={handleAddAnother}
              className="min-h-[52px] w-full sm:w-auto text-base font-semibold"
            >
              <PlusCircle className="h-5 w-5" aria-hidden="true" />
              <span>{t.contribute.addAnotherButton}</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="w-full space-y-6"
          noValidate
        >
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
                  id="contrib-lang-toggle"
                  aria-expanded={showLanguagePicker}
                  onClick={() => setShowLanguagePicker((prev) => !prev)}
                  className="min-h-[44px] rounded-lg px-3 text-sm font-medium text-primary transition-colors hover:bg-muted cursor-pointer"
                >
                  {t.contribute.changeLanguage}
                </button>
              </div>

              {showLanguagePicker && (
                <div className="pt-1">
                  <Label htmlFor="contrib-lang" className="sr-only">
                    {t.contribute.languageLabel}
                  </Label>
                  <select
                    id="contrib-lang"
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

              {/* 1. Gros bouton micro "Dire le mot à voix haute" en premier */}
              <AudioRecorderPanel
                value={pendingAudio}
                onChange={setPendingAudio}
                onHasUnconsentedClipChange={setHasUnconsentedClip}
                resetToken={audioResetToken}
                allowDirectPublish={false}
                mode="simple"
              />

              {/* 2. Le mot en [nom de la langue] (facultatif) + barre de caractères spéciaux juste dessous */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Label
                    htmlFor="contrib-headword"
                    className="text-base font-semibold text-foreground"
                  >
                    {t.contribute.wordInLanguage(selectedLanguage?.name)}
                  </Label>
                  <span className="text-xs font-medium text-muted-foreground">
                    {t.contribute.optionalWordBadge}
                  </span>
                </div>
                <p
                  id="contrib-headword-help"
                  className="text-sm text-muted-foreground"
                >
                  {t.contribute.wordOptionalHelper}
                </p>
                <Input
                  ref={headwordRef}
                  id="contrib-headword"
                  aria-describedby="contrib-headword-help"
                  value={headword}
                  onFocus={() => setActiveTarget('headword')}
                  onChange={(e) => setHeadword(e.target.value)}
                  className="font-target min-h-[54px] text-xl"
                  placeholder={t.contribute.wordPlaceholder}
                />
                {duplicateCandidates.length > 0 && (
                  <p className="flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-300">
                    <AlertTriangle
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {t.contribute.duplicateWarning(
                        duplicateCandidates
                          .map((d) => d.entry.headword)
                          .filter((hw): hw is string => Boolean(hw))
                          .join(', '),
                      )}
                    </span>
                  </p>
                )}

                {selectedLanguage && (
                  <SpecialCharBar
                    characters={selectedLanguage.special_chars}
                    onInsert={handleInsertSpecialChar}
                  />
                )}
              </div>

              {/* 3. Ce que ça veut dire en français (obligatoire) */}
              <div className="space-y-2">
                <Label
                  htmlFor="contrib-tr-fr"
                  className="text-base font-semibold text-foreground"
                >
                  {t.contribute.frenchMeaningLabel} *
                </Label>
                <Input
                  id="contrib-tr-fr"
                  required
                  value={translationFr}
                  onChange={(e) => setTranslationFr(e.target.value)}
                  className="min-h-[54px] text-lg"
                  placeholder={t.contribute.frenchMeaningPlaceholder}
                />
              </div>

              {/* Bloc repliable "Ajouter des détails (facultatif)", replié par défaut */}
              <div className="space-y-3 border-t border-border pt-4">
                <button
                  type="button"
                  id="contribute-details-toggle"
                  aria-expanded={showDetails}
                  aria-controls="contribute-details-panel"
                  onClick={() => setShowDetails((prev) => !prev)}
                  className="flex min-h-[48px] w-full items-center justify-between rounded-lg bg-muted/40 px-4 py-3 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted cursor-pointer"
                >
                  <span>{t.contribute.detailsToggle}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                      showDetails ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {showDetails && (
                  <div
                    id="contribute-details-panel"
                    className="space-y-4 rounded-lg bg-muted/25 p-4 sm:p-5"
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="contrib-tr-en">
                          {t.contribute.englishLabel}
                        </Label>
                        <Input
                          id="contrib-tr-en"
                          value={translationEn}
                          onChange={(e) => setTranslationEn(e.target.value)}
                          className="min-h-[46px]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="contrib-pos">
                          {t.contribute.partOfSpeechLabel}
                        </Label>
                        <Input
                          id="contrib-pos"
                          value={partOfSpeech}
                          onChange={(e) => setPartOfSpeech(e.target.value)}
                          className="min-h-[46px]"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="contrib-ipa">
                          {t.contribute.ipaLabel}
                        </Label>
                        <Input
                          ref={ipaRef}
                          id="contrib-ipa"
                          value={ipa}
                          onFocus={() => setActiveTarget('ipa')}
                          onChange={(e) => setIpa(e.target.value)}
                          className="font-target min-h-[46px]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="contrib-tones">
                          {t.contribute.toneNotesLabel}
                        </Label>
                        <Input
                          id="contrib-tones"
                          value={toneNotes}
                          onChange={(e) => setToneNotes(e.target.value)}
                          className="min-h-[46px]"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="contrib-variant">
                        {t.contribute.variantLabel}
                      </Label>
                      <Input
                        id="contrib-variant"
                        value={variant}
                        onChange={(e) => setVariant(e.target.value)}
                        className="min-h-[46px]"
                      />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="contrib-ex-src">
                          {t.contribute.exampleSourceLabel}
                        </Label>
                        <Input
                          ref={exampleRef}
                          id="contrib-ex-src"
                          value={exampleSource}
                          onFocus={() => setActiveTarget('exampleSource')}
                          onChange={(e) => setExampleSource(e.target.value)}
                          className="font-target min-h-[46px]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="contrib-ex-fr">
                          {t.contribute.exampleFrenchLabel}
                        </Label>
                        <Input
                          id="contrib-ex-fr"
                          value={exampleFr}
                          onChange={(e) => setExampleFr(e.target.value)}
                          className="min-h-[46px]"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="contrib-notes">
                        {t.contribute.notesLabel}
                      </Label>
                      <Input
                        id="contrib-notes"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="min-h-[46px]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {errorMsg && (
                <p className="text-sm font-medium text-destructive" role="alert">
                  {errorMsg}
                </p>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={isSubmitting || !userId || globalRole === 'visitor'}
                className="min-h-[54px] w-full sm:w-auto text-base font-semibold"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isSubmitting
                    ? t.contribute.submittingButton
                    : t.contribute.submitButton}
                </span>
              </Button>
            </form>
      )}

          <div className="border-t border-border pt-6 lg:hidden">
            <button
              type="button"
              aria-expanded={showGuide}
              aria-controls="contribute-guide-panel"
              onClick={() => setShowGuide((prev) => !prev)}
              className="flex min-h-[44px] w-full items-center justify-between text-left text-sm font-medium text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <span>{t.contribute.guideTitle}</span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 transition-transform ${
                  showGuide ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {showGuide && (
              <div
                id="contribute-guide-panel"
                className="mt-3 space-y-2.5 text-sm leading-relaxed text-muted-foreground"
              >
                <p>{t.contribute.guideStep1}</p>
                <p>{t.contribute.guideStep2}</p>
                <p>{t.contribute.guideStep3}</p>
                <div className="flex flex-wrap gap-4 pt-2">
                  <Link
                    to="/dis-le"
                    className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {t.nav.sayIt}
                  </Link>
                  <Link
                    to="/dictionnaire"
                    className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {t.contribute.browseDictionary}
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </FormLayout>
    </div>
  );
}
