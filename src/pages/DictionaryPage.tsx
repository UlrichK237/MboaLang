import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {Link, useSearchParams} from 'react-router-dom';
import {GridLayout} from '@/src/components/layout';
import {
  insertCharacterAtCursor,
  SpecialCharBar,
} from '@/src/components/SpecialCharBar';
import {Button} from '@/src/components/ui/button';
import {useI18n} from '@/src/i18n';
import {getLexiconRepository} from '@/src/lib/lexicon';
import {
  resolveCurrentLanguageId,
  setStoredCurrentLanguageId,
} from '@/src/lib/lexicon/current-language';
import type {Category, Entry, Language} from '@/src/lib/lexicon/types';
import {foldForSearch, normalizeNFC} from '@/src/lib/lexicon/unicode';
import {cn} from '@/src/lib/utils';

const COMBINING_DIACRITIC_RE = /^[\u0300-\u036f]+$/;

function buildAlphabetFilters(
  language: Language | undefined,
  entries: Entry[],
): string[] {
  const letters = new Set<string>();

  if (language) {
    for (const ch of language.special_chars) {
      if (!COMBINING_DIACRITIC_RE.test(ch) && ch.trim().length > 0) {
        letters.add(normalizeNFC(ch).toLowerCase());
      }
    }
  }

  for (const entry of entries) {
    if (!entry.headword) continue;
    const cleaned = entry.headword.replace(/^\[EXEMPLE\]\s*/i, '').trim();
    const first = Array.from(normalizeNFC(cleaned))[0];
    if (first && /[\p{L}]/u.test(first)) {
      letters.add(first.toLowerCase());
    }
  }

  return Array.from(letters).sort((a, b) => a.localeCompare(b));
}

