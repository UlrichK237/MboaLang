import type {SupabaseClient} from '@supabase/supabase-js';
import {describe, expect, it, vi} from 'vitest';
import {canPerformBulkImport, executeBulkImport} from '@/server/import';
import {
  autoMapColumns,
  buildCsvImportTemplate,
  parseCsvText,
  validateAndPrepareImportRows,
} from '@/src/lib/import/bulk';
import type {Entry} from '@/src/lib/lexicon/types';

function makeMockSupabase(options?: {
  categories?: Array<{id: string; slug: string}>;
  existingEntries?: Array<{id: string; headword: string; headword_folded: string}>;
}) {
  const inserts: Array<{table: string; payload: unknown}> = [];
  let seq = 0;

  const client = {
    from(table: string) {
      return {
        select() {
          return {
            eq() {
              return {
                maybeSingle: async () =>
                  table === 'languages'
                    ? {data: {id: 'lang-1', search_folding: {'ɛ': 'e'}}, error: null}
                    : {data: null, error: null},
                limit: async () => ({
                  data: options?.existingEntries ?? [],
                  error: null,
                }),
                then(resolve: (val: {data: unknown; error: null}) => void) {
                  if (table === 'categories') {
                    resolve({data: options?.categories ?? [], error: null});
                  } else {
                    resolve({data: [], error: null});
                  }
                },
              };
            },
          };
        },
        insert(payload: unknown) {
          inserts.push({table, payload});
          const id = `${table}-${++seq}`;
          return {
            select() {
              return {
                single: async () => ({data: {id}, error: null}),
                maybeSingle: async () => ({data: {id}, error: null}),
              };
            },
            then(resolve: (val: {error: null}) => void) {
              resolve({error: null});
            },
          };
        },
      };
    },
  };

  return {
    client: client as unknown as SupabaseClient,
    inserts,
  };
}

