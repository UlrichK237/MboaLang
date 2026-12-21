import type {SupabaseClient} from '@supabase/supabase-js';
import {
  bulkImportRequestSchema,
  type ColumnMapping,
  type ImportRowValidationResult,
  validateAndPrepareImportRows,
} from '../src/lib/import/bulk';
import {isLanguageStaff, type UserRoleContext} from '../src/lib/lexicon/permissions';
import type {Category, Entry} from '../src/lib/lexicon/types';
import {assertNoExampleDataInProduction} from '../src/lib/lexicon/unicode';

export function canPerformBulkImport(
  roleCtx: UserRoleContext,
  languageId: string,
): boolean {
  return isLanguageStaff(roleCtx, languageId, ['steward']);
}

export interface ExecuteBulkImportParams {
  userClient: SupabaseClient;
  serviceClientFactory: () => SupabaseClient;
  actorId: string;
  roleCtx: UserRoleContext;
  body: unknown;
}

export async function executeBulkImport(params: ExecuteBulkImportParams): Promise<{
  statusCode: number;
  payload: Record<string, unknown>;
}> {
  const parsedReq = bulkImportRequestSchema.safeParse(params.body);
  if (!parsedReq.success) {
    return {
      statusCode: 400,
      payload: {
        error:
          parsedReq.error.issues[0]?.message ??
          'Requête d’import en masse invalide.',
      },
    };
  }

  const reqData = parsedReq.data;

  if (!canPerformBulkImport(params.roleCtx, reqData.language_id)) {
    return {
      statusCode: 403,
      payload: {
        error:
          'Accès refusé : seuls un administrateur ou un responsable (steward) de la langue peuvent importer en masse.',
      },
    };
  }

  const {data: langRow, error: langErr} = await params.userClient
    .from('languages')
    .select('id, search_folding')
    .eq('id', reqData.language_id)
    .maybeSingle();

  if (langErr || !langRow) {
    return {
      statusCode: 404,
      payload: {error: 'Langue introuvable.'},
    };
  }

  const [{data: catRows}, {data: existingRows}] = await Promise.all([
    params.userClient
      .from('categories')
      .select('id, language_id, slug, name_fr, name_en, parent_id')
      .eq('language_id', reqData.language_id),
    params.userClient
      .from('entries')
      .select('id, language_id, headword, headword_folded, status')
      .eq('language_id', reqData.language_id)
      .limit(2000),
  ]);

  const simulation = validateAndPrepareImportRows({
    rawRows: reqData.rows,
    mapping: reqData.mapping as ColumnMapping,
    languageId: reqData.language_id,
    searchFolding: (langRow.search_folding as Record<string, string>) ?? {},
    categories: (catRows as Category[] | null) ?? [],
    existingEntries: ((existingRows ?? []) as Partial<Entry>[]).map((e) => ({
      ...(e as Entry),
      headword: typeof e.headword === 'string' ? e.headword : null,
      needsTranscription: Boolean((e as {needs_transcription?: boolean}).needs_transcription),
      senses: [],
      audio_recordings: [],
      forms: [],
    })),
    targetStatus: reqData.target_status,
    rejectExampleMarkers: true,
    skipDuplicates: reqData.skip_duplicates,
  });

  if (reqData.dry_run) {
    return {
      statusCode: 200,
      payload: {
        dry_run: true,
        imported: 0,
        rejected: simulation.rejectedCount,
        totalRows: simulation.totalRows,
        validCount: simulation.validCount,
        duplicateCount: simulation.duplicateCount,
        rows: simulation.rows.map((r) => ({
          rowNumber: r.rowNumber,
          headword: r.headword,
          status: r.status,
          isDuplicate: r.isDuplicate,
          reason: r.reason,
        })),
      },
    };
  }

  // Exécution réelle : utilisation strictement encadrée de la service_role key
  const service = params.serviceClientFactory();
  const finalReport: Array<Omit<ImportRowValidationResult, 'entryInput'>> = [];
  let importedCount = 0;

  for (const row of simulation.rows) {
    if (row.status !== 'valid' || !row.entryInput) {
      finalReport.push({
        rowNumber: row.rowNumber,
        headword: row.headword,
        status: 'rejected',
        isDuplicate: row.isDuplicate,
        reason: row.reason,
      });
      continue;
    }

    try {
      assertNoExampleDataInProduction(row.entryInput, 'supabase');
      const {data: insertedEntry, error: entryErr} = await service
        .from('entries')
        .insert({
          language_id: row.entryInput.language_id,
          headword: row.entryInput.headword,
          ipa: row.entryInput.ipa ?? null,
          tone_notes: row.entryInput.tone_notes ?? null,
          entry_type: row.entryInput.entry_type,
          category_id: row.entryInput.category_id ?? null,
          variant: row.entryInput.variant ?? null,
          forms: row.entryInput.forms ?? [],
          notes: row.entryInput.notes ?? null,
          source: 'import',
          status: reqData.target_status,
          created_by: params.actorId,
          validated_by:
            reqData.target_status === 'validated' ? params.actorId : null,
        })
        .select('id')
        .single();

      if (entryErr || !insertedEntry) {
        throw new Error(entryErr?.message ?? 'Insertion de l’entrée impossible.');
      }

      for (const sense of row.entryInput.senses) {
        const {data: insertedSense, error: senseErr} = await service
          .from('senses')
          .insert({
            entry_id: insertedEntry.id,
            position: sense.position,
            part_of_speech: sense.part_of_speech ?? null,
            usage_notes: sense.usage_notes ?? null,
          })
          .select('id')
          .single();

        if (senseErr || !insertedSense) {
          throw new Error(senseErr?.message ?? 'Insertion du sens impossible.');
        }

        if (sense.translations.length > 0) {
          const {error: trErr} = await service.from('translations').insert(
            sense.translations.map((tr) => ({
              sense_id: insertedSense.id,
              lang_code: tr.lang_code,
              text: tr.text,
              is_primary: tr.is_primary,
            })),
          );
          if (trErr) {
            throw new Error(trErr.message);
          }
        }

        if (sense.examples && sense.examples.length > 0) {
          const {error: exErr} = await service.from('examples').insert(
            sense.examples.map((ex) => ({
              sense_id: insertedSense.id,
              text_source: ex.text_source,
              text_fr: ex.text_fr,
              text_en: ex.text_en ?? null,
            })),
          );
          if (exErr) {
            throw new Error(exErr.message);
          }
        }
      }

      importedCount += 1;
      finalReport.push({
        rowNumber: row.rowNumber,
        headword: row.headword,
        status: 'valid',
        isDuplicate: row.isDuplicate,
      });
    } catch (err) {
      finalReport.push({
        rowNumber: row.rowNumber,
        headword: row.headword,
        status: 'rejected',
        isDuplicate: row.isDuplicate,
        reason:
          err instanceof Error
            ? err.message
            : 'Erreur lors de l’insertion en base.',
      });
    }
  }

  const rejectedCount = finalReport.filter((r) => r.status === 'rejected').length;

  const {data: batchRow} = await service
    .from('import_batches')
    .insert({
      language_id: reqData.language_id,
      filename: reqData.filename,
      total_rows: simulation.totalRows,
      imported: importedCount,
      rejected: rejectedCount,
      target_status: reqData.target_status,
      report: finalReport,
      created_by: params.actorId,
    })
    .select('id')
    .maybeSingle();

  return {
    statusCode: 201,
    payload: {
      dry_run: false,
      batchId: batchRow?.id ?? null,
      imported: importedCount,
      rejected: rejectedCount,
      totalRows: simulation.totalRows,
      duplicateCount: simulation.duplicateCount,
      rows: finalReport,
    },
  };
}
