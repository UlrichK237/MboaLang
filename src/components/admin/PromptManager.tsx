import {
  CheckCircle2,
  Download,
  ListChecks,
  Trash2,
  Upload,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {Button} from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import {
  buildPromptCsvHeaderTemplate,
  parseAndValidatePromptsCsv,
  type ParsedPromptCsvSummary,
} from '@/src/lib/import/prompts';
import type {LexiconRepository} from '@/src/lib/lexicon/repository';
import {
  buildPromptsCsvExport,
  UNASSIGNED_THEME_ID,
} from '@/src/lib/lexicon/say-it-progress';
import type {
  Category,
  Language,
  LanguagePrompt,
} from '@/src/lib/lexicon/types';

interface PromptManagerProps {
  repo: LexiconRepository;
  language: Language;
  onClose?: () => void;
}

export function PromptManager({repo, language, onClose}: PromptManagerProps) {
  const [prompts, setPrompts] = useState<LanguagePrompt[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [answerCounts, setAnswerCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [selectedFilename, setSelectedFilename] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedPromptCsvSummary | null>(null);
  const [importing, setImporting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [promptRows, catRows, countsMap] = await Promise.all([
        repo.listLanguagePrompts(language.id),
        repo.listCategories(language.id),
        repo.listPromptAnswerCounts(language.id).catch(() => ({})),
      ]);
      setPrompts(promptRows);
      setCategories(catRows);
      setAnswerCounts(countsMap);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les invites vocales.',
      );
    } finally {
      setLoading(false);
    }
  }, [repo, language.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const triggerDownload = (csv: string, filename: string) => {
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadTemplate = () => {
    triggerDownload(
      buildPromptCsvHeaderTemplate(),
      `invites-${language.code}.csv`,
    );
  };

  const handleExportCsv = () => {
    const csv = buildPromptsCsvExport(prompts, categories);
    triggerDownload(csv, `invites-${language.code}-export.csv`);
  };

  const handleCsvFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setError(null);
    setFeedback(null);
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const rawText = await file.text();
      const maxExistingPos = prompts.reduce(
        (max, item) => (item.position > max ? item.position : max),
        0,
      );
      const summary = parseAndValidatePromptsCsv({
        rawCsv: rawText,
        languageId: language.id,
        categories,
        rejectExampleMarkers: repo.mode === 'supabase',
        startPosition: maxExistingPos + 1,
      });

      setSelectedFilename(file.name);
      setPreview(summary);
      if (summary.totalRows === 0) {
        setError('Le fichier CSV ne contient aucune invite à importer.');
      }
    } catch (err) {
      setPreview(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de lire ce fichier CSV.',
      );
    }
  };

  const handleImportConfirm = async () => {
    if (!preview || preview.validRows.length === 0) return;
    setError(null);
    setFeedback(null);
    setImporting(true);
    try {
      const inserted = await repo.importLanguagePrompts(
        language.id,
        preview.validRows,
      );
      setPrompts((prev) =>
        [...prev, ...inserted].sort((a, b) => a.position - b.position),
      );
      setFeedback(
        `${inserted.length} invite(s) importée(s) depuis « ${selectedFilename ?? 'CSV'} ».`,
      );
      setPreview(null);
      setSelectedFilename(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Échec de l’importation des invites.',
      );
    } finally {
      setImporting(false);
    }
  };

  const handleDeletePrompt = async (promptId: string) => {
    setError(null);
    setFeedback(null);
    setDeletingId(promptId);
    try {
      await repo.deleteLanguagePrompt(promptId);
      setPrompts((prev) => prev.filter((p) => p.id !== promptId));
      setFeedback('Invite supprimée.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de supprimer cette invite.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  const categoryNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name_fr])),
    [categories],
  );

  const themeStats = useMemo(() => {
    const grouped = new Map<
      string,
      {id: string; name: string; promptCount: number; answerCount: number}
    >();

    for (const prompt of prompts) {
      const key = prompt.category_id ?? UNASSIGNED_THEME_ID;
      const name = prompt.category_id
        ? (categoryNameById.get(prompt.category_id) ?? 'Autres mots')
        : 'Autres mots';
      const existing = grouped.get(key) ?? {
        id: key,
        name,
        promptCount: 0,
        answerCount: 0,
      };
      existing.promptCount += 1;
      existing.answerCount += answerCounts[prompt.id] ?? 0;
      grouped.set(key, existing);
    }

    return Array.from(grouped.values()).sort((a, b) => {
      if (a.id === UNASSIGNED_THEME_ID && b.id !== UNASSIGNED_THEME_ID) return 1;
      if (b.id === UNASSIGNED_THEME_ID && a.id !== UNASSIGNED_THEME_ID) return -1;
      return a.name.localeCompare(b.name, 'fr');
    });
  }, [prompts, categoryNameById, answerCounts]);

  const totalAnswers = useMemo(
    () =>
      prompts.reduce((sum, prompt) => sum + (answerCounts[prompt.id] ?? 0), 0),
    [prompts, answerCounts],
  );

  return (
    <Card data-testid="prompt-manager">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListChecks className="h-5 w-5 text-primary" aria-hidden="true" />
            <div>
              <CardTitle className="font-display text-xl">
                Invites vocales « {language.name} »
              </CardTitle>
              <CardDescription>
                Importez par CSV les mots ou phrases en français que les locuteurs pourront dire à voix haute sur la page Dis-le.
              </CardDescription>
            </div>
          </div>
          {onClose && (
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Fermer
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="space-y-3 rounded-lg bg-muted/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Colonnes CSV attendues : <strong>text_fr</strong> (obligatoire),{' '}
              <strong>text_en</strong>, <strong>category_slug</strong>,{' '}
              <strong>position</strong>. Aucune invite n’est ajoutée automatiquement.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-[40px]"
                onClick={handleDownloadTemplate}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Télécharger l’en-tête CSV</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="prompt-export-csv-btn"
                className="min-h-[40px]"
                disabled={prompts.length === 0}
                onClick={handleExportCsv}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Exporter CSV</span>
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted">
              <Upload className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Choisir un fichier CSV</span>
              <input
                type="file"
                accept=".csv,text/csv,.tsv"
                data-testid="prompt-csv-file-input"
                onChange={(e) => void handleCsvFileSelected(e)}
                className="sr-only"
              />
            </label>
            {selectedFilename && (
              <span className="text-xs font-medium text-muted-foreground">
                {selectedFilename}
              </span>
            )}
          </div>

          {preview && preview.totalRows > 0 && (
            <div className="space-y-3 border-t border-border pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p className="font-medium text-foreground">
                  {preview.validCount} invite(s) prête(s) ·{' '}
                  {preview.rejectedCount} ligne(s) ignorée(s)
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPreview(null);
                      setSelectedFilename(null);
                    }}
                  >
                    Annuler
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    data-testid="prompt-import-submit"
                    disabled={importing || preview.validCount === 0}
                    onClick={() => void handleImportConfirm()}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {importing
                        ? 'Importation…'
                        : `Importer (${preview.validCount})`}
                    </span>
                  </Button>
                </div>
              </div>

              {preview.rejectedCount > 0 && (
                <ul className="space-y-1 text-xs text-destructive">
                  {preview.rows
                    .filter((r) => r.status === 'rejected')
                    .slice(0, 5)
                    .map((r) => (
                      <li key={r.rowNumber}>
                        Ligne {r.rowNumber} : {r.reason}
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {error && (
          <p className="text-sm font-medium text-destructive" role="alert">
            {error}
          </p>
        )}
        {feedback && (
          <p className="text-sm font-medium text-primary" role="status">
            {feedback}
          </p>
        )}

        {!loading && themeStats.length > 0 && (
          <div className="space-y-2" data-testid="prompt-theme-stats">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                Répartition par thème
              </h3>
              <span className="text-xs tabular-nums text-muted-foreground">
                {totalAnswers} réponse(s) au total
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {themeStats.map((stat) => (
                <div
                  key={stat.id}
                  data-testid={`prompt-theme-stat-${stat.id}`}
                  className="rounded-lg border border-border bg-background px-3.5 py-2.5"
                >
                  <p className="truncate text-sm font-medium text-foreground">
                    {stat.name}
                  </p>
                  <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                    {stat.promptCount} invite(s) · {stat.answerCount} réponse(s)
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            Invites enregistrées ({prompts.length})
          </h3>
          <Link
            to="/dis-le"
            className="text-xs font-medium text-primary underline underline-offset-4 hover:opacity-80"
          >
            Ouvrir la page Dis-le
          </Link>
        </div>

        {loading ? (
          <div className="h-20 animate-pulse rounded-lg bg-muted/30" />
        ) : prompts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucune invite importée pour cette langue pour le moment.
          </p>
        ) : (
          <ul
            data-testid="prompt-list"
            className="max-h-80 divide-y divide-border overflow-y-auto border-t border-border"
          >
            {prompts.map((prompt) => {
              const count = answerCounts[prompt.id] ?? 0;
              return (
                <li
                  key={prompt.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-medium text-foreground">
                      <span className="mr-2 text-xs tabular-nums text-muted-foreground">
                        #{prompt.position}
                      </span>
                      {prompt.text_fr}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {prompt.text_en && <span>EN : {prompt.text_en}</span>}
                      {prompt.category_id &&
                        categoryNameById.get(prompt.category_id) && (
                          <span>
                            · {categoryNameById.get(prompt.category_id)}
                          </span>
                        )}
                      <span className="tabular-nums">
                        · {count} réponse(s)
                      </span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Supprimer l’invite ${prompt.text_fr}`}
                    disabled={deletingId === prompt.id}
                    onClick={() => void handleDeletePrompt(prompt.id)}
                  >
                    <Trash2
                      className="h-3.5 w-3.5 text-destructive"
                      aria-hidden="true"
                    />
                    <span>Supprimer</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