describe('M5 · Import en masse CSV/XLSX', () => {
  it('parses UTF-8 BOM semicolon CSV and normalizes to NFC', () => {
    const csv =
      '\uFEFFlemme;traduction_fr;api\r\n' +
      `"e\u0301l\u0254";"sens ; multiple";"e.l\u0254"`;

    const parsed = parseCsvText(csv);
    expect(parsed.headers).toEqual(['lemme', 'traduction_fr', 'api']);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]?.lemme).toBe('élɔ');
    expect(parsed.rows[0]?.traduction_fr).toBe('sens ; multiple');

    const mapping = autoMapColumns(parsed.headers);
    expect(mapping.headword).toBe('lemme');
    expect(mapping.translation_fr).toBe('traduction_fr');
    expect(mapping.ipa).toBe('api');
  });

  it('builds a UTF-8 BOM CSV template containing only [EXEMPLE] data', () => {
    const tpl = buildCsvImportTemplate();
    expect(tpl.startsWith('\uFEFFheadword,')).toBe(true);
    expect(tpl).toContain('[EXEMPLE] mot-1');
  });

  it('validates rows, rejects [EXEMPLE] when enabled, parses forms shorthand, and flags duplicates', () => {
    const existing: Entry[] = [
      {
        id: 'ex-1',
        language_id: 'lang-1',
        headword: 'ɛlɔ',
        headword_folded: 'elo',
        needsTranscription: false,
        ipa: null,
        tone_notes: null,
        entry_type: 'word',
        category_id: null,
        variant: null,
        forms: [],
        notes: null,
        source: 'cahier',
        status: 'validated',
        created_by: 'u1',
        validated_by: 'u1',
        senses: [],
        audio_recordings: [],
        created_at: '2026-12-10T00:00:00.000Z',
        updated_at: '2026-12-10T00:00:00.000Z',
      },
    ];

    const summary = validateAndPrepareImportRows({
      rawRows: [
        {
          headword: '[EXEMPLE] interdit',
          translation_fr: 'test',
          forms_json: '',
        },
        {
          headword: 'elo',
          translation_fr: 'doublon potentiel',
          forms_json: 'pluriel:elos',
        },
        {
          headword: 'mot-incomplet',
          translation_fr: '',
          forms_json: '',
        },
      ],
      mapping: {
        headword: 'headword',
        translation_fr: 'translation_fr',
        forms_json: 'forms_json',
      },
      languageId: 'lang-1',
      searchFolding: {'ɛ': 'e'},
      existingEntries: existing,
      targetStatus: 'pending',
      rejectExampleMarkers: true,
      skipDuplicates: false,
    });

    expect(summary.totalRows).toBe(3);
    expect(summary.validCount).toBe(1);
    expect(summary.rejectedCount).toBe(2);
    expect(summary.duplicateCount).toBe(1);
    expect(summary.rows[0]?.status).toBe('rejected');
    expect(summary.rows[0]?.reason).toContain('[EXEMPLE]');
    expect(summary.rows[1]?.status).toBe('valid');
    expect(summary.rows[1]?.isDuplicate).toBe(true);
    expect(summary.rows[1]?.entryInput?.forms).toEqual([
      {label: 'pluriel', form: 'elos'},
    ]);
    expect(summary.rows[2]?.status).toBe('rejected');
  });

  it('enforces admin/steward RBAC and dry-run vs real execution with import_batches audit', async () => {
    expect(
      canPerformBulkImport(
        {userId: 'u-mod', globalRole: 'moderator', memberships: []},
        'lang-1',
      ),
    ).toBe(false);
    expect(
      canPerformBulkImport(
        {
          userId: 'u-stew',
          globalRole: 'contributor',
          memberships: [{language_id: 'lang-1', role: 'steward'}],
        },
        'lang-1',
      ),
    ).toBe(true);

    const userDb = makeMockSupabase();
    const serviceDb = makeMockSupabase();
    const serviceFactory = vi.fn(() => serviceDb.client);

    // 1. Forbidden for contributor
    const denied = await executeBulkImport({
      userClient: userDb.client,
      serviceClientFactory: serviceFactory,
      actorId: 'u-contrib',
      roleCtx: {userId: 'u-contrib', globalRole: 'contributor', memberships: []},
      body: {
        language_id: 'lang-1',
        filename: 'test.csv',
        target_status: 'pending',
        dry_run: true,
        mapping: {headword: 'headword', translation_fr: 'translation_fr'},
        rows: [{headword: 'alpha', translation_fr: 'beta'}],
      },
    });
    expect(denied.statusCode).toBe(403);
    expect(serviceFactory).not.toHaveBeenCalled();

    // 2. Dry-run succeeds without touching service_role
    const dryRes = await executeBulkImport({
      userClient: userDb.client,
      serviceClientFactory: serviceFactory,
      actorId: 'u-admin',
      roleCtx: {userId: 'u-admin', globalRole: 'admin', memberships: []},
      body: {
        language_id: 'lang-1',
        filename: 'lot.csv',
        target_status: 'validated',
        dry_run: true,
        mapping: {headword: 'headword', translation_fr: 'translation_fr'},
        rows: [
          {headword: '[EXEMPLE] factice', translation_fr: 'faux'},
          {headword: 'alpha', translation_fr: 'traduction réelle'},
        ],
      },
    });
    expect(dryRes.statusCode).toBe(200);
    expect(dryRes.payload.validCount).toBe(1);
    expect(dryRes.payload.rejected).toBe(1);
    expect(serviceFactory).not.toHaveBeenCalled();

    // 3. Real execution writes valid rows + logs import_batches
    const realRes = await executeBulkImport({
      userClient: userDb.client,
      serviceClientFactory: serviceFactory,
      actorId: 'u-admin',
      roleCtx: {userId: 'u-admin', globalRole: 'admin', memberships: []},
      body: {
        language_id: 'lang-1',
        filename: 'lot.csv',
        target_status: 'validated',
        dry_run: false,
        mapping: {headword: 'headword', translation_fr: 'translation_fr'},
        rows: [
          {headword: '[EXEMPLE] factice', translation_fr: 'faux'},
          {headword: 'alpha', translation_fr: 'traduction réelle'},
        ],
      },
    });
    expect(realRes.statusCode).toBe(201);
    expect(serviceFactory).toHaveBeenCalledTimes(1);
    expect(realRes.payload.imported).toBe(1);
    expect(realRes.payload.rejected).toBe(1);
    expect(
      serviceDb.inserts.some((item) => item.table === 'import_batches'),
    ).toBe(true);
  });
});
