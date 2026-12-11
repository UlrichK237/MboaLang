import {AlertTriangle, CheckCircle2, Send} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import {AudioRecorderPanel} from '@/src/components/AudioRecorderPanel';
import {
  insertCharacterAtCursor,
  SpecialCharBar,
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
import {useI18n} from '@/src/i18n';
import {getLexiconRepository, isSupabaseConfigured} from '@/src/lib/lexicon';
import {findDuplicateCandidates} from '@/src/lib/lexicon/duplicates';
import type {
  AttachAudioInput,
  AudioRecording,
  Category,
  CreateEntryInput,
  Entry,
  EntryType,
  Language,
} from '@/src/lib/lexicon/types';
import {normalizeNFC} from '@/src/lib/lexicon/unicode';
import {createEntrySchema} from '@/src/lib/lexicon/validation';
import type {PendingAudioAttachment} from '@/src/lib/offline/outbox';

export function ContributePage() {
  const {locale} = useI18n();
  const isFr = locale === 'fr';
  const {userId, globalRole, getAccessToken} = useAuth();
  const repo = useMemo(() => getLexiconRepository(), []);
  const supabaseReady = isSupabaseConfigured();

  const [languages, setLanguages] = useState<Language[]>([]);
  const [languageId, setLanguageId] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [existingEntries, setExistingEntries] = useState<Entry[]>([]);

  const [entryType, setEntryType] = useState<EntryType>('word');
  const [categoryId, setCategoryId] = useState('');
  const [headword, setHeadword] = useState('');
  const [ipa, setIpa] = useState('');
  const [toneNotes, setToneNotes] = useState('');
  const [variant, setVariant] = useState('');
  const [partOfSpeech, setPartOfSpeech] = useState('');
  const [translationFr, setTranslationFr] = useState('');
  const [translationEn, setTranslationEn] = useState('');
  const [exampleSource, setExampleSource] = useState('');
  const [exampleFr, setExampleFr] = useState('');
  const [notes, setNotes] = useState('');

  const [pendingAudio, setPendingAudio] =
    useState<PendingAudioAttachment | null>(null);
  const [audioResetToken, setAudioResetToken] = useState(0);

  const [activeTarget, setActiveTarget] = useState<
    'headword' | 'ipa' | 'exampleSource'
  >('headword');
  const headwordRef = useRef<HTMLInputElement | null>(null);
  const ipaRef = useRef<HTMLInputElement | null>(null);
  const exampleRef = useRef<HTMLInputElement | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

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

  const {enqueueAndTrySync} = useOutbox(submitEntry, submitAudio);

  useEffect(() => {
    let active = true;
    repo.listLanguages().then((langs) => {
      if (!active) return;
      setLanguages(langs);
      if (langs[0]) setLanguageId(langs[0].id);
    });
    return () => {
      active = false;
    };
  }, [repo]);

  useEffect(() => {
    if (!languageId) return;
    let active = true;
    Promise.all([
      repo.listCategories(languageId),
      repo.searchEntries({languageId, includeNonValidated: true}),
    ]).then(([cats, entries]) => {
      if (!active) return;
      setCategories(cats);
      setExistingEntries(entries);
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
      findDuplicateCandidates(
        headword,
        existingEntries,
        selectedLanguage?.search_folding ?? {},
      ),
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!userId || globalRole === 'visitor') {
      setErrorMsg(
        isFr
          ? 'Veuillez vous connecter pour soumettre une contribution.'
          : 'Please sign in to submit a contribution.',
      );
      return;
    }

    const translations: CreateEntryInput['senses'][number]['translations'] = [];
    if (translationFr.trim()) {
      translations.push({
        lang_code: 'fr',
        text: normalizeNFC(translationFr),
        is_primary: true,
      });
    }
    if (translationEn.trim()) {
      translations.push({
        lang_code: 'en',
        text: normalizeNFC(translationEn),
        is_primary: !translationFr.trim(),
      });
    }

    if ((exampleSource.trim() && !exampleFr.trim()) || (!exampleSource.trim() && exampleFr.trim())) {
      setErrorMsg(
        isFr
          ? 'Pour ajouter un exemple, renseignez à la fois la phrase en langue cible et sa traduction française.'
          : 'Please provide both target-language example text and its French translation.',
      );
      return;
    }

    const rawPayload: CreateEntryInput = {
      language_id: languageId,
      headword: normalizeNFC(headword),
      ipa: ipa.trim() ? normalizeNFC(ipa) : null,
      tone_notes: toneNotes.trim() ? normalizeNFC(toneNotes) : null,
      entry_type: entryType,
      category_id: categoryId || null,
      variant: variant.trim() ? normalizeNFC(variant) : null,
      forms: [],
      notes: notes.trim() ? normalizeNFC(notes) : null,
      source: 'communauté',
      status: 'pending',
      senses: [
        {
          position: 1,
          part_of_speech: partOfSpeech.trim() ? normalizeNFC(partOfSpeech) : null,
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
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Formulaire incomplet.');
      return;
    }

    const outboxResult = await enqueueAndTrySync(
      parsed.data,
      pendingAudio ?? undefined,
    );

    if (outboxResult.status === 'error') {
      setErrorMsg(
        outboxResult.errorMessage ??
          'Contribution conservée localement en attente de synchronisation.',
      );
      return;
    }

    setHeadword('');
    setIpa('');
    setToneNotes('');
    setVariant('');
    setPartOfSpeech('');
    setTranslationFr('');
    setTranslationEn('');
    setExampleSource('');
    setExampleFr('');
    setNotes('');
    setPendingAudio(null);
    setAudioResetToken((prev) => prev + 1);

    setSuccessMsg(
      outboxResult.status === 'synced'
        ? isFr
          ? 'Contribution envoyée en file de modération (« pending »). Merci !'
          : 'Contribution submitted for moderation review ("pending"). Thank you!'
        : isFr
          ? 'Contribution enregistrée hors-ligne dans votre file locale ; elle sera envoyée dès le retour du réseau.'
          : 'Saved offline in local outbox; it will sync once connected.',
    );
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-medium text-muted-foreground">
          {isFr
            ? 'Contribution communautaire · Validation modérée'
            : 'Community contribution · Moderated review'}
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {isFr
            ? 'Proposer un mot ou une prononciation'
            : 'Submit a word or pronunciation'}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          {isFr
            ? 'Toutes les propositions sont placées en attente de validation avant publication publique. Les audios requièrent le consentement explicite du locuteur.'
            : 'All submissions enter the moderation queue before public release. Audio recordings require explicit speaker consent.'}
        </p>
      </div>

      {(!userId || globalRole === 'visitor') && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
        >
          <p>
            {supabaseReady
              ? isFr
                ? 'Connectez-vous pour proposer une entrée ou un enregistrement audio.'
                : 'Sign in to submit an entry or audio recording.'
              : isFr
                ? 'En aperçu local, sélectionnez « contributor » ou un autre rôle sur la page Connexion.'
                : 'In local preview, pick a contributor or staff role on the Sign in page.'}
          </p>
          <Link to="/connexion">
            <Button variant="outline" size="sm">
              {isFr ? 'Connexion' : 'Sign in'}
            </Button>
          </Link>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-6 lg:col-span-8"
        >
        {selectedLanguage && (
          <SpecialCharBar
            characters={selectedLanguage.special_chars}
            activeFieldLabel={
              activeTarget === 'headword'
                ? 'Lemme'
                : activeTarget === 'ipa'
                  ? 'API'
                  : 'Exemple'
            }
            onInsert={handleInsertSpecialChar}
          />
        )}

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr ? 'Informations lexicales' : 'Lexical entry details'}
            </CardTitle>
            <CardDescription>
              {isFr
                ? 'Saisissez uniquement des mots, sens et exemples recueillis auprès de locuteurs.'
                : 'Enter only words, meanings, and examples collected from speakers.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="contrib-lang">
                  {isFr ? 'Langue' : 'Language'}
                </Label>
                <select
                  id="contrib-lang"
                  value={languageId}
                  onChange={(e) => {
                    setLanguageId(e.target.value);
                    setCategoryId('');
                  }}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                >
                  {languages.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.native_name})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label htmlFor="contrib-type">
                  {isFr ? 'Type' : 'Entry type'}
                </Label>
                <select
                  id="contrib-type"
                  value={entryType}
                  onChange={(e) => setEntryType(e.target.value as EntryType)}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                >
                  <option value="word">Mot (word)</option>
                  <option value="phrase">Locution (phrase)</option>
                  <option value="expression">Expression</option>
                  <option value="proverb">Proverbe</option>
                </select>
              </div>

              <div>
                <Label htmlFor="contrib-cat">
                  {isFr ? 'Catégorie' : 'Category'}
                </Label>
                <select
                  id="contrib-cat"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                >
                  <option value="">{isFr ? 'Aucune' : 'None'}</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {isFr ? cat.name_fr : cat.name_en}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="contrib-headword">
                {isFr ? 'Mot / Expression (langue cible) *' : 'Headword *'}
              </Label>
              <Input
                ref={headwordRef}
                id="contrib-headword"
                required
                value={headword}
                onFocus={() => setActiveTarget('headword')}
                onChange={(e) => setHeadword(e.target.value)}
                className="font-target text-lg"
                placeholder={isFr ? 'Forme exacte avec tons' : 'Exact written form'}
              />
              {duplicateCandidates.length > 0 && (
                <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {isFr
                      ? `Entrée similaire déjà existante : ${duplicateCandidates.map((d) => d.entry.headword).join(', ')}`
                      : `Similar existing entry: ${duplicateCandidates.map((d) => d.entry.headword).join(', ')}`}
                  </span>
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="contrib-ipa">API (optionnel)</Label>
                <Input
                  ref={ipaRef}
                  id="contrib-ipa"
                  value={ipa}
                  onFocus={() => setActiveTarget('ipa')}
                  onChange={(e) => setIpa(e.target.value)}
                  className="font-target mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="contrib-tones">
                  {isFr ? 'Notes tonales' : 'Tone notes'}
                </Label>
                <Input
                  id="contrib-tones"
                  value={toneNotes}
                  onChange={(e) => setToneNotes(e.target.value)}
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="contrib-variant">
                  {isFr ? 'Variante locale' : 'Local variant'}
                </Label>
                <Input
                  id="contrib-variant"
                  value={variant}
                  onChange={(e) => setVariant(e.target.value)}
                  className="mt-1.5"
                />
              </div>
            </div>

            <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="contrib-pos">
                  {isFr ? 'Catégorie grammaticale' : 'Part of speech'}
                </Label>
                <Input
                  id="contrib-pos"
                  value={partOfSpeech}
                  onChange={(e) => setPartOfSpeech(e.target.value)}
                  className="mt-1.5"
                  placeholder="nom, verbe..."
                />
              </div>
              <div>
                <Label htmlFor="contrib-tr-fr">
                  {isFr ? 'Traduction française *' : 'French translation *'}
                </Label>
                <Input
                  id="contrib-tr-fr"
                  value={translationFr}
                  onChange={(e) => setTranslationFr(e.target.value)}
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="contrib-tr-en">
                  {isFr ? 'Traduction anglaise' : 'English translation'}
                </Label>
                <Input
                  id="contrib-tr-en"
                  value={translationEn}
                  onChange={(e) => setTranslationEn(e.target.value)}
                  className="mt-1.5"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="contrib-ex-src">
                  {isFr ? 'Exemple en langue cible' : 'Target example'}
                </Label>
                <Input
                  ref={exampleRef}
                  id="contrib-ex-src"
                  value={exampleSource}
                  onFocus={() => setActiveTarget('exampleSource')}
                  onChange={(e) => setExampleSource(e.target.value)}
                  className="font-target mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="contrib-ex-fr">
                  {isFr ? 'Traduction de l’exemple (FR)' : 'Example translation (FR)'}
                </Label>
                <Input
                  id="contrib-ex-fr"
                  value={exampleFr}
                  onChange={(e) => setExampleFr(e.target.value)}
                  className="mt-1.5"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="contrib-notes">
                {isFr ? 'Contexte ou notes de terrain' : 'Context or field notes'}
              </Label>
              <Input
                id="contrib-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1.5"
              />
            </div>

            <AudioRecorderPanel
              value={pendingAudio}
              onChange={setPendingAudio}
              resetToken={audioResetToken}
              allowDirectPublish={false}
            />
          </CardContent>
        </Card>

        {errorMsg && (
          <p className="text-sm text-destructive" role="alert">
            {errorMsg}
          </p>
        )}

        {successMsg && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm text-foreground"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>{successMsg}</span>
          </p>
        )}

        <Button
          type="submit"
          size="lg"
          disabled={!userId || globalRole === 'visitor'}
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span>
            {isFr ? 'Soumettre pour validation' : 'Submit for review'}
          </span>
        </Button>
      </form>

      <aside className="space-y-6 lg:col-span-4">
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr ? 'Repères de collecte' : 'Fieldwork guidelines'}
            </CardTitle>
            <CardDescription>
              {isFr
                ? 'Chaque fiche passe en modération avant d’être publiée dans le dictionnaire.'
                : 'Each entry enters moderation review before appearing in the public dictionary.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p>
              {isFr
                ? 'Utilisez la barre de caractères spéciaux pour saisir les voyelles et tons exacts (normalisation Unicode NFC automatique).'
                : 'Use the special character bar for exact vowels and tones (automatic Unicode NFC normalization).'}
            </p>
            <p>
              {isFr
                ? 'Les enregistrements audio sont limités à 30 s et 1 Mo, stockés en bucket privé tant qu’un modérateur ne les a pas validés.'
                : 'Audio clips are limited to 30s and 1 MB, stored privately until approved by a moderator.'}
            </p>
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              <Link to="/dictionnaire">
                <Button variant="outline" size="sm">
                  {isFr ? 'Voir le dictionnaire' : 'Browse dictionary'}
                </Button>
              </Link>
              <Link to="/typo-test">
                <Button variant="ghost" size="sm">
                  {isFr ? 'Test typographique' : 'Typography test'}
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </aside>
      </div>
    </div>
  );
}
