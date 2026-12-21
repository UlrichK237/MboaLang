import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FolderPlus,
  PenSquare,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {
  formatSpecialCharLabel,
  getToneAccessibleLabel,
  isToneCharacter,
  SpecialCharBar,
} from '@/src/components/SpecialCharBar';
import {Button, buttonVariants} from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import {Input} from '@/src/components/ui/input';
import {Label} from '@/src/components/ui/label';
import {setStoredCurrentLanguageId} from '@/src/lib/lexicon/current-language';
import type {LexiconRepository} from '@/src/lib/lexicon/repository';
import {
  COMMON_AFRICAN_SPECIAL_CHARS,
  LANGUAGE_LICENSES,
  type Language,
  type LanguageStatus,
} from '@/src/lib/lexicon/types';
import {
  generateLanguageCode,
  normalizeSpecialCharsList,
  validateLanguageCode,
  validateSearchFoldingPairs,
  validateSingleCharacterOrMark,
} from '@/src/lib/lexicon/validation';
import {cn} from '@/src/lib/utils';

interface LanguageWizardProps {
  repo: LexiconRepository;
  existingLanguages: Language[];
  language?: Language | null;
  canPublish?: boolean;
  proposalMode?: boolean;
  onSaved: (saved: Language) => void;
  onCancel: () => void;
  onOpenCategories?: (language: Language) => void;
  onOpenMembers?: (language: Language) => void;
}

interface FoldingPair {
  from: string;
  to: string;
}

export const CAMEROON_REGIONS = [
  'Adamaoua',
  'Centre',
  'Est',
  'Extrême-Nord',
  'Littoral',
  'Nord',
  'Nord-Ouest',
  'Ouest',
  'Sud',
  'Sud-Ouest',
] as const;

const OTHER_REGION_VALUE = '__other__';

const LICENSE_DETAILS: Record<
  string,
  {label: string; description: string; commercialWarning: boolean}
> = {
  'CC BY-SA 4.0': {
    label: 'CC BY-SA 4.0 (recommandée)',
    description:
      'Partage libre avec attribution et maintien de la même licence sur les adaptations.',
    commercialWarning: true,
  },
  'CC BY 4.0': {
    label: 'CC BY 4.0',
    description:
      'Partage très libre avec simple mention des contributeurs et de la communauté.',
    commercialWarning: true,
  },
  'CC BY-NC-SA 4.0': {
    label: 'CC BY-NC-SA 4.0',
    description:
      'Partage libre avec attribution, réservé aux usages non commerciaux.',
    commercialWarning: false,
  },
};

