import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Play,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {FormLayout} from '@/src/components/layout';
import {Button} from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import {useAuth} from '@/src/hooks/useAuth';
import {useI18n} from '@/src/i18n';
import {
  autoMapColumns,
  buildCsvImportTemplate,
  type ColumnMapping,
  IMPORT_FIELD_SPECS,
  type ImportFieldKey,
  type ImportRowValidationResult,
  type ParsedSpreadsheet,
  parseSpreadsheetFile,
  validateAndPrepareImportRows,
} from '@/src/lib/import/bulk';
import {getLexiconRepository, isSupabaseConfigured} from '@/src/lib/lexicon';
import {isLanguageStaff} from '@/src/lib/lexicon/permissions';
import type {Category, Entry, Language} from '@/src/lib/lexicon/types';

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], {type: mime});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

interface ImportReportState {
  executed: boolean;
  dryRun: boolean;
  batchId: string | null;
  totalRows: number;
  imported: number;
  rejected: number;
  duplicateCount: number;
  rows: Array<Omit<ImportRowValidationResult, 'entryInput'>>;
}

export function BulkImportPage() {
  const {locale} = useI18n();
  const isFr = locale === 'fr';
  const {userId, roleContext, getAccessToken} = useAuth();
  const supabaseReady = isSupabaseConfigured();
  const repo = useMemo(() => getLexiconRepository(), []);

  const [languages, setLanguages] = useState<Language[]>([]);
  const [selectedLanguageId, setSelectedLanguageId] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [existingEntries, setExistingEntries] = useState<Entry[]>([]);

  const [parsedFile, setParsedFile] = useState<ParsedSpreadsheet | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [targetStatus, setTargetStatus] = useState<'pending' | 'validated'>(
    'pending',
  );
  const [skipDuplicates, setSkipDuplicates] = useState(false);

  const [report, setReport] = useState<ImportReportState | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedLanguage = useMemo(
    () => languages.find((l) => l.id === selectedLanguageId),
    [languages, selectedLanguageId],
  );

  const canImportSelectedLanguage = Boolean(
    selectedLanguageId &&
      userId &&
      isLanguageStaff(roleContext, selectedLanguageId, ['steward']),
  );

  useEffect(() => {
    let active = true;
    async function loadLanguages() {
      try {
        const langs = await repo.listLanguages();
        if (!active) return;
        setLanguages(langs);
        if (langs[0]) {
          setSelectedLanguageId(langs[0].id);
        }
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Impossible de charger les langues.',
        );
      }
    }
    void loadLanguages();
    return () => {
      active = false;
    };
  }, [repo]);

  useEffect(() => {
    if (!selectedLanguageId) return;
    let active = true;
    async function loadLanguageContext() {
      try {
        const [cats, existing] = await Promise.all([
          repo.listCategories(selectedLanguageId),
          repo.searchEntries({
            languageId: selectedLanguageId,
            includeNonValidated: true,
          }),
        ]);
        if (!active) return;
        setCategories(cats);
        setExistingEntries(existing);
      } catch {
        // Chargement silencieux pour contexte d'aperçu
      }
    }
    void loadLanguageContext();
    return () => {
      active = false;
    };
  }, [repo, selectedLanguageId]);

  const handleDownloadTemplate = () => {
    const csv = buildCsvImportTemplate();
    downloadTextFile(
      'mboalang-modele-import.csv',
      csv,
      'text/csv;charset=utf-8',
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setReport(null);
    setBusy(true);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        throw new Error(
          'Le fichier ne contient aucune ligne exploitable avec en-têtes.',
        );
      }
      setParsedFile(parsed);
      setMapping(autoMapColumns(parsed.headers));
    } catch (err) {
      setParsedFile(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Lecture du fichier impossible.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleMappingChange = (field: ImportFieldKey, headerName: string) => {
    setMapping((prev) => ({
      ...prev,
      [field]: headerName || undefined,
    }));
    setReport(null);
  };

  const runDryRun = async () => {
    if (!parsedFile || !selectedLanguageId) return;
    setBusy(true);
    setErrorMsg(null);

    try {
      if (supabaseReady) {
        const token = await getAccessToken();
        if (!token) {
          throw new Error('Connexion requise pour lancer la simulation.');
        }
        const res = await fetch('/api/import', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            language_id: selectedLanguageId,
            filename: parsedFile.filename,
            target_status: targetStatus,
            dry_run: true,
            skip_duplicates: skipDuplicates,
            mapping,
            rows: parsedFile.rows,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          totalRows?: number;
          validCount?: number;
          rejected?: number;
          duplicateCount?: number;
          rows?: Array<Omit<ImportRowValidationResult, 'entryInput'>>;
        };
        if (!res.ok) {
          throw new Error(data.error ?? 'Échec de la simulation.');
        }
        setReport({
          executed: false,
          dryRun: true,
          batchId: null,
          totalRows: data.totalRows ?? 0,
          imported: data.validCount ?? 0,
          rejected: data.rejected ?? 0,
          duplicateCount: data.duplicateCount ?? 0,
          rows: data.rows ?? [],
        });
      } else {
        const summary = validateAndPrepareImportRows({
          rawRows: parsedFile.rows,
          mapping,
          languageId: selectedLanguageId,
          searchFolding: selectedLanguage?.search_folding ?? {},
          categories,
          existingEntries,
          targetStatus,
          rejectExampleMarkers: false,
          skipDuplicates,
        });
        setReport({
          executed: false,
          dryRun: true,
          batchId: null,
          totalRows: summary.totalRows,
          imported: summary.validCount,
          rejected: summary.rejectedCount,
          duplicateCount: summary.duplicateCount,
          rows: summary.rows.map((r) => ({
            rowNumber: r.rowNumber,
            headword: r.headword,
            status: r.status,
            isDuplicate: r.isDuplicate,
            reason: r.reason,
          })),
        });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la simulation.',
      );
    } finally {
      setBusy(false);
    }
  };

  const executeRealImport = async () => {
    if (!parsedFile || !selectedLanguageId) return;
    setBusy(true);
    setErrorMsg(null);

    try {
      if (supabaseReady) {
        const token = await getAccessToken();
        if (!token) {
          throw new Error('Authentification requise pour lancer l’import.');
        }
        const res = await fetch('/api/import', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            language_id: selectedLanguageId,
            filename: parsedFile.filename,
            target_status: targetStatus,
            dry_run: false,
            skip_duplicates: skipDuplicates,
            mapping,
            rows: parsedFile.rows,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          batchId?: string | null;
          totalRows?: number;
          imported?: number;
          rejected?: number;
          duplicateCount?: number;
          rows?: Array<Omit<ImportRowValidationResult, 'entryInput'>>;
        };
        if (!res.ok) {
          throw new Error(data.error ?? 'Échec de l’import en masse.');
        }
        setReport({
          executed: true,
          dryRun: false,
          batchId: data.batchId ?? null,
          totalRows: data.totalRows ?? 0,
          imported: data.imported ?? 0,
          rejected: data.rejected ?? 0,
          duplicateCount: data.duplicateCount ?? 0,
          rows: data.rows ?? [],
        });
      } else {
        const summary = validateAndPrepareImportRows({
          rawRows: parsedFile.rows,
          mapping,
          languageId: selectedLanguageId,
          searchFolding: selectedLanguage?.search_folding ?? {},
          categories,
          existingEntries,
          targetStatus,
          rejectExampleMarkers: false,
          skipDuplicates,
        });

        let imported = 0;
        const rowsOut: Array<Omit<ImportRowValidationResult, 'entryInput'>> =
          [];

        for (const row of summary.rows) {
          if (row.status !== 'valid' || !row.entryInput) {
            rowsOut.push({
              rowNumber: row.rowNumber,
              headword: row.headword,
              status: 'rejected',
              isDuplicate: row.isDuplicate,
              reason: row.reason,
            });
            continue;
          }
          try {
            await repo.createEntry(row.entryInput);
            imported += 1;
            rowsOut.push({
              rowNumber: row.rowNumber,
              headword: row.headword,
              status: 'valid',
              isDuplicate: row.isDuplicate,
            });
          } catch (err) {
            rowsOut.push({
              rowNumber: row.rowNumber,
              headword: row.headword,
              status: 'rejected',
              isDuplicate: row.isDuplicate,
              reason:
                err instanceof Error ? err.message : 'Échec création locale.',
            });
          }
        }

        const refreshed = await repo.searchEntries({
          languageId: selectedLanguageId,
          includeNonValidated: true,
        });
        setExistingEntries(refreshed);

        setReport({
          executed: true,
          dryRun: false,
          batchId: `preview-batch-${Date.now()}`,
          totalRows: summary.totalRows,
          imported,
          rejected: rowsOut.filter((r) => r.status === 'rejected').length,
          duplicateCount: summary.duplicateCount,
          rows: rowsOut,
        });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de l’import.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadErrorReport = () => {
    if (!report) return;
    const rejectedRows = report.rows.filter((r) => r.status === 'rejected');
    if (rejectedRows.length === 0) return;

    const lines = [
      'ligne,lemme,raison',
      ...rejectedRows.map((r) => {
        const cleanReason = (r.reason ?? '').replace(/"/g, '""');
        const cleanHead = r.headword.replace(/"/g, '""');
        return `${r.rowNumber},"${cleanHead}","${cleanReason}"`;
      }),
    ];
    downloadTextFile(
      `mboalang-erreurs-import-${Date.now()}.csv`,
      '\uFEFF' + lines.join('\r\n'),
      'text/csv;charset=utf-8',
    );
  };

  const previewSlice = parsedFile ? parsedFile.rows.slice(0, 5) : [];

  return (
    <div className="w-full space-y-8">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-medium text-muted-foreground">
          {isFr ? 'Administration' : 'Administration'}
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {isFr
            ? 'Import en masse CSV et Excel (.xlsx)'
            : 'Bulk CSV and Excel (.xlsx) import'}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          {isFr
            ? 'Importez vos listes de mots avec vérification automatique, simulation préalable et suivi ligne par ligne.'
            : 'Import your word lists with automatic checks, simulation preview, and line-by-line error reporting.'}
        </p>
      </div>

      {!canImportSelectedLanguage && (
        <div
          role="status"
          className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300"
              aria-hidden="true"
            />
            <div>
              <p className="font-medium text-foreground">
                {isFr
                  ? 'Rôle Administrateur ou Responsable requis'
                  : 'Admin or Language Steward role required'}
              </p>
              <p className="mt-1 text-muted-foreground">
                {supabaseReady
                  ? isFr
                    ? 'Connectez-vous avec un compte administrateur ou responsable de cette langue pour exécuter un import.'
                    : 'Sign in with an admin or language steward account to run bulk imports.'
                  : isFr
                    ? 'En mode aperçu local, choisissez le rôle « admin » sur la page Connexion pour tester l’import en masse.'
                    : 'In local preview mode, select the "admin" role on the Sign in page to test bulk import.'}
              </p>
            </div>
          </div>
          <Link to="/connexion">
            <Button variant="outline" size="sm">
              {isFr ? 'Gérer ma session' : 'Manage session'}
            </Button>
          </Link>
        </div>
      )}

      <FormLayout
        mainMaxWidth="2xl"
        aside={
          <Card className="bg-muted/25">
            <CardHeader>
              <CardTitle className="font-display text-lg">
                {isFr ? 'Préparer son fichier' : 'Preparing your file'}
              </CardTitle>
              <CardDescription>
                {isFr
                  ? 'Bonnes pratiques avant import.'
                  : 'Checklist before importing.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
              <p>
                {isFr
                  ? 'Chaque ligne doit contenir au minimum le mot dans la langue et sa traduction en français.'
                  : 'Each row must include at least the word in the language and its French translation.'}
              </p>
              <p>
                {isFr
                  ? 'Lancez toujours une simulation à blanc pour repérer les lignes incomplètes ou les doublons potentiels avant d’enregistrer.'
                  : 'Always run a dry-run preview first to spot incomplete rows or potential duplicates before saving.'}
              </p>
              <div className="space-y-2 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={handleDownloadTemplate}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isFr ? 'Télécharger le modèle CSV' : 'Download CSV template'}
                  </span>
                </Button>
                <Link
                  to="/moderation"
                  className="block text-xs font-medium text-primary underline-offset-4 hover:underline"
                >
                  {isFr ? 'Ouvrir la modération' : 'Open moderation queue'}
                </Link>
              </div>
            </CardContent>
          </Card>
        }
      >
        <div className="space-y-6">
          {/* Étape 1 : Langue, modèle et fichier */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">
            {isFr
              ? '1. Langue cible, modèle et fichier'
              : '1. Target language, template & file'}
          </CardTitle>
          <CardDescription>
            {isFr
              ? 'Téléchargez le modèle prêt pour Excel (compatible avec les lettres spéciales ɛ, ɔ, ŋ) ou chargez directement votre fichier .csv / .xlsx.'
              : 'Download the Excel-ready template (supports special letters ɛ, ɔ, ŋ) or upload your .csv / .xlsx spreadsheet directly.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="import-lang"
                className="mb-1.5 block text-xs font-medium text-muted-foreground"
              >
                {isFr ? 'Langue cible' : 'Target language'}
              </label>
              <select
                id="import-lang"
                value={selectedLanguageId}
                onChange={(e) => {
                  setSelectedLanguageId(e.target.value);
                  setReport(null);
                }}
                className="min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {languages.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.name} ({lang.native_name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="import-status"
                className="mb-1.5 block text-xs font-medium text-muted-foreground"
              >
                {isFr ? 'Statut d’importation des entrées' : 'Target entry status'}
              </label>
              <select
                id="import-status"
                value={targetStatus}
                onChange={(e) =>
                  setTargetStatus(e.target.value as 'pending' | 'validated')
                }
                className="min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="pending">
                  {isFr ? 'En attente de validation' : 'Awaiting review'}
                </option>
                <option value="validated">
                  {isFr ? 'Publié' : 'Published'}
                </option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/35 p-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                {isFr ? 'Modèle de feuille CSV' : 'CSV template'}
              </p>
              <p className="text-xs text-muted-foreground">
                {isFr
                  ? 'Contient une ligne d’exemple à remplacer par vos données réelles avant l’import.'
                  : 'Includes an example row to replace with real linguistic data before importing.'}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadTemplate}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>
                {isFr ? 'Télécharger le modèle CSV' : 'Download CSV template'}
              </span>
            </Button>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="import-file"
              className="block text-xs font-medium text-muted-foreground"
            >
              {isFr ? 'Fichier source (.csv ou .xlsx)' : 'Source file (.csv or .xlsx)'}
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="import-file"
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                <span>
                  {parsedFile
                    ? parsedFile.filename
                    : isFr
                      ? 'Choisir un fichier .csv ou .xlsx'
                      : 'Choose a .csv or .xlsx file'}
                </span>
                <input
                  id="import-file"
                  type="file"
                  accept=".csv,.tsv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={(e) => void handleFileChange(e)}
                  className="sr-only"
                />
              </label>

              {parsedFile && (
                <p className="text-xs tabular-nums text-muted-foreground">
                  {parsedFile.rows.length}{' '}
                  {parsedFile.rows.length > 1
                    ? isFr
                      ? 'lignes détectées'
                      : 'rows detected'
                    : isFr
                      ? 'ligne détectée'
                      : 'row detected'}
                  {' · '}
                  {parsedFile.headers.length}{' '}
                  {isFr ? 'colonnes' : 'columns'}
                </p>
              )}
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={skipDuplicates}
              onChange={(e) => {
                setSkipDuplicates(e.target.checked);
                setReport(null);
              }}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            <span>
              {isFr
                ? 'Rejeter automatiquement les doublons potentiels (lemme plié identique dans la langue ou le fichier)'
                : 'Automatically skip potential duplicates (matching folded headword)'}
            </span>
          </label>
        </CardContent>
      </Card>

      {/* Étape 2 : Mappage des colonnes et prévisualisation */}
      {parsedFile && (
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr
                ? '2. Mappage des colonnes et aperçu'
                : '2. Column mapping & preview'}
            </CardTitle>
            <CardDescription>
              {isFr
                ? 'Vérifiez l’association entre les colonnes de votre fichier et les champs MboaLang.'
                : 'Verify how your spreadsheet columns map to MboaLang lexical fields.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {IMPORT_FIELD_SPECS.map((spec) => (
                <div key={spec.key} className="min-w-0 space-y-1">
                  <label
                    htmlFor={`map-${spec.key}`}
                    className="block text-xs font-medium text-muted-foreground"
                  >
                    {isFr ? spec.labelFr : spec.labelEn}
                  </label>
                  <select
                    id={`map-${spec.key}`}
                    value={mapping[spec.key] ?? ''}
                    onChange={(e) =>
                      handleMappingChange(spec.key, e.target.value)
                    }
                    className="min-h-[40px] w-full min-w-0 rounded-md border border-border bg-background px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">
                      {isFr ? '— Non mappé —' : '— Unmapped —'}
                    </option>
                    {parsedFile.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            {previewSlice.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {isFr
                    ? `Aperçu des ${previewSlice.length} premières lignes`
                    : `Preview of first ${previewSlice.length} rows`}
                </p>
                <div className="overflow-x-auto border-t border-border pt-2">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Lemme</th>
                        <th className="px-3 py-2">API</th>
                        <th className="px-3 py-2">Cat. gram.</th>
                        <th className="px-3 py-2">Traduction FR</th>
                        <th className="px-3 py-2">Exemple</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {previewSlice.map((row, i) => (
                        <tr key={i} className="bg-background">
                          <td className="px-3 py-2 tabular-nums text-muted-foreground">
                            {i + 2}
                          </td>
                          <td className="font-target px-3 py-2 text-sm font-medium text-foreground">
                            {(mapping.headword && row[mapping.headword]) || '—'}
                          </td>
                          <td className="font-target px-3 py-2 text-muted-foreground">
                            {(mapping.ipa && row[mapping.ipa]) || '—'}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {(mapping.part_of_speech &&
                              row[mapping.part_of_speech]) ||
                              '—'}
                          </td>
                          <td className="px-3 py-2 text-foreground">
                            {(mapping.translation_fr &&
                              row[mapping.translation_fr]) ||
                              '—'}
                          </td>
                          <td className="font-target px-3 py-2 text-muted-foreground">
                            {(mapping.example_source &&
                              row[mapping.example_source]) ||
                              '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                disabled={busy || !canImportSelectedLanguage}
                onClick={() => void runDryRun()}
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isFr ? 'Simuler l’import' : 'Preview import'}
                </span>
              </Button>

              <Button
                type="button"
                disabled={busy || !canImportSelectedLanguage}
                onClick={() => void executeRealImport()}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>
                  {busy
                    ? isFr
                      ? 'Traitement en cours…'
                      : 'Processing…'
                    : isFr
                      ? 'Lancer l’import'
                      : 'Execute import'}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {errorMsg}
        </div>
      )}

      {/* Étape 3 : Rapport ligne par ligne */}
      {report && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="font-display text-xl">
                  {report.dryRun
                    ? isFr
                      ? 'Résultat de la simulation à blanc'
                      : 'Dry-run simulation result'
                    : isFr
                      ? 'Rapport d’importation exécuté'
                      : 'Executed import report'}
                </CardTitle>
                <CardDescription>
                  {report.dryRun
                    ? isFr
                      ? 'Aucune écriture n’a encore été effectuée en base.'
                      : 'No rows have been written to the database yet.'
                    : isFr
                      ? `Lot journalisé${report.batchId ? ` (${report.batchId})` : ''} · statut cible : ${targetStatus}`
                      : `Batch logged${report.batchId ? ` (${report.batchId})` : ''} · target status: ${targetStatus}`}
                </CardDescription>
              </div>

              {report.rejected > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadErrorReport}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isFr
                      ? 'Télécharger les erreurs (.csv)'
                      : 'Download error report (.csv)'}
                  </span>
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4 border-b border-border pb-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">
                  {isFr ? 'Total analysé' : 'Total rows'}
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {report.totalRows}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {report.dryRun
                    ? isFr
                      ? 'Prêtes à importer'
                      : 'Ready to import'
                    : isFr
                      ? 'Importées'
                      : 'Imported'}
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-primary">
                  {report.imported}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {isFr ? 'Rejetées' : 'Rejected'}
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-destructive">
                  {report.rejected}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {isFr ? 'Doublons signalés' : 'Flagged duplicates'}
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {report.duplicateCount}
                </p>
              </div>
            </div>

            <div className="max-h-96 overflow-auto border-t border-border pt-2">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-border bg-card text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">{isFr ? 'Ligne' : 'Row'}</th>
                    <th className="px-3 py-2">{isFr ? 'Lemme' : 'Headword'}</th>
                    <th className="px-3 py-2">{isFr ? 'État' : 'State'}</th>
                    <th className="px-3 py-2">{isFr ? 'Détail' : 'Details'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {report.rows.map((r) => (
                    <tr key={r.rowNumber} className="bg-background">
                      <td className="px-3 py-2 tabular-nums text-muted-foreground">
                        {r.rowNumber}
                      </td>
                      <td className="font-target px-3 py-2 text-sm text-foreground">
                        {r.headword}
                      </td>
                      <td className="px-3 py-2">
                        {r.status === 'valid' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-primary">
                            <CheckCircle2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>
                              {report.dryRun
                                ? isFr
                                  ? 'Valide'
                                  : 'Valid'
                                : isFr
                                  ? 'Importée'
                                  : 'Imported'}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-destructive">
                            <AlertTriangle
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>{isFr ? 'Rejetée' : 'Rejected'}</span>
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {r.reason ??
                          (r.isDuplicate
                            ? isFr
                              ? 'Doublon potentiel signalé'
                              : 'Potential duplicate flagged'
                            : '—')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
        </div>
      </FormLayout>
    </div>
  );
}
