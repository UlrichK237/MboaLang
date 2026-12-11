import {describe, expect, it} from 'vitest';
import {en} from '@/src/i18n/en';
import {fr} from '@/src/i18n/fr';
import {
  autoMapColumns,
  parseCsvText,
  validateAndPrepareImportRows,
} from '@/src/lib/import/bulk';
import {exportEntriesToCSV} from '@/src/lib/lexicon/export';
import {LocalPreviewRepository} from '@/src/lib/lexicon/local-preview-repository';

describe('M7 · Audit V1 & parcours bout en bout', () => {
  it('contains zero hardcoded target language names in i18n or preview seed data', async () => {
    const repo = new LocalPreviewRepository();
    const langs = await repo.listLanguages();
    const entries = await repo.searchEntries({
      languageId: langs[0]!.id,
      includeNonValidated: true,
    });

    const serialized = JSON.stringify({fr, en, langs, entries}).toLowerCase();
    expect(serialized).not.toContain('mbang');
  });

  it('roundtrips NFC entries through CSV export, bulk re-import, and exact-first search', async () => {
    const repo = new LocalPreviewRepository();
    const [lang] = await repo.listLanguages();

    const created = await repo.createEntry({
      language_id: lang!.id,
      headword: 'e\u0301\u0254\u0300\u014b [EXEMPLE]',
      entry_type: 'word',
      source: 'cahier',
      status: 'validated',
      senses: [
        {
          position: 1,
          part_of_speech: 'nom',
          translations: [
            {
              lang_code: 'fr',
              text: '[EXEMPLE] test aller-retour',
              is_primary: true,
            },
          ],
          examples: [],
        },
      ],
    });

    expect(created.headword).toBe('éɔ̀ŋ [EXEMPLE]'.normalize('NFC'));

    const csv = exportEntriesToCSV([created]);
    const parsed = parseCsvText(csv);
    expect(parsed.rows).toHaveLength(1);

    const mapping = autoMapColumns(parsed.headers);
    const simulated = validateAndPrepareImportRows({
      rawRows: parsed.rows,
      mapping,
      languageId: lang!.id,
      targetStatus: 'validated',
      rejectExampleMarkers: false,
    });

    expect(simulated.validCount).toBe(1);
    expect(simulated.rows[0]?.entryInput?.headword).toBe(created.headword);

    const found = await repo.searchEntries({
      languageId: lang!.id,
      query: 'éɔ̀ŋ [EXEMPLE]',
    });
    expect(found[0]?.id).toBe(created.id);
  });

  it('completes community submission -> pending audio -> moderation promotion -> public search', async () => {
    const repo = new LocalPreviewRepository();
    const [lang] = await repo.listLanguages();

    const pendingEntry = await repo.createEntry({
      language_id: lang!.id,
      headword: '[EXEMPLE] soumission-v1',
      entry_type: 'expression',
      source: 'communauté',
      status: 'pending',
      senses: [
        {
          position: 1,
          part_of_speech: 'expression',
          translations: [
            {
              lang_code: 'fr',
              text: '[EXEMPLE] expression communautaire',
              is_primary: true,
            },
          ],
          examples: [],
        },
      ],
    });

    const pendingAudio = await repo.attachAudio({
      entry_id: pendingEntry.id,
      blob: new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])], {
        type: 'audio/webm',
      }),
      mime_type: 'audio/webm',
      duration_ms: 1200,
      speaker_name: '[EXEMPLE] Locuteur V1',
      consent_given: true,
      speaker_consent_confirmed: true,
      consent_at: new Date().toISOString(),
      consent_version: 'v1.0-speaker-consent',
      publish_directly: false,
    });

    // Invisible dans la recherche publique tant que non validé
    const beforeMod = await repo.searchEntries({
      languageId: lang!.id,
      query: '[EXEMPLE] soumission-v1',
    });
    expect(beforeMod.some((e) => e.id === pendingEntry.id)).toBe(false);

    // Validation entrée + promotion audio
    await repo.moderateEntry({
      entryId: pendingEntry.id,
      decision: 'approved',
      comment: 'Validé en revue',
    });
    const promotedAudio = await repo.moderateAudio({
      audioId: pendingAudio.id,
      decision: 'approved',
    });

    expect(promotedAudio.bucket_name).toBe('audio-validated');

    const afterMod = await repo.searchEntries({
      languageId: lang!.id,
      query: '[EXEMPLE] soumission-v1',
    });
    expect(afterMod.some((e) => e.id === pendingEntry.id)).toBe(true);
  });
});