export function LanguageWizard({
  repo,
  existingLanguages,
  language = null,
  canPublish = true,
  proposalMode = false,
  onSaved,
  onCancel,
  onOpenCategories,
  onOpenMembers,
}: LanguageWizardProps) {
  const isEditMode = Boolean(language);
  const isProposalOnly = proposalMode || !canPublish;
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [createdLanguage, setCreatedLanguage] = useState<Language | null>(null);

  // Step 1: Identité
  const [name, setName] = useState(language?.name ?? '');
  const [nativeName, setNativeName] = useState(language?.native_name ?? '');
  const [country, setCountry] = useState(language?.country ?? 'Cameroun');
  const initialRegionInList = Boolean(
    language?.region &&
      (CAMEROON_REGIONS as readonly string[]).includes(language.region),
  );
  const [regionChoice, setRegionChoice] = useState<string>(() => {
    if (!language?.region) return '';
    return initialRegionInList ? language.region : OTHER_REGION_VALUE;
  });
  const [customRegion, setCustomRegion] = useState<string>(() => {
    if (!language?.region || initialRegionInList) return '';
    return language.region;
  });
  const region =
    regionChoice === OTHER_REGION_VALUE
      ? customRegion.trim()
      : regionChoice.trim();
  const [description, setDescription] = useState(language?.description ?? '');
  const [code, setCode] = useState(language?.code ?? '');
  const [codeEditedManually, setCodeEditedManually] = useState(isEditMode);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  // Step 2: Alphabet (0 checked by default in creation mode)
  const [specialChars, setSpecialChars] = useState<string[]>(
    language ? normalizeSpecialCharsList(language.special_chars) : [],
  );
  const [customCharInput, setCustomCharInput] = useState('');
  const [charError, setCharError] = useState<string | null>(null);
  const [previewSample, setPreviewSample] = useState('');

  // Step 3: Licence & statut
  const [license, setLicense] = useState(language?.license ?? 'CC BY-SA 4.0');
  const [status, setStatus] = useState<LanguageStatus>(
    language?.status ?? 'active',
  );

  // Edit-only advanced folding pairs (starts empty unless already configured)
  const [foldingPairs, setFoldingPairs] = useState<FoldingPair[]>(() => {
    if (!language?.search_folding) return [];
    return Object.entries(language.search_folding).map(([from, to]) => ({
      from,
      to,
    }));
  });

  const [stepError, setStepError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedLicenseInfo = useMemo(
    () =>
      LICENSE_DETAILS[license] ?? {
        label: license,
        description: 'Licence documentaire choisie pour cette langue.',
        commercialWarning: true,
      },
    [license],
  );

  const handleNameChange = (val: string) => {
    setName(val);
    if (!codeEditedManually) {
      setCode(generateLanguageCode(val));
    }
  };

  const validateStep1 = (): boolean => {
    setStepError(null);
    if (!name.trim()) {
      setStepError('Le nom en français est obligatoire.');
      return false;
    }
    if (!country.trim()) {
      setStepError('Le pays est obligatoire.');
      return false;
    }
    if (!region.trim()) {
      setStepError('La région ou zone est obligatoire.');
      return false;
    }
    const candidateCode = (code || generateLanguageCode(name)).trim();
    const codeErr = validateLanguageCode(
      candidateCode,
      existingLanguages,
      language?.id,
    );
    if (codeErr) {
      setCode(candidateCode);
      setAdvancedOpen(true);
      setStepError(codeErr);
      return false;
    }
    setCode(candidateCode);
    return true;
  };

  const togglePaletteChar = (ch: string) => {
    const normalized = ch.normalize('NFC');
    setCharError(null);
    setSpecialChars((prev) =>
      prev.includes(normalized)
        ? prev.filter((item) => item !== normalized)
        : normalizeSpecialCharsList([...prev, normalized]),
    );
  };

  const handleAddCustomChar = () => {
    setCharError(null);
    const result = validateSingleCharacterOrMark(customCharInput);
    if (result.ok === false) {
      setCharError(result.error);
      return;
    }
    const next = normalizeSpecialCharsList([...specialChars, result.value]);
    if (next.length === specialChars.length) {
      setCharError('Ce caractère est déjà dans la liste.');
      return;
    }
    setSpecialChars(next);
    setCustomCharInput('');
  };

  const handleNext = () => {
    if (step === 1) {
      if (!validateStep1()) return;
      setStep(2);
      return;
    }
    if (step === 2) {
      setStepError(null);
      setStep(3);
    }
  };

  const handleSubmit = async (targetStatus?: 'draft' | 'active') => {
    setStepError(null);
    if (!validateStep1()) {
      if (!isEditMode) setStep(1);
      return;
    }

    const foldingResult = validateSearchFoldingPairs(foldingPairs);
    if (foldingResult.ok === false) {
      setAdvancedOpen(true);
      setStepError(foldingResult.error);
      return;
    }

    setSubmitting(true);
    try {
      const normalizedChars = normalizeSpecialCharsList(specialChars);
      const effectiveStatus = targetStatus ?? status;
      let saved: Language;
      if (language) {
        saved = await repo.updateLanguage(language.id, {
          code: code.trim(),
          name: name.trim(),
          native_name: nativeName.trim() || name.trim(),
          country: country.trim(),
          region: region.trim(),
          description: description.trim(),
          special_chars: normalizedChars,
          search_folding: foldingResult.table,
          license,
          status: effectiveStatus,
        });
        onSaved(saved);
      } else {
        const requestedStatus = isProposalOnly ? 'draft' : (targetStatus ?? 'draft');
        saved = await repo.createLanguage({
          code: code.trim(),
          name: name.trim(),
          native_name: nativeName.trim() || name.trim(),
          country: country.trim(),
          region: region.trim(),
          description: description.trim(),
          special_chars: normalizedChars,
          search_folding: {},
          license,
          status: requestedStatus,
        });
        onSaved(saved);
        setCreatedLanguage(saved);
      }
    } catch (err) {
      setStepError(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer la langue.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (createdLanguage) {
    const isPendingProposal = createdLanguage.status === 'draft' && isProposalOnly;

    return (
      <Card data-testid="language-created-next-steps">
        <CardHeader>
          <div className="flex items-center gap-2 text-primary">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            <span className="text-xs font-medium uppercase tracking-wide">
              {isPendingProposal ? 'Proposition envoyée' : 'Langue enregistrée'}
            </span>
          </div>
          <CardTitle className="font-display text-2xl">
            {isPendingProposal
              ? 'Merci ! Ta langue est en attente de validation'
              : 'Et maintenant ?'}
          </CardTitle>
          <CardDescription>
            {isPendingProposal
              ? `« ${createdLanguage.name} » a bien été enregistrée en brouillon pour relecture par un administrateur. Tu es déjà responsable de cette langue : tu peux préparer ses catégories et inviter ton équipe dès maintenant.`
              : `« ${createdLanguage.name} » est prête (${
                  createdLanguage.status === 'active' ? 'publiée' : 'brouillon'
                }). Choisissez votre prochaine étape :`}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <Button
            type="button"
            variant="outline"
            className="h-auto min-h-[60px] w-full min-w-0 flex-col items-start justify-start gap-1 whitespace-normal p-4 text-left"
            onClick={() => onOpenCategories?.(createdLanguage)}
          >
            <span className="flex items-center gap-2 font-medium">
              <FolderPlus className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>Ajouter des catégories</span>
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              Organiser les mots par thèmes (famille, nature…).
            </span>
          </Button>

          <Button
            type="button"
            variant="outline"
            className="h-auto min-h-[60px] w-full min-w-0 flex-col items-start justify-start gap-1 whitespace-normal p-4 text-left"
            onClick={() => onOpenMembers?.(createdLanguage)}
          >
            <span className="flex items-center gap-2 font-medium">
              <UserPlus className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>Inviter un responsable</span>
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              Nommer un responsable ou modérateur pour cette langue.
            </span>
          </Button>

          <Link
            to={isPendingProposal ? '/contribuer' : '/saisie-rapide'}
            onClick={() => setStoredCurrentLanguageId(createdLanguage.id)}
            className={cn(
              buttonVariants({variant: 'default'}),
              'h-auto min-h-[60px] w-full min-w-0 flex-col items-start justify-start gap-1 whitespace-normal p-4 text-left',
            )}
          >
            <span className="flex items-center gap-2 font-medium">
              <PenSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {isPendingProposal ? 'Ajouter des mots' : 'Saisir des mots'}
              </span>
            </span>
            <span className="text-xs font-normal opacity-90">
              {isPendingProposal
                ? 'Proposer les premiers mots dans le dictionnaire.'
                : 'Ouvrir le poste de saisie rapide.'}
            </span>
          </Link>
        </CardContent>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-6 py-4">
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            {isPendingProposal ? 'Proposer une autre langue' : 'Retour à la liste des langues'}
          </Button>
          {isPendingProposal && (
            <Link
              to="/mes-langues"
              className={buttonVariants({variant: 'outline', size: 'sm'})}
            >
              Voir mes langues
            </Link>
          )}
        </div>
      </Card>
    );
  }

  const letterChars = COMMON_AFRICAN_SPECIAL_CHARS.filter(
    (ch) => !isToneCharacter(ch),
  );
  const toneChars = COMMON_AFRICAN_SPECIAL_CHARS.filter((ch) =>
    isToneCharacter(ch),
  );

  return (
    <Card data-testid="language-wizard">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {isEditMode ? (
            <CardTitle className="font-display text-2xl">
              Modifier « {language?.name} »
            </CardTitle>
          ) : (
            <p
              data-testid="wizard-step-indicator"
              className="text-sm font-semibold text-primary"
            >
              Étape {step} sur 3 —{' '}
              {step === 1
                ? 'Identité'
                : step === 2
                  ? 'Alphabet et signes tonals'
                  : isProposalOnly
                    ? 'Licence et envoi'
                    : 'Licence et publication'}
            </p>
          )}
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Annuler
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {(isEditMode || step === 1) && (
          <section className="space-y-4" aria-label="Identité de la langue">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="lang-name">Nom en français *</Label>
                <Input
                  id="lang-name"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Ex. Bassa, Ewondo, Ghomálá’…"
                  className="mt-1.5 min-h-[44px]"
                  required
                />
              </div>

              <div>
                <Label htmlFor="lang-native-name">
                  Nom dans la langue elle-même
                </Label>
                <Input
                  id="lang-native-name"
                  value={nativeName}
                  onChange={(e) => setNativeName(e.target.value)}
                  placeholder="Ex. Ɓàsàa…"
                  className="font-target mt-1.5 min-h-[44px]"
                />
              </div>

              <div>
                <Label htmlFor="lang-country">Pays *</Label>
                <Input
                  id="lang-country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Ex. Cameroun"
                  className="mt-1.5 min-h-[44px]"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="lang-region">Région *</Label>
                <select
                  id="lang-region"
                  value={regionChoice}
                  onChange={(e) => setRegionChoice(e.target.value)}
                  className="mt-1.5 flex min-h-[44px] w-full rounded-[14px] border-[1.5px] border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  required
                >
                  <option value="">Choisir une région…</option>
                  {CAMEROON_REGIONS.map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                  <option value={OTHER_REGION_VALUE}>Autre région</option>
                </select>
                {regionChoice === OTHER_REGION_VALUE && (
                  <div>
                    <Label htmlFor="lang-region-custom" className="sr-only">
                      Précisez la région
                    </Label>
                    <Input
                      id="lang-region-custom"
                      value={customRegion}
                      onChange={(e) => setCustomRegion(e.target.value)}
                      placeholder="Précisez la région ou zone"
                      className="min-h-[44px]"
                      required
                    />
                  </div>
                )}
              </div>
            </div>

            <div>
              <Label htmlFor="lang-description">Description en une phrase</Label>
              <Input
                id="lang-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex. Langue parlée dans le Littoral et le Centre."
                className="mt-1.5 min-h-[44px]"
              />
            </div>

            {/* Identifiant court dans bloc Avancé */}
            <div className="rounded-lg bg-muted/30 p-3">
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                className="flex w-full items-center justify-between text-left text-sm font-medium text-foreground cursor-pointer"
                aria-expanded={advancedOpen}
              >
                <span>Avancé (identifiant court{isEditMode ? ' et recherche simplifiée' : ''})</span>
                {advancedOpen ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              {advancedOpen && (
                <div className="mt-3 space-y-4 border-t border-border pt-3">
                  <div>
                    <Label htmlFor="lang-code">
                      Identifiant court (pour l’adresse web)
                    </Label>
                    <Input
                      id="lang-code"
                      value={code}
                      onChange={(e) => {
                        setCodeEditedManually(true);
                        setCode(e.target.value.toLowerCase());
                      }}
                      placeholder="ex: bassa"
                      className="mt-1.5 min-h-[44px]"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      2 à 31 caractères : lettres minuscules sans accent, chiffres ou tirets.
                    </p>
                  </div>

                  {isEditMode && (
                    <div className="space-y-3 border-t border-border pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-foreground">
                            Règles de recherche simplifiée
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Associez une lettre spéciale à une lettre simple pour aider les visiteurs qui tapent sans clavier spécial.
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setFoldingPairs((prev) => [
                              ...prev,
                              {from: '', to: ''},
                            ])
                          }
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          <span>Ajouter une règle</span>
                        </Button>
                      </div>

                      <div className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-3 text-xs text-foreground">
                        <AlertTriangle
                          className="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300"
                          aria-hidden="true"
                        />
                        <span>
                          Modifier ces règles recalcule automatiquement la recherche de toutes les fiches de cette langue.
                        </span>
                      </div>

                      {foldingPairs.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          Aucune règle configurée pour le moment.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {foldingPairs.map((pair, idx) => (
                            <div
                              key={idx}
                              className="flex flex-wrap items-center gap-2"
                            >
                              <Input
                                aria-label={`Lettre spéciale ${idx + 1}`}
                                value={pair.from}
                                onChange={(e) =>
                                  setFoldingPairs((prev) =>
                                    prev.map((p, i) =>
                                      i === idx
                                        ? {...p, from: e.target.value}
                                        : p,
                                    ),
                                  )
                                }
                                placeholder="Lettre spéciale (ex. ɛ)"
                                className="font-target min-h-[44px] w-36"
                              />
                              <span className="text-xs text-muted-foreground">
                                vers
                              </span>
                              <Input
                                aria-label={`Lettre simple ${idx + 1}`}
                                value={pair.to}
                                onChange={(e) =>
                                  setFoldingPairs((prev) =>
                                    prev.map((p, i) =>
                                      i === idx
                                        ? {...p, to: e.target.value}
                                        : p,
                                    ),
                                  )
                                }
                                placeholder="Lettre simple (ex. e)"
                                className="min-h-[44px] w-36"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                aria-label="Supprimer cette règle"
                                onClick={() =>
                                  setFoldingPairs((prev) =>
                                    prev.filter((_, i) => i !== idx),
                                  )
                                }
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {(isEditMode || step === 2) && (
          <section className="space-y-5" aria-label="Alphabet et caractères">
            <div>
              <h3 className="text-base font-medium text-foreground">
                Lettres particulières et signes tonals
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Cochez uniquement les caractères réellement utilisés par cette langue (rien n’est coché d’avance).
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">Lettres</p>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-7">
                {letterChars.map((ch) => {
                  const normalized = ch.normalize('NFC');
                  const checked = specialChars.includes(normalized);
                  return (
                    <button
                      key={ch}
                      type="button"
                      aria-pressed={checked}
                      aria-label={`Lettre ${ch}`}
                      onClick={() => togglePaletteChar(ch)}
                      className={`font-target flex min-h-[46px] items-center justify-center gap-1.5 rounded-lg text-lg transition-all cursor-pointer ${
                        checked
                          ? 'border-2 border-primary bg-primary text-primary-foreground font-semibold shadow-sm ring-2 ring-primary/30'
                          : 'border border-border bg-background text-foreground hover:bg-muted'
                      }`}
                    >
                      <span>{ch}</span>
                      {checked && (
                        <Check
                          className="h-4 w-4 text-primary-foreground"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">Tons</p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {toneChars.map((ch) => {
                  const normalized = ch.normalize('NFC');
                  const checked = specialChars.includes(normalized);
                  const toneLabel = getToneAccessibleLabel(ch);
                  return (
                    <button
                      key={ch}
                      type="button"
                      aria-pressed={checked}
                      title={toneLabel}
                      aria-label={`Ton ${toneLabel}`}
                      onClick={() => togglePaletteChar(ch)}
                      className={`font-target flex min-h-[46px] items-center justify-center gap-1.5 rounded-lg text-lg transition-all cursor-pointer ${
                        checked
                          ? 'border-2 border-primary bg-primary text-primary-foreground font-semibold shadow-sm ring-2 ring-primary/30'
                          : 'border border-border bg-background text-foreground hover:bg-muted'
                      }`}
                    >
                      <span>{formatSpecialCharLabel(ch)}</span>
                      {checked && (
                        <Check
                          className="h-4 w-4 text-primary-foreground"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[200px] flex-1">
                <Label htmlFor="custom-char-input">
                  Ajouter un caractère ou un signe tonal
                </Label>
                <Input
                  id="custom-char-input"
                  value={customCharInput}
                  onChange={(e) => {
                    setCustomCharInput(e.target.value);
                    setCharError(null);
                  }}
                  placeholder="Ex. ɔ́ ou ɨ"
                  className="font-target mt-1.5 min-h-[44px]"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px]"
                onClick={handleAddCustomChar}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Ajouter un caractère</span>
              </Button>
            </div>

            {charError && (
              <p className="text-xs text-destructive" role="alert">
                {charError}
              </p>
            )}

            {specialChars.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {specialChars.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => togglePaletteChar(ch)}
                      aria-label={`Retirer ${formatSpecialCharLabel(ch)}`}
                      className="font-target inline-flex min-h-[36px] items-center gap-1 rounded-md border border-border bg-muted/40 px-2.5 text-sm text-foreground hover:bg-destructive/10 cursor-pointer"
                    >
                      <span>{formatSpecialCharLabel(ch)}</span>
                      <span className="text-xs text-muted-foreground">×</span>
                    </button>
                  ))}
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                    Aperçu en direct sur l’écran de saisie :
                  </p>
                  <SpecialCharBar
                    characters={specialChars}
                    onInsert={(ch) =>
                      setPreviewSample((prev) =>
                        (prev + ch).normalize('NFC'),
                      )
                    }
                  />
                  {previewSample && (
                    <p className="font-target mt-2 text-sm text-muted-foreground">
                      Test : <strong className="text-foreground">{previewSample}</strong>
                    </p>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {(isEditMode || step === 3) && (
          <section className="space-y-4" aria-label="Licence et publication">
            <div>
              <h3 className="text-base font-medium text-foreground">
                Licence de partage des mots et des voix
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Choisissez comment le dictionnaire peut être réutilisé par les chercheurs, écoles et citoyens.
              </p>
            </div>

            <div className="grid gap-3">
              {LANGUAGE_LICENSES.map((lic) => {
                const info = LICENSE_DETAILS[lic];
                const selected = license === lic;
                return (
                  <label
                    key={lic}
                    htmlFor={`lang-license-${lic}`}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                      selected
                        ? 'border-primary bg-primary/10'
                        : 'border-border bg-background hover:bg-muted/40'
                    }`}
                  >
                    <input
                      id={`lang-license-${lic}`}
                      type="radio"
                      name="language-license"
                      value={lic}
                      checked={selected}
                      onChange={() => setLicense(lic)}
                      className="mt-1 h-4 w-4"
                    />
                    <span className="block text-sm">
                      <span className="block font-medium text-foreground">
                        {info.label}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {info.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>

            {selectedLicenseInfo.commercialWarning && (
              <div
                role="note"
                className="flex items-start gap-2.5 rounded-lg bg-amber-500/10 p-3.5 text-xs leading-relaxed text-foreground"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300"
                  aria-hidden="true"
                />
                <span>
                  À noter : les licences sans clause non commerciale autorisent aussi les usages commerciaux, y compris l’entraînement de systèmes d’intelligence artificielle sur les textes et les voix.
                </span>
              </div>
            )}

            {isEditMode && canPublish && (
              <div>
                <Label htmlFor="lang-status-select">Visibilité de la langue</Label>
                <select
                  id="lang-status-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as LanguageStatus)}
                  className="mt-1.5 min-h-[44px] w-full max-w-xs rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                >
                  <option value="draft">Brouillon (équipe uniquement)</option>
                  <option value="active">Publiée (visible par tous)</option>
                  <option value="archived">Archivée (masquée)</option>
                </select>
              </div>
            )}
          </section>
        )}

        {stepError && (
          <p className="text-sm font-medium text-destructive" role="alert">
            {stepError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          {!isEditMode ? (
            <>
              <div>
                {step > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-[44px]"
                    onClick={() => {
                      setStepError(null);
                      setStep((prev) => (prev === 3 ? 2 : 1));
                    }}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Retour</span>
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {step < 3 ? (
                  <Button
                    type="button"
                    className="min-h-[44px]"
                    onClick={handleNext}
                  >
                    <span>Suivant</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                ) : isProposalOnly ? (
                  <Button
                    type="button"
                    disabled={submitting}
                    className="min-h-[44px]"
                    onClick={() => void handleSubmit('draft')}
                  >
                    {submitting ? 'Envoi en cours…' : 'Envoyer pour validation'}
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={submitting}
                      className="min-h-[44px]"
                      onClick={() => void handleSubmit('draft')}
                    >
                      Enregistrer en brouillon
                    </Button>
                    <Button
                      type="button"
                      disabled={submitting}
                      className="min-h-[44px]"
                      onClick={() => void handleSubmit('active')}
                    >
                      {submitting ? 'Enregistrement…' : 'Publier'}
                    </Button>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px]"
                onClick={onCancel}
              >
                Fermer
              </Button>
              <Button
                type="button"
                disabled={submitting}
                className="min-h-[44px]"
                onClick={() => void handleSubmit()}
              >
                {submitting ? 'Enregistrement…' : 'Enregistrer les modifications'}
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