export function DictionaryPage() {
  const {locale} = useI18n();
  const isFr = locale === 'fr';
  const repo = useMemo(() => getLexiconRepository(), []);

  const [languages, setLanguages] = useState<Language[]>([]);
  const [selectedLanguageId, setSelectedLanguageId] = useState<string>('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [allLangEntries, setAllLangEntries] = useState<Entry[]>([]);
  const [results, setResults] = useState<Entry[]>([]);

  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedLetter, setSelectedLetter] = useState('');
  const [showSpecialChars, setShowSpecialChars] = useState(false);

  const [loadingLangs, setLoadingLangs] = useState(true);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedLanguage = useMemo(
    () => languages.find((l) => l.id === selectedLanguageId),
    [languages, selectedLanguageId],
  );

  const initialUrlLang = searchParams.get('lang');

  // Chargement initial des langues actives (paramètre ?lang=, puis localStorage, puis 1re langue)
  useEffect(() => {
    let active = true;
    async function loadLanguages() {
      try {
        const langs = await repo.listLanguages();
        const activeLanguages = langs.filter((l) => l.status === 'active');
        if (!active) return;
        setLanguages(activeLanguages);
        const initialId = resolveCurrentLanguageId(
          activeLanguages,
          initialUrlLang,
        );
        if (initialId) {
          setSelectedLanguageId(initialId);
          setStoredCurrentLanguageId(initialId);
        }
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Impossible de charger les langues.',
        );
      } finally {
        if (active) setLoadingLangs(false);
      }
    }
    void loadLanguages();
    return () => {
      active = false;
    };
  }, [repo, initialUrlLang]);

  // Chargement des catégories et de la liste de référence pour l'index alphabétique
  useEffect(() => {
    if (!selectedLanguageId) return;
    let active = true;
    async function loadLanguageContext() {
      try {
        const [cats, baseEntries] = await Promise.all([
          repo.listCategories(selectedLanguageId),
          repo.searchEntries({languageId: selectedLanguageId}),
        ]);
        if (!active) return;
        setCategories(cats);
        setAllLangEntries(baseEntries);
      } catch {
        // Erreur remontée lors de la recherche principale
      }
    }
    void loadLanguageContext();
    return () => {
      active = false;
    };
  }, [repo, selectedLanguageId]);

  // Recherche exacte-avant-tolérante avec filtres lettre & catégorie
  useEffect(() => {
    if (!selectedLanguageId) return;
    let active = true;
    setSearching(true);
    setErrorMsg(null);

    const timer = window.setTimeout(async () => {
      try {
        const rows = await repo.searchEntries({
          languageId: selectedLanguageId,
          query: query.trim() || undefined,
          categoryId: selectedCategoryId || undefined,
          letter: selectedLetter || undefined,
        });
        if (!active) return;
        setResults(rows);
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Erreur lors de la recherche dans le dictionnaire.',
        );
      } finally {
        if (active) setSearching(false);
      }
    }, 150);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [repo, selectedLanguageId, query, selectedCategoryId, selectedLetter]);

  const alphabetLetters = useMemo(
    () => buildAlphabetFilters(selectedLanguage, allLangEntries),
    [selectedLanguage, allLangEntries],
  );

  const handleInsertSpecialChar = (char: string) => {
    const input = searchInputRef.current;
    const start = input?.selectionStart ?? query.length;
    const end = input?.selectionEnd ?? query.length;
    const {nextValue, nextCursor} = insertCharacterAtCursor(
      query,
      char,
      start,
      end,
    );
    setQuery(nextValue);
    window.requestAnimationFrame(() => {
      if (searchInputRef.current) {
        searchInputRef.current.focus();
        searchInputRef.current.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const resetFilters = () => {
    setQuery('');
    setSelectedCategoryId('');
    setSelectedLetter('');
  };

  const hasActiveFilters =
    Boolean(query.trim()) || Boolean(selectedCategoryId) || Boolean(selectedLetter);

  return (
    <div className="w-full space-y-8">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-medium text-muted-foreground">
          {isFr ? 'Dictionnaire' : 'Dictionary'}
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {isFr ? 'Explorer le lexique' : 'Explore the lexicon'}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          {isFr
            ? 'Recherchez un mot dans la langue cible ou sa traduction française/anglaise. Les correspondances exactes apparaissent toujours en premier.'
            : 'Search by target headword or French/English translation. Exact matches always rank first.'}
        </p>
      </div>

      {/* Barre de sélection de langue (pilules) et recherche */}
      <section className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
        {languages.length > 0 && (
          <div className="space-y-2">
            <span className="block text-xs font-medium text-muted-foreground">
              {isFr ? 'Langue' : 'Language'}
            </span>
            <div
              role="group"
              aria-label={isFr ? 'Filtrer par langue' : 'Filter by language'}
              className="flex flex-wrap items-center gap-2"
            >
              {languages.map((lang) => {
                const isSelected = lang.id === selectedLanguageId;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    aria-pressed={isSelected}
                    data-testid={`dict-lang-pill-${lang.id}`}
                    onClick={() => {
                      setSelectedLanguageId(lang.id);
                      setStoredCurrentLanguageId(lang.id);
                      setSelectedCategoryId('');
                      setSelectedLetter('');
                      const nextParams = new URLSearchParams(searchParams);
                      nextParams.set('lang', lang.id);
                      setSearchParams(nextParams, {replace: true});
                    }}
                    className={cn(
                      'inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isSelected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-foreground hover:bg-muted',
                    )}
                  >
                    <span>{lang.name}</span>
                    {lang.native_name && lang.native_name !== lang.name && (
                      <span
                        className={cn(
                          'font-target text-xs',
                          isSelected
                            ? 'text-primary-foreground/85'
                            : 'text-muted-foreground',
                        )}
                      >
                        ({lang.native_name})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="dict-search"
            className="mb-1.5 block text-xs font-medium text-muted-foreground"
          >
            {isFr
              ? 'Mot, expression ou traduction (FR / EN)'
              : 'Headword, phrase or translation (FR / EN)'}
          </label>
          <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  id="dict-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    isFr
                      ? 'Rechercher un mot ou une traduction...'
                      : 'Search a word or translation...'
                  }
                  className="font-target min-h-[44px] w-full rounded-lg border border-border bg-background pl-9 pr-9 text-base text-foreground placeholder:font-sans placeholder:text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label={isFr ? 'Effacer la recherche' : 'Clear search'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {selectedLanguage && selectedLanguage.special_chars.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowSpecialChars((prev) => !prev)}
                  aria-expanded={showSpecialChars}
                >
                  <span className="font-target text-base">ɛ ɔ ŋ</span>
                  {showSpecialChars ? (
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  )}
                </Button>
              )}
            </div>
          </div>

        {showSpecialChars && selectedLanguage && (
          <SpecialCharBar
            characters={selectedLanguage.special_chars}
            onInsert={handleInsertSpecialChar}
          />
        )}

        {/* Filtre catégorie + résumé */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="dict-category" className="text-xs text-muted-foreground">
              {isFr ? 'Catégorie :' : 'Category:'}
            </label>
            <select
              id="dict-category"
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className="min-h-[38px] max-w-full rounded-md border border-border bg-background px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">
                {isFr ? 'Toutes les catégories' : 'All categories'}
              </option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {isFr ? cat.name_fr : cat.name_en}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                {isFr ? 'Réinitialiser' : 'Reset'}
              </Button>
            )}
          </div>

          <p className="text-xs tabular-nums text-muted-foreground">
            {searching
              ? isFr
                ? 'Recherche en cours…'
                : 'Searching…'
              : `${results.length} ${
                  results.length > 1
                    ? isFr
                      ? 'entrées validées'
                      : 'validated entries'
                    : isFr
                      ? 'entrée validée'
                      : 'validated entry'
                }`}
          </p>
        </div>

        {/* Barre alphabétique générée dynamiquement */}
        {alphabetLetters.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-1 border-t border-border pt-3"
            role="navigation"
            aria-label={isFr ? 'Index alphabétique' : 'Alphabetical index'}
          >
            <button
              type="button"
              onClick={() => setSelectedLetter('')}
              className={cn(
                'min-h-[36px] rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer',
                selectedLetter === ''
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              {isFr ? 'Tout' : 'All'}
            </button>
            {alphabetLetters.map((letter) => {
              const folding = selectedLanguage?.search_folding ?? {};
              const isSelected =
                selectedLetter !== '' &&
                foldForSearch(selectedLetter, folding) ===
                  foldForSearch(letter, folding) &&
                selectedLetter === letter;
              return (
                <button
                  key={letter}
                  type="button"
                  onClick={() =>
                    setSelectedLetter((prev) => (prev === letter ? '' : letter))
                  }
                  className={cn(
                    'font-target min-h-[36px] min-w-[36px] rounded-md border px-2 text-sm transition-colors cursor-pointer',
                    isSelected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-foreground hover:bg-muted',
                  )}
                >
                  {letter}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {errorMsg}
        </div>
      )}

      {/* Liste des résultats */}
      {loadingLangs ? (
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-xl border border-border bg-card" />
          <div className="h-24 animate-pulse rounded-xl border border-border bg-card" />
        </div>
      ) : results.length === 0 && !searching ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <BookOpen
            className="mx-auto h-8 w-8 text-muted-foreground"
            aria-hidden="true"
          />
          <h2 className="font-display mt-3 text-lg font-semibold">
            {isFr ? 'Aucune entrée trouvée' : 'No entries found'}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {isFr
              ? 'Essayez une autre orthographe, un autre filtre alphabétique ou vérifiez vos diacritiques.'
              : 'Try another spelling, alphabetical filter, or check tone diacritics.'}
          </p>
          {hasActiveFilters && (
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={resetFilters}
            >
              {isFr ? 'Afficher toutes les entrées' : 'Show all entries'}
            </Button>
          )}
        </div>
      ) : (
        <GridLayout>
          {results.map((entry) => {
            const validatedAudioCount = entry.audio_recordings.filter(
              (a) => a.status === 'validated',
            ).length;
            const firstSense = entry.senses[0];
            const primaryFr = firstSense?.translations.find(
              (tr) => tr.lang_code === 'fr',
            );
            const primaryEn = firstSense?.translations.find(
              (tr) => tr.lang_code === 'en',
            );
            const category = categories.find((c) => c.id === entry.category_id);

            return (
              <Link
                key={entry.id}
                to={`/entry/${entry.id}`}
                className="block rounded-xl border border-border bg-card p-5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-6"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div className="flex flex-wrap items-baseline gap-3">
                    <h2 className="font-target text-2xl font-bold text-foreground">
                      {entry.headword ??
                        (isFr
                          ? 'Mot vocal à transcrire'
                          : 'Voice entry to transcribe')}
                    </h2>
                    {entry.ipa && (
                      <span className="font-target text-sm text-muted-foreground">
                        /{entry.ipa}/
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>{entry.entry_type}</span>
                    {category && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{isFr ? category.name_fr : category.name_en}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {entry.senses.length}{' '}
                      {entry.senses.length > 1
                        ? isFr
                          ? 'sens'
                          : 'senses'
                        : isFr
                          ? 'sens'
                          : 'sense'}
                    </span>
                    {validatedAudioCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-primary">
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="tabular-nums">
                            {validatedAudioCount}
                          </span>
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {(primaryFr || primaryEn) && (
                  <p className="mt-2 text-sm text-foreground">
                    {primaryFr?.text ?? primaryEn?.text}
                    {primaryFr && primaryEn && (
                      <span className="text-muted-foreground">
                        {' '}
                        · {primaryEn.text}
                      </span>
                    )}
                  </p>
                )}
              </Link>
            );
          })}
        </GridLayout>
      )}
    </div>
  );
}
