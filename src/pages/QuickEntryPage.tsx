import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Download,
  Inbox,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import {AudioRecorderPanel} from '@/src/components/AudioRecorderPanel';
import {FormLayout} from '@/src/components/layout';
import {PWAInstallButton} from '@/src/components/PWAInstallButton';
import {
  SpecialCharBar,
  insertCharacterAtCursor,
} from '@/src/components/SpecialCharBar';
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
import {useOutbox} from '@/src/hooks/useOutbox';
import {useStoragePersistence} from '@/src/hooks/useStoragePersistence';
import {getLexiconRepository} from '@/src/lib/lexicon';
import {
  resolveCurrentLanguageId,
  setStoredCurrentLanguageId,
} from '@/src/lib/lexicon/current-language';
import {findDuplicateCandidates} from '@/src/lib/lexicon/duplicates';
import {
  exportEntriesToCSV,
  exportEntriesToJSON,
  triggerFileDownload,
} from '@/src/lib/lexicon/export';
import {isLanguageStaff} from '@/src/lib/lexicon/permissions';
import type {
  AttachAudioInput,
  AudioRecording,
  Category,
  CreateEntryInput,
  Entry,
  EntrySource,
  EntryStatus,
  EntryType,
  Language,
} from '@/src/lib/lexicon/types';
import {normalizeNFC} from '@/src/lib/lexicon/unicode';
import {createEntrySchema} from '@/src/lib/lexicon/validation';
import {
  loadDraft,
  saveDraft,
  type PendingAudioAttachment,
} from '@/src/lib/offline/outbox';

interface SenseDraft {
  part_of_speech: string;
  translation_fr: string;
  translation_en: string;
  example_source: string;
  example_fr: string;
}

interface FormDraft {
  label: string;
  form: string;
}

interface QuickEntryDraft {
  languageId: string;
  categoryId: string;
  entryType: EntryType;
  source: EntrySource;
  targetStatus: EntryStatus;
  headword: string;
  ipa: string;
  toneNotes: string;
  variant: string;
  notes: string;
  recordFirstTranscribeLater: boolean;
  forms: FormDraft[];
  senses: SenseDraft[];
}

type ActiveTargetField =
  | {kind: 'headword'}
  | {kind: 'ipa'}
  | {kind: 'form'; index: number}
  | {kind: 'example'; index: number};

const DRAFT_KEY = 'quick-entry-current-draft';
const LAST_CATEGORY_PREFIX = 'mboalang-last-category-';
const MORE_FIELDS_STORAGE_KEY = 'mboalang-quick-entry-more-fields';

const STATUS_DISPLAY: Record<EntryStatus, string> = {
  validated: 'Validé',
  pending: 'En attente',
  draft: 'Brouillon',
  rejected: 'Rejeté',
};

function createEmptyDraft(
  languageId: string,
  categoryId: string,
): QuickEntryDraft {
  return {
    languageId,
    categoryId,
    entryType: 'word',
    source: 'cahier',
    targetStatus: 'validated',
    headword: '',
    ipa: '',
    toneNotes: '',
    variant: '',
    notes: '',
    recordFirstTranscribeLater: false,
    forms: [],
    senses: [
      {
        part_of_speech: '',
        translation_fr: '',
        translation_en: '',
        example_source: '',
        example_fr: '',
      },
    ],
  };
}

export function QuickEntryPage() {
  const repo = useMemo(() => getLexiconRepository(), []);
  const {roleContext, globalRole, getAccessToken} = useAuth();
  const {status: persistStatus, requestPersistence} = useStoragePersistence();

  const [languages, setLanguages] = useState<Language[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [existingEntries, setExistingEntries] = useState<Entry[]>([]);
  const [draft, setDraft] = useState<QuickEntryDraft>(() =>
    createEmptyDraft('', ''),
  );
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [sessionCount, setSessionCount] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [exportValidatedOnly, setExportValidatedOnly] = useState(true);
  const [pendingAudio, setPendingAudio] =
    useState<PendingAudioAttachment | null>(null);
  const [hasUnconsentedAudioClip, setHasUnconsentedAudioClip] = useState(false);
  const [audioResetToken, setAudioResetToken] = useState(0);
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);
  const [outboxDrawerOpen, setOutboxDrawerOpen] = useState(false);
  const [showMoreFields, setShowMoreFields] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(MORE_FIELDS_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const toggleMoreFields = useCallback(() => {
    setShowMoreFields((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(MORE_FIELDS_STORAGE_KEY, String(next));
        } catch {
          // Ignore storage quota errors
        }
      }
      return next;
    });
  }, []);

  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const detect = () => {
      const coarse =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      const touchPoints =
        typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
      setIsTouchDevice(Boolean(coarse || touchPoints));
    };
    detect();
  }, []);

  const [activeField, setActiveField] = useState<ActiveTargetField>({
    kind: 'headword',
  });
  const headwordRef = useRef<HTMLInputElement | null>(null);
  const frTranslationRef = useRef<HTMLInputElement | null>(null);
  const activeInputRef = useRef<HTMLInputElement | null>(null);
  const outboxTriggerRef = useRef<HTMLButtonElement | null>(null);
  const outboxCloseRef = useRef<HTMLButtonElement | null>(null);

  const submitEntryToRepo = useCallback(
    async (payload: CreateEntryInput): Promise<Entry> => {
      const created = await repo.createEntry(payload);
      setExistingEntries((prev) => [created, ...prev]);
      return created;
    },
    [repo],
  );

  const submitAudioToRepo = useCallback(
    async (input: AttachAudioInput): Promise<AudioRecording> => {
      const token = await getAccessToken();
      return repo.attachAudio({...input, access_token: token});
    },
    [getAccessToken, repo],
  );

  const outbox = useOutbox(submitEntryToRepo, submitAudioToRepo);

  const closeOutboxDrawer = useCallback(() => {
    setOutboxDrawerOpen(false);
    requestAnimationFrame(() => {
      outboxTriggerRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!outboxDrawerOpen) return;
    requestAnimationFrame(() => {
      outboxCloseRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeOutboxDrawer();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [closeOutboxDrawer, outboxDrawerOpen]);

  // Chargement initial des langues et du brouillon IndexedDB
  useEffect(() => {
    let active = true;
    async function init() {
      const langs = (await repo.listLanguages()).filter(
        (l) => l.status === 'active',
      );
      const defaultLangId = resolveCurrentLanguageId(langs);
      const savedDraft = await loadDraft<QuickEntryDraft>(DRAFT_KEY);
      if (!active) return;

      setLanguages(langs);

      const hasInProgressText = Boolean(
        savedDraft &&
          (savedDraft.headword.trim() ||
            savedDraft.recordFirstTranscribeLater ||
            savedDraft.senses.some(
              (s) => s.translation_fr.trim() || s.translation_en.trim(),
            )),
      );
      const effectiveLangId =
        hasInProgressText &&
        savedDraft?.languageId &&
        langs.some((l) => l.id === savedDraft.languageId)
          ? savedDraft.languageId
          : defaultLangId;

      const savedCategory =
        typeof window !== 'undefined' && effectiveLangId
          ? window.localStorage.getItem(LAST_CATEGORY_PREFIX + effectiveLangId) ??
            ''
          : '';

      if (hasInProgressText && savedDraft) {
        setDraft({
          ...savedDraft,
          languageId: effectiveLangId,
          recordFirstTranscribeLater: Boolean(
            savedDraft.recordFirstTranscribeLater,
          ),
        });
      } else {
        setDraft(createEmptyDraft(effectiveLangId, savedCategory));
      }
      setDraftLoaded(true);
    }
    void init();
    return () => {
      active = false;
    };
  }, [repo]);

  // Chargement des catégories et entrées existantes pour la langue choisie
  useEffect(() => {
    if (!draft.languageId) return;
    let active = true;
    async function loadLanguageData() {
      const [cats, entries] = await Promise.all([
        repo.listCategories(draft.languageId),
        repo.searchEntries({
          languageId: draft.languageId,
          includeNonValidated: true,
        }),
      ]);
      if (!active) return;
      setCategories(cats);
      setExistingEntries(entries);
    }
    void loadLanguageData();
    return () => {
      active = false;
    };
  }, [repo, draft.languageId]);

  // Sauvegarde automatique continue du brouillon dans IndexedDB
  useEffect(() => {
    if (!draftLoaded) return;
    void saveDraft(DRAFT_KEY, draft);
  }, [draft, draftLoaded]);

  const selectedLanguage = useMemo(
    () => languages.find((l) => l.id === draft.languageId) ?? languages[0],
    [languages, draft.languageId],
  );

  const canDirectQuickEntry = useMemo(
    () =>
      draft.languageId
        ? isLanguageStaff(roleContext, draft.languageId, [
            'moderator',
            'steward',
          ])
        : globalRole === 'admin' || globalRole === 'moderator',
    [draft.languageId, globalRole, roleContext],
  );

  const duplicates = useMemo(() => {
    if (!draft.headword.trim()) return [];
    return findDuplicateCandidates(
      draft.headword,
      existingEntries,
      selectedLanguage?.search_folding ?? {},
    );
  }, [draft.headword, existingEntries, selectedLanguage]);

  const applyFieldValue = useCallback(
    (field: ActiveTargetField, nextValue: string) => {
      setDraft((prev) => {
        if (field.kind === 'headword') {
          return {...prev, headword: nextValue};
        }
        if (field.kind === 'ipa') {
          return {...prev, ipa: nextValue};
        }
        if (field.kind === 'form') {
          const forms = prev.forms.map((f, idx) =>
            idx === field.index ? {...f, form: nextValue} : f,
          );
          return {...prev, forms};
        }
        const senses = prev.senses.map((s, idx) =>
          idx === field.index ? {...s, example_source: nextValue} : s,
        );
        return {...prev, senses};
      });
    },
    [],
  );

  const handleInsertSpecialChar = useCallback(
    (char: string) => {
      const el = activeInputRef.current ?? headwordRef.current;
      const currentValue =
        activeField.kind === 'headword'
          ? draft.headword
          : activeField.kind === 'ipa'
            ? draft.ipa
            : activeField.kind === 'form'
              ? draft.forms[activeField.index]?.form ?? ''
              : draft.senses[activeField.index]?.example_source ?? '';

      const start = el?.selectionStart ?? currentValue.length;
      const end = el?.selectionEnd ?? currentValue.length;
      const {nextValue, nextCursor} = insertCharacterAtCursor(
        currentValue,
        char,
        start,
        end,
      );
      applyFieldValue(activeField, nextValue);

      requestAnimationFrame(() => {
        if (el) {
          el.focus();
          el.setSelectionRange(nextCursor, nextCursor);
        }
      });
    },
    [activeField, applyFieldValue, draft],
  );

  const handleCategoryChange = (categoryId: string) => {
    setDraft((prev) => ({...prev, categoryId}));
    if (draft.languageId && typeof window !== 'undefined') {
      window.localStorage.setItem(
        LAST_CATEGORY_PREFIX + draft.languageId,
        categoryId,
      );
    }
  };

  const handleSaveAndNext = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      setFormError(null);
      setStatusMessage(null);

      const sensesPayload = draft.senses.map((sense, idx) => {
        const translations: Array<{
          lang_code: 'fr' | 'en';
          text: string;
          is_primary: boolean;
        }> = [];
        if (sense.translation_fr.trim()) {
          translations.push({
            lang_code: 'fr',
            text: normalizeNFC(sense.translation_fr),
            is_primary: true,
          });
        }
        if (sense.translation_en.trim()) {
          translations.push({
            lang_code: 'en',
            text: normalizeNFC(sense.translation_en),
            is_primary: translations.length === 0,
          });
        }

        const examples =
          sense.example_source.trim() && sense.example_fr.trim()
            ? [
                {
                  text_source: normalizeNFC(sense.example_source),
                  text_fr: normalizeNFC(sense.example_fr),
                  text_en: null,
                },
              ]
            : [];

        return {
          position: idx + 1,
          part_of_speech: sense.part_of_speech.trim()
            ? normalizeNFC(sense.part_of_speech)
            : null,
          usage_notes: null,
          translations,
          examples,
        };
      });

      if (draft.recordFirstTranscribeLater) {
        if (hasUnconsentedAudioClip) {
          setFormError(
            'Cochez le consentement du locuteur pour joindre votre enregistrement audio.',
          );
          return;
        }
        if (!pendingAudio) {
          setFormError(
            'Enregistrez ou importez une voix pour pouvoir transcrire ce mot plus tard.',
          );
          return;
        }
        if (!draft.senses[0]?.translation_fr.trim()) {
          setFormError('Indiquez le sens en français avant d’enregistrer.');
          return;
        }
      } else if (hasUnconsentedAudioClip) {
        setFormError(
          'Cochez le consentement du locuteur pour joindre votre enregistrement audio.',
        );
        return;
      }

      const candidate: CreateEntryInput = {
        language_id: draft.languageId,
        headword: draft.recordFirstTranscribeLater
          ? null
          : normalizeNFC(draft.headword),
        needsTranscription: draft.recordFirstTranscribeLater,
        ipa: draft.ipa.trim() ? normalizeNFC(draft.ipa) : null,
        tone_notes: draft.toneNotes.trim()
          ? normalizeNFC(draft.toneNotes)
          : null,
        entry_type: draft.entryType,
        category_id: draft.categoryId || null,
        variant: draft.variant.trim() ? normalizeNFC(draft.variant) : null,
        forms: draft.forms
          .filter((f) => f.label.trim() && f.form.trim())
          .map((f) => ({
            label: normalizeNFC(f.label),
            form: normalizeNFC(f.form),
          })),
        notes: draft.notes.trim() ? normalizeNFC(draft.notes) : null,
        source: draft.source,
        status: draft.recordFirstTranscribeLater
          ? 'pending'
          : canDirectQuickEntry
            ? draft.targetStatus
            : 'pending',
        senses: sensesPayload,
      };

      const check = createEntrySchema.safeParse(candidate);
      if (!check.success) {
        const firstIssue = check.error.issues[0];
        setFormError(firstIssue?.message ?? 'Vérifiez les champs requis.');
        return;
      }

      const audioToQueue: PendingAudioAttachment | null = pendingAudio
        ? {
            ...pendingAudio,
            publish_directly: draft.recordFirstTranscribeLater
              ? false
              : pendingAudio.publish_directly,
          }
        : null;

      const outboxItem = await outbox.enqueueAndTrySync(
        check.data,
        audioToQueue,
      );
      setSessionCount((prev) => prev + 1);

      const entryLabel =
        check.data.headword ??
        (check.data.senses[0]?.translations[0]?.text
          ? `${check.data.senses[0].translations[0].text} (à transcrire)`
          : 'Mot vocal à transcrire');

      if (outboxItem.status === 'synced') {
        setStatusMessage(
          check.data.needsTranscription
            ? `« ${entryLabel} » + audio enregistré et envoyé dans « À transcrire ».`
            : `« ${entryLabel} »${audioToQueue ? ' + audio' : ''} enregistré et confirmé par le serveur.`,
        );
      } else if (outboxItem.status === 'error') {
        setStatusMessage(
          `« ${entryLabel} » conservé dans la file d’envoi (erreur de synchronisation : ${outboxItem.errorMessage ?? 'inconnue'}).`,
        );
      } else {
        setStatusMessage(
          check.data.needsTranscription
            ? `« ${entryLabel} » + audio mis en file hors-ligne (envoi automatique vers « À transcrire » au retour du réseau).`
            : `« ${entryLabel} »${audioToQueue ? ' + audio' : ''} mis en file hors-ligne (envoi automatique au retour du réseau).`,
        );
      }

      // Conserve la langue, la dernière catégorie, le statut cible et le mode vocal, remet à zéro pour le mot suivant
      const keepVoiceFirst = draft.recordFirstTranscribeLater;
      setDraft((prev) => ({
        ...createEmptyDraft(prev.languageId, prev.categoryId),
        entryType: prev.entryType,
        source: prev.source,
        targetStatus: prev.targetStatus,
        recordFirstTranscribeLater: prev.recordFirstTranscribeLater,
      }));
      setPendingAudio(null);
      setHasUnconsentedAudioClip(false);
      setAudioResetToken((n) => n + 1);
      requestAnimationFrame(() => {
        if (keepVoiceFirst) {
          frTranslationRef.current?.focus();
        } else {
          headwordRef.current?.focus();
        }
      });
    },
    [
      canDirectQuickEntry,
      draft,
      hasUnconsentedAudioClip,
      outbox,
      pendingAudio,
    ],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSaveAndNext();
    }
  };

  const handleExport = (format: 'csv' | 'json') => {
    const listToExport = exportValidatedOnly
      ? existingEntries.filter((e) => e.status === 'validated')
      : existingEntries;
    const code = selectedLanguage?.code ?? 'lexicon';
    const stamp = new Date().toISOString().slice(0, 10);

    if (format === 'json') {
      const json = exportEntriesToJSON(listToExport, selectedLanguage);
      triggerFileDownload(
        json,
        `mboalang-${code}-${stamp}.json`,
        'application/json;charset=utf-8',
      );
      return;
    }

    const csv = exportEntriesToCSV(listToExport, categories);
    triggerFileDownload(
      csv,
      `mboalang-${code}-${stamp}.csv`,
      'text/csv;charset=utf-8',
    );
  };

  if (!canDirectQuickEntry) {
    return (
      <div className="w-full space-y-8">
        <section className="border-b border-border pb-5">
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Saisie rapide du cahier
          </h1>
        </section>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-2xl">
              Accès réservé à la saisie rapide
            </CardTitle>
            <CardDescription>
              La numérisation directe du cahier est réservée aux administrateurs,
              responsables ou modérateurs de langue. Les contributeurs peuvent
              soumettre des mots via le formulaire communautaire.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Link to="/connexion">
              <Button>Changer de compte ou de rôle</Button>
            </Link>
            <Link to="/contribuer">
              <Button variant="outline">Proposer en file modérée</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const outboxWaitingCount = outbox.pendingCount + outbox.errorCount;

  return (
    <div className="w-full space-y-8">
      {/* En-tête compact + compteur 1 ligne + tiroir Outbox/Export */}
      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Saisie rapide du cahier
          </h1>
          {!isTouchDevice && (
            <p className="mt-1 text-xs text-muted-foreground">
              Ctrl+Entrée pour enregistrer et passer au suivant
            </p>
          )}
          <p
            data-testid="qe-session-counters"
            className="mt-2 text-xs text-muted-foreground tabular-nums"
          >
            Session :{' '}
            <strong className="font-semibold text-foreground">
              {sessionCount}
            </strong>{' '}
            · Corpus :{' '}
            <strong className="font-semibold text-foreground">
              {existingEntries.length}
            </strong>
          </p>
        </div>

        <Button
          ref={outboxTriggerRef}
          type="button"
          variant="outline"
          size="sm"
          data-testid="qe-outbox-drawer-trigger"
          aria-expanded={outboxDrawerOpen}
          aria-controls="qe-outbox-drawer"
          onClick={() => setOutboxDrawerOpen(true)}
          className="min-h-[44px]"
        >
          <Inbox className="h-4 w-4" aria-hidden="true" />
          <span>
            {outboxWaitingCount > 0
              ? `${outboxWaitingCount} en attente`
              : `File d’envoi (${outbox.syncedCount})`}
          </span>
        </Button>
      </section>

      <FormLayout
        mainMaxWidth="2xl"
        aside={
          <div className="space-y-4">
            <Card className="bg-muted/25">
              <CardHeader className="pb-3">
                <CardTitle className="font-display text-lg">
                  Repères de session
                </CardTitle>
                <CardDescription>
                  {selectedLanguage
                    ? `${selectedLanguage.name} (${selectedLanguage.native_name})`
                    : 'Sélectionnez une langue'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-border bg-card p-3">
                    <p className="text-muted-foreground">Mots saisis</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                      {sessionCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-card p-3">
                    <p className="text-muted-foreground">Corpus actif</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                      {existingEntries.length}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 border-t border-border pt-3 text-xs">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>Confirmés serveur</span>
                    <span className="font-semibold tabular-nums text-primary">
                      {outbox.syncedCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>En attente d’envoi</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {outboxWaitingCount}
                    </span>
                  </div>
                </div>

                {outbox.items.length > 0 && (
                  <div className="space-y-2 border-t border-border pt-3">
                    <p className="text-xs font-medium text-muted-foreground">
                      Derniers mots saisis
                    </p>
                    <ul className="divide-y divide-border text-xs">
                      {outbox.items.slice(0, 5).map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2 py-1.5"
                        >
                          <span className="font-target truncate font-semibold text-foreground">
                            {item.payload.headword ??
                              (item.payload.senses[0]?.translations[0]?.text ||
                                'Mot vocal à transcrire')}
                          </span>
                          <span className="shrink-0 text-muted-foreground">
                            {item.status === 'synced'
                              ? 'envoyé'
                              : item.status === 'error'
                                ? 'erreur'
                                : 'en attente'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full min-h-[40px]"
                  onClick={() => setOutboxDrawerOpen(true)}
                >
                  <Inbox className="h-4 w-4" aria-hidden="true" />
                  <span>Gérer la file et exporter</span>
                </Button>
              </CardContent>
            </Card>
          </div>
        }
      >
        <div className="space-y-6">
          {/* Barre de caractères spéciaux pilotée par la langue */}
          {(!draft.recordFirstTranscribeLater || showMoreFields) && (
            <SpecialCharBar
              characters={selectedLanguage?.special_chars ?? []}
              onInsert={handleInsertSpecialChar}
            />
          )}

          {/* Formulaire unique */}
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
          <form
        onKeyDown={handleKeyDown}
        onSubmit={(e) => void handleSaveAndNext(e)}
        className="space-y-6"
      >
        <Card>
          <CardContent className="space-y-5 pt-6">
            {/* Barre langue courante si > 1 langue active (sans bordure imbriquée) */}
            {languages.length > 1 && selectedLanguage && (
              <div className="space-y-2 rounded-lg bg-muted/40 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-foreground">
                    <span className="text-muted-foreground">Langue : </span>
                    <span>{selectedLanguage.name}</span>
                  </p>
                  <button
                    type="button"
                    id="qe-lang-toggle"
                    aria-expanded={showLanguagePicker}
                    onClick={() => setShowLanguagePicker((prev) => !prev)}
                    className="min-h-[44px] rounded-lg px-3 text-sm font-medium text-primary transition-colors hover:bg-muted cursor-pointer"
                  >
                    Changer
                  </button>
                </div>
                {showLanguagePicker && (
                  <div>
                    <Label htmlFor="qe-language" className="sr-only">
                      Langue
                    </Label>
                    <select
                      id="qe-language"
                      value={draft.languageId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setStoredCurrentLanguageId(nextId);
                        setDraft((prev) => ({
                          ...prev,
                          languageId: nextId,
                          categoryId: '',
                        }));
                        setShowLanguagePicker(false);
                      }}
                      className="flex min-h-[48px] w-full rounded-[14px] border-[1.5px] border-input bg-card px-3 text-sm text-foreground"
                    >
                      {languages.map((lang) => (
                        <option key={lang.id} value={lang.id}>
                          {lang.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* Ligne contexte compacte : Catégorie mémorisée + pastille de statut */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="qe-category">Catégorie (mémorisée)</Label>
                <select
                  id="qe-category"
                  value={draft.categoryId}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="flex min-h-[44px] w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="">Aucune catégorie</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name_fr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center sm:pb-1">
                <span
                  data-testid="qe-status-pill"
                  className="inline-flex min-h-[36px] items-center rounded-md bg-muted px-3 text-xs font-medium text-foreground"
                >
                  Statut :{' '}
                  {draft.recordFirstTranscribeLater
                    ? 'À transcrire (en attente)'
                    : (STATUS_DISPLAY[draft.targetStatus] ??
                      draft.targetStatus)}
                </span>
              </div>
            </div>

            {/* Option VO3 : Enregistrer d'abord, transcrire plus tard */}
            <label
              htmlFor="qe-voice-first"
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-sm transition-colors cursor-pointer ${
                draft.recordFirstTranscribeLater
                  ? 'border-primary bg-primary/5'
                  : 'border-border bg-muted/20 hover:bg-muted/35'
              }`}
            >
              <input
                id="qe-voice-first"
                data-testid="qe-voice-first-toggle"
                type="checkbox"
                checked={draft.recordFirstTranscribeLater}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setFormError(null);
                  setDraft((prev) => ({
                    ...prev,
                    recordFirstTranscribeLater: checked,
                  }));
                }}
                className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
              />
              <span className="space-y-0.5">
                <span className="block font-semibold text-foreground">
                  Enregistrer d’abord, transcrire plus tard
                </span>
                <span className="block text-xs leading-relaxed text-muted-foreground">
                  Enregistrez la voix et le sens en français sans écrire le mot :
                  il ira dans l’onglet « À transcrire » de la langue (même hors
                  ligne).
                </span>
              </span>
            </label>

            {draft.recordFirstTranscribeLater ? (
              <>
                {/* 1. Voix d'abord (obligatoire) */}
                <AudioRecorderPanel
                  value={pendingAudio}
                  onChange={setPendingAudio}
                  onHasUnconsentedClipChange={setHasUnconsentedAudioClip}
                  resetToken={audioResetToken}
                  allowDirectPublish={false}
                  mode="simple"
                  hintText="Enregistrement vocal requis pour transcrire plus tard"
                />

                {/* 2. Traduction française essentielle */}
                <div className="space-y-1.5">
                  <Label htmlFor="tr-fr-0">Traduction française *</Label>
                  <Input
                    id="tr-fr-0"
                    ref={frTranslationRef}
                    value={draft.senses[0]?.translation_fr ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        senses: prev.senses.map((s, i) =>
                          i === 0 ? {...s, translation_fr: e.target.value} : s,
                        ),
                      }))
                    }
                    placeholder="Sens en français"
                    className="min-h-[48px] text-base"
                  />
                </div>
              </>
            ) : (
              <>
                {/* 1. Mot dans la langue cible */}
                <div className="space-y-1.5">
                  <Label htmlFor="qe-headword">
                    Mot dans la langue cible *
                  </Label>
                  <Input
                    id="qe-headword"
                    ref={(el) => {
                      headwordRef.current = el;
                      if (activeField.kind === 'headword' && el) {
                        activeInputRef.current = el;
                      }
                    }}
                    value={draft.headword}
                    onFocus={(e) => {
                      activeInputRef.current = e.currentTarget;
                      setActiveField({kind: 'headword'});
                    }}
                    onChange={(e) =>
                      setDraft((prev) => ({...prev, headword: e.target.value}))
                    }
                    placeholder="Saisissez le mot ou utilisez la barre ci-dessus..."
                    className="font-target min-h-[48px] text-xl font-bold"
                  />

                  {/* Avertissement non bloquant en cas de doublon */}
                  {duplicates.length > 0 && (
                    <div
                      role="status"
                      className="mt-2 rounded-lg bg-amber-500/10 p-3 text-xs"
                    >
                      <p className="font-medium text-foreground">
                        Doublon potentiel détecté ({duplicates.length}) — vous
                        pouvez tout de même enregistrer :
                      </p>
                      <ul className="mt-1 space-y-0.5 text-muted-foreground">
                        {duplicates.slice(0, 3).map((d) => (
                          <li key={d.entry.id}>
                            <span className="font-target font-bold text-foreground">
                              {d.entry.headword ?? '—'}
                            </span>{' '}
                            ·{' '}
                            {d.matchType === 'exact'
                              ? 'correspondance exacte'
                              : 'forme proche'}
                            {d.entry.senses[0]?.translations[0]?.text
                              ? ` · ${d.entry.senses[0].translations[0].text}`
                              : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* 2. Traduction française essentielle */}
                <div className="space-y-1.5">
                  <Label htmlFor="tr-fr-0">Traduction française *</Label>
                  <Input
                    id="tr-fr-0"
                    ref={frTranslationRef}
                    value={draft.senses[0]?.translation_fr ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        senses: prev.senses.map((s, i) =>
                          i === 0 ? {...s, translation_fr: e.target.value} : s,
                        ),
                      }))
                    }
                    placeholder="Sens en français"
                    className="min-h-[48px] text-base"
                  />
                </div>

                {/* 3. Audio */}
                <AudioRecorderPanel
                  value={pendingAudio}
                  onChange={setPendingAudio}
                  onHasUnconsentedClipChange={setHasUnconsentedAudioClip}
                  resetToken={audioResetToken}
                  allowDirectPublish={canDirectQuickEntry}
                />
              </>
            )}

            {/* Bouton "Plus de champs" mémorisé en local (inclut Type et Statut) */}
            <div className="space-y-4 border-t border-border pt-4">
              <button
                type="button"
                id="qe-more-fields-toggle"
                aria-expanded={showMoreFields}
                aria-controls="qe-more-fields-panel"
                onClick={toggleMoreFields}
                className="flex min-h-[44px] w-full items-center justify-between rounded-lg bg-muted/40 px-4 py-2.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted cursor-pointer"
              >
                <span>Plus de champs</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                    showMoreFields ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {showMoreFields && (
                <div
                  id="qe-more-fields-panel"
                  className="space-y-5 rounded-lg bg-muted/25 p-4"
                >
                  {/* Type et Statut déplacés dans Plus de champs */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="min-w-0 space-y-1.5">
                      <Label htmlFor="qe-type">Type</Label>
                      <select
                        id="qe-type"
                        value={draft.entryType}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            entryType: e.target.value as EntryType,
                          }))
                        }
                        className="flex min-h-[44px] w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                      >
                        <option value="word">Mot</option>
                        <option value="phrase">Expression courte</option>
                        <option value="expression">Expression</option>
                        <option value="proverb">Proverbe</option>
                      </select>
                    </div>

                    <div className="min-w-0 space-y-1.5">
                      <Label htmlFor="qe-status">Statut</Label>
                      <select
                        id="qe-status"
                        disabled={draft.recordFirstTranscribeLater}
                        value={
                          draft.recordFirstTranscribeLater
                            ? 'pending'
                            : draft.targetStatus
                        }
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            targetStatus: e.target.value as EntryStatus,
                          }))
                        }
                        className="flex min-h-[44px] w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm text-foreground disabled:opacity-60"
                      >
                        {!draft.recordFirstTranscribeLater && (
                          <option value="validated">Validé (publié)</option>
                        )}
                        <option value="pending">
                          {draft.recordFirstTranscribeLater
                            ? 'À transcrire (en attente)'
                            : 'En attente'}
                        </option>
                        {!draft.recordFirstTranscribeLater && (
                          <option value="draft">Brouillon</option>
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Prononciation, Notes tonales, Variante */}
                  <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-3">
                    <div className="min-w-0 space-y-1.5">
                      <Label htmlFor="qe-ipa">
                        Prononciation (alphabet phonétique)
                      </Label>
                      <Input
                        id="qe-ipa"
                        value={draft.ipa}
                        onFocus={(e) => {
                          activeInputRef.current = e.currentTarget;
                          setActiveField({kind: 'ipa'});
                        }}
                        onChange={(e) =>
                          setDraft((prev) => ({...prev, ipa: e.target.value}))
                        }
                        className="font-target"
                        placeholder="[...]"
                      />
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <Label htmlFor="qe-tones">Notes tonales</Label>
                      <Input
                        id="qe-tones"
                        value={draft.toneNotes}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            toneNotes: e.target.value,
                          }))
                        }
                        placeholder="Ex. ton haut-bas"
                      />
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <Label htmlFor="qe-variant">Variante ou village</Label>
                      <Input
                        id="qe-variant"
                        value={draft.variant}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            variant: e.target.value,
                          }))
                        }
                        placeholder="Optionnel"
                      />
                    </div>
                  </div>

                  {/* Détails du sens principal */}
                  <div className="space-y-3 border-t border-border pt-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="min-w-0 space-y-1">
                        <Label htmlFor="pos-0">Catégorie grammaticale</Label>
                        <Input
                          id="pos-0"
                          value={draft.senses[0]?.part_of_speech ?? ''}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              senses: prev.senses.map((s, i) =>
                                i === 0
                                  ? {...s, part_of_speech: e.target.value}
                                  : s,
                              ),
                            }))
                          }
                          placeholder="nom, verbe..."
                        />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <Label htmlFor="tr-en-0">
                          Traduction anglaise (optionnel)
                        </Label>
                        <Input
                          id="tr-en-0"
                          value={draft.senses[0]?.translation_en ?? ''}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              senses: prev.senses.map((s, i) =>
                                i === 0
                                  ? {...s, translation_en: e.target.value}
                                  : s,
                              ),
                            }))
                          }
                          placeholder="English gloss"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="min-w-0 space-y-1">
                        <Label htmlFor="ex-src-0">
                          Exemple en langue cible
                        </Label>
                        <Input
                          id="ex-src-0"
                          value={draft.senses[0]?.example_source ?? ''}
                          onFocus={(e) => {
                            activeInputRef.current = e.currentTarget;
                            setActiveField({kind: 'example', index: 0});
                          }}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              senses: prev.senses.map((s, i) =>
                                i === 0
                                  ? {...s, example_source: e.target.value}
                                  : s,
                              ),
                            }))
                          }
                          className="font-target"
                          placeholder="Phrase d’exemple..."
                        />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <Label htmlFor="ex-fr-0">
                          Traduction de l’exemple (FR)
                        </Label>
                        <Input
                          id="ex-fr-0"
                          value={draft.senses[0]?.example_fr ?? ''}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              senses: prev.senses.map((s, i) =>
                                i === 0 ? {...s, example_fr: e.target.value} : s,
                              ),
                            }))
                          }
                          placeholder="Traduction française..."
                        />
                      </div>
                    </div>
                  </div>

                  {/* Formes liées */}
                  <div className="space-y-2 border-t border-border pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium leading-none text-foreground">
                        Formes liées (pluriel, conjugaison...)
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            forms: [...prev.forms, {label: '', form: ''}],
                          }))
                        }
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Ajouter une forme</span>
                      </Button>
                    </div>

                    {draft.forms.map((f, idx) => (
                      <div key={idx} className="grid gap-2 sm:grid-cols-5">
                        <Input
                          className="sm:col-span-2"
                          placeholder="Étiquette (ex. pluriel)"
                          value={f.label}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              forms: prev.forms.map((item, i) =>
                                i === idx ? {...item, label: e.target.value} : item,
                              ),
                            }))
                          }
                        />
                        <Input
                          className="font-target sm:col-span-2"
                          placeholder="Forme en langue cible"
                          value={f.form}
                          onFocus={(e) => {
                            activeInputRef.current = e.currentTarget;
                            setActiveField({kind: 'form', index: idx});
                          }}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              forms: prev.forms.map((item, i) =>
                                i === idx ? {...item, form: e.target.value} : item,
                              ),
                            }))
                          }
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label="Supprimer cette forme"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              forms: prev.forms.filter((_, i) => i !== idx),
                            }))
                          }
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    ))}
                  </div>

                  {/* Sens supplémentaires */}
                  <div className="space-y-4 border-t border-border pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium leading-none text-foreground">
                        Sens supplémentaires
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            senses: [
                              ...prev.senses,
                              {
                                part_of_speech: '',
                                translation_fr: '',
                                translation_en: '',
                                example_source: '',
                                example_fr: '',
                              },
                            ],
                          }))
                        }
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Ajouter un sens</span>
                      </Button>
                    </div>

                    {draft.senses.slice(1).map((sense, sliceIdx) => {
                      const idx = sliceIdx + 1;
                      return (
                        <div
                          key={idx}
                          className="space-y-3 border-t border-border pt-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-medium text-muted-foreground tabular-nums">
                              Sens {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((prev) => ({
                                  ...prev,
                                  senses: prev.senses.filter((_, i) => i !== idx),
                                }))
                              }
                              className="text-xs text-destructive hover:underline cursor-pointer"
                            >
                              Retirer ce sens
                            </button>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-3">
                            <div className="min-w-0 space-y-1">
                              <Label htmlFor={`pos-${idx}`}>
                                Catégorie grammaticale
                              </Label>
                              <Input
                                id={`pos-${idx}`}
                                value={sense.part_of_speech}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    senses: prev.senses.map((s, i) =>
                                      i === idx
                                        ? {
                                            ...s,
                                            part_of_speech: e.target.value,
                                          }
                                        : s,
                                    ),
                                  }))
                                }
                                placeholder="nom, verbe..."
                              />
                            </div>

                            <div className="min-w-0 space-y-1">
                              <Label htmlFor={`tr-fr-${idx}`}>
                                Traduction française *
                              </Label>
                              <Input
                                id={`tr-fr-${idx}`}
                                value={sense.translation_fr}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    senses: prev.senses.map((s, i) =>
                                      i === idx
                                        ? {
                                            ...s,
                                            translation_fr: e.target.value,
                                          }
                                        : s,
                                    ),
                                  }))
                                }
                                placeholder="Sens en français"
                              />
                            </div>

                            <div className="min-w-0 space-y-1">
                              <Label htmlFor={`tr-en-${idx}`}>
                                Traduction anglaise
                              </Label>
                              <Input
                                id={`tr-en-${idx}`}
                                value={sense.translation_en}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    senses: prev.senses.map((s, i) =>
                                      i === idx
                                        ? {
                                            ...s,
                                            translation_en: e.target.value,
                                          }
                                        : s,
                                    ),
                                  }))
                                }
                                placeholder="English gloss"
                              />
                            </div>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="min-w-0 space-y-1">
                              <Label htmlFor={`ex-src-${idx}`}>
                                Exemple en langue cible
                              </Label>
                              <Input
                                id={`ex-src-${idx}`}
                                value={sense.example_source}
                                onFocus={(e) => {
                                  activeInputRef.current = e.currentTarget;
                                  setActiveField({
                                    kind: 'example',
                                    index: idx,
                                  });
                                }}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    senses: prev.senses.map((s, i) =>
                                      i === idx
                                        ? {
                                            ...s,
                                            example_source: e.target.value,
                                          }
                                        : s,
                                    ),
                                  }))
                                }
                                className="font-target"
                                placeholder="Phrase d’exemple..."
                              />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <Label htmlFor={`ex-fr-${idx}`}>
                                Traduction de l’exemple (FR)
                              </Label>
                              <Input
                                id={`ex-fr-${idx}`}
                                value={sense.example_fr}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    senses: prev.senses.map((s, i) =>
                                      i === idx
                                        ? {...s, example_fr: e.target.value}
                                        : s,
                                    ),
                                  }))
                                }
                                placeholder="Traduction française..."
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Notes du cahier */}
                  <div className="space-y-1.5 border-t border-border pt-4">
                    <Label htmlFor="qe-notes">Notes du cahier</Label>
                    <Input
                      id="qe-notes"
                      value={draft.notes}
                      onChange={(e) =>
                        setDraft((prev) => ({...prev, notes: e.target.value}))
                      }
                      placeholder="Page du cahier, contexte de collecte..."
                    />
                  </div>
                </div>
              )}
            </div>

            {formError && (
              <p className="text-sm text-destructive" role="alert">
                {formError}
              </p>
            )}
            {statusMessage && (
              <p className="text-sm text-primary" role="status">
                {statusMessage}
              </p>
            )}

            <div className="pt-2">
              <Button
                type="submit"
                size="lg"
                className="w-full min-w-0 whitespace-normal sm:w-auto"
              >
                <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {isTouchDevice
                    ? 'Enregistrer et suivant'
                    : 'Enregistrer et suivant (Ctrl+Entrée)'}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
        </div>
      </FormLayout>

      {/* Tiroir File d’envoi & Export CSV/JSON */}
      {outboxDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-black/50"
            onClick={closeOutboxDrawer}
          />
          <aside
            id="qe-outbox-drawer"
            data-testid="qe-outbox-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="File d’envoi et export"
            className="relative z-10 flex h-full w-full max-w-md flex-col justify-between overflow-y-auto bg-background p-5 shadow-xl"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h2 className="font-display text-xl font-semibold text-foreground">
                  File d’envoi
                </h2>
                <button
                  ref={outboxCloseRef}
                  type="button"
                  onClick={closeOutboxDrawer}
                  aria-label="Fermer la file d’envoi"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-4">
                <p className="text-xs text-muted-foreground">
                  Aucun élément n’est supprimé avant confirmation du serveur.
                </p>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="min-w-0 rounded-lg bg-muted/40 p-2.5">
                    <p className="text-muted-foreground">En attente</p>
                    <p className="mt-0.5 text-base font-semibold tabular-nums">
                      {outbox.pendingCount}
                    </p>
                  </div>
                  <div className="min-w-0 rounded-lg bg-muted/40 p-2.5">
                    <p className="text-muted-foreground">Envoyés</p>
                    <p className="mt-0.5 text-base font-semibold text-primary tabular-nums">
                      {outbox.syncedCount}
                    </p>
                  </div>
                  <div className="min-w-0 rounded-lg bg-muted/40 p-2.5">
                    <p className="text-muted-foreground">Erreurs</p>
                    <p className="mt-0.5 text-base font-semibold text-destructive tabular-nums">
                      {outbox.errorCount}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                      outbox.syncing ||
                      !outbox.isOnline ||
                      (outbox.pendingCount === 0 && outbox.errorCount === 0)
                    }
                    onClick={() => void outbox.syncAll()}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Synchroniser</span>
                  </Button>
                  {outbox.syncedCount > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => void outbox.clearSynced()}
                    >
                      Effacer confirmés
                    </Button>
                  )}
                </div>

                {outbox.items.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    La file d’envoi est vide.
                  </p>
                ) : (
                  <ul className="max-h-60 divide-y divide-border overflow-y-auto text-xs">
                    {outbox.items.slice(0, 12).map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start justify-between gap-2 py-2"
                      >
                        <div className="min-w-0">
                          <p className="font-target truncate font-bold text-foreground">
                            {item.payload.headword ??
                              (item.payload.senses[0]?.translations[0]?.text ||
                                'Mot vocal à transcrire')}
                            {item.payload.needsTranscription
                              ? ' · à transcrire'
                              : ''}
                            {item.pendingAudio ? ' · audio' : ''}
                          </p>
                          {item.errorMessage && (
                            <p className="text-destructive">
                              {item.errorMessage}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-muted-foreground">
                          {item.status === 'synced' ? (
                            <span className="inline-flex items-center gap-1 text-primary">
                              <CheckCircle2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              envoyé
                            </span>
                          ) : item.status === 'error' ? (
                            <span className="text-destructive">erreur</span>
                          ) : (
                            <span>en attente</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-3 border-t border-border pt-5">
                <h3 className="font-display text-lg font-semibold text-foreground">
                  Exporter mes données
                </h3>
                <p className="text-xs text-muted-foreground">
                  Récupérez vos mots en fichier tableur ou JSON à tout moment.
                </p>
                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exportValidatedOnly}
                    onChange={(e) => setExportValidatedOnly(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span>Exporter uniquement les entrées validées</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleExport('csv')}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>CSV</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleExport('json')}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>JSON</span>
                  </Button>
                </div>
              </div>

              {persistStatus !== 'persisted' && (
                <div
                  role="alert"
                  className="space-y-3 border-t border-border pt-5 text-xs"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300"
                      aria-hidden="true"
                    />
                    <p className="text-foreground">
                      Stockage local non garanti persistant : installez la PWA
                      ou activez la persistance pour protéger la file d’envoi.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {persistStatus === 'not-persisted' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void requestPersistence()}
                      >
                        Activer la persistance
                      </Button>
                    )}
                    <PWAInstallButton />
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
