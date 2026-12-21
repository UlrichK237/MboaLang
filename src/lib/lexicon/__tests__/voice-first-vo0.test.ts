import {describe, expect, it} from 'vitest';
import {buildEntryOpenGraphMeta} from '@/server/opengraph';
import {findDuplicateCandidates} from '@/src/lib/lexicon/duplicates';
import {
  exportEntriesToCSV,
  exportEntriesToJSON,
} from '@/src/lib/lexicon/export';
import {LocalPreviewRepository} from '@/src/lib/lexicon/local-preview-repository';
import {rankAndFilterEntries} from '@/src/lib/lexicon/search';
import {SupabaseLexiconRepository} from '@/src/lib/lexicon/supabase-repository';
import type {Entry} from '@/src/lib/lexicon/types';
import {createEntrySchema} from '@/src/lib/lexicon/validation';

function makeVoiceEntry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: 'voice-1',
    language_id: 'lang-exemple-1',
    headword: null,
    headword_folded: '',
    needsTranscription: true,
    ipa: null,
    tone_notes: null,
    entry_type: 'word',
    category_id: null,
    variant: null,
    forms: [],
    notes: null,
    source: 'communauté',
    status: 'pending',
    created_by: 'local-preview-user',
    validated_by: null,
    senses: [
      {
        id: 'sense-voice-1',
        entry_id: 'voice-1',
        position: 1,
        part_of_speech: null,
        usage_notes: null,
        translations: [
          {
            id: 'tr-voice-1',
            sense_id: 'sense-voice-1',
            lang_code: 'fr',
            text: '[EXEMPLE] bonjour du matin',
            is_primary: true,
          },
        ],
        examples: [],
      },
    ],
    audio_recordings: [],
    created_at: '2026-12-17T00:00:00.000Z',
    updated_at: '2026-12-17T00:00:00.000Z',
    ...overrides,
  };
}

describe('JALON VO0 · Entrées vocales et headword nullable', () => {
  it('valide une entrée vocale sans headword uniquement si needsTranscription=true et non publiée', () => {
    const validVoice = createEntrySchema.safeParse({
      language_id: 'lang-1',
      headword: null,
      needsTranscription: true,
      entry_type: 'word',
      source: 'communauté',
      status: 'pending',
      senses: [
        {
          position: 1,
          translations: [{lang_code: 'fr', text: 'eau fraîche', is_primary: true}],
        },
      ],
    });
    expect(validVoice.success).toBe(true);
    if (validVoice.success) {
      expect(validVoice.data.headword).toBeNull();
      expect(validVoice.data.needsTranscription).toBe(true);
    }

    const missingFlag = createEntrySchema.safeParse({
      language_id: 'lang-1',
      headword: null,
      needsTranscription: false,
      entry_type: 'word',
      source: 'communauté',
      senses: [
        {
          position: 1,
          translations: [{lang_code: 'fr', text: 'eau fraîche', is_primary: true}],
        },
      ],
    });
    expect(missingFlag.success).toBe(false);

    const publishWithoutHeadword = createEntrySchema.safeParse({
      language_id: 'lang-1',
      headword: null,
      needsTranscription: true,
      entry_type: 'word',
      source: 'communauté',
      status: 'validated',
      senses: [
        {
          position: 1,
          translations: [{lang_code: 'fr', text: 'eau fraîche', is_primary: true}],
        },
      ],
    });
    expect(publishWithoutHeadword.success).toBe(false);
  });

  it('gère headword null sans erreur dans recherche, tri, doublons, export et Open Graph', () => {
    const voiceEntry = makeVoiceEntry();
    const writtenEntry = makeVoiceEntry({
      id: 'written-1',
      headword: '[EXEMPLE] mbo',
      headword_folded: '[exemple] mbo',
      needsTranscription: false,
      status: 'validated',
    });

    const sorted = rankAndFilterEntries([voiceEntry, writtenEntry], '');
    expect(sorted).toHaveLength(2);

    const matchedByFr = rankAndFilterEntries(
      [voiceEntry, writtenEntry],
      '[EXEMPLE] bonjour du matin',
    );
    expect(matchedByFr[0]?.id).toBe('voice-1');

    const dupes = findDuplicateCandidates('[EXEMPLE] mbo', [
      voiceEntry,
      writtenEntry,
    ]);
    expect(dupes).toHaveLength(1);
    expect(dupes[0]?.entry.id).toBe('written-1');

    const csv = exportEntriesToCSV([voiceEntry, writtenEntry]);
    expect(csv).toContain('[EXEMPLE] bonjour du matin');
    const json = exportEntriesToJSON([voiceEntry, writtenEntry]);
    expect(JSON.parse(json).total_entries).toBe(2);

    const og = buildEntryOpenGraphMeta(
      makeVoiceEntry({status: 'validated'}),
      null,
      'https://mboalang.example/entry/voice-1',
    );
    expect(og.title).toBe('MboaLang — Dictionnaire collaboratif multi-langues');
  });

  it('exclut toujours les entrées needsTranscription du dictionnaire public (LocalPreview & Supabase)', async () => {
    const repo = new LocalPreviewRepository();
    const [lang] = await repo.listLanguages();

    const voiceEntry = await repo.createEntry({
      language_id: lang!.id,
      headword: null,
      needsTranscription: true,
      entry_type: 'word',
      source: 'communauté',
      status: 'pending',
      senses: [
        {
          position: 1,
          translations: [
            {lang_code: 'fr', text: '[EXEMPLE] mot vocal', is_primary: true},
          ],
        },
      ],
    });

    expect(voiceEntry.headword).toBeNull();
    expect(voiceEntry.needsTranscription).toBe(true);

    const publicList = await repo.searchEntries({languageId: lang!.id});
    expect(publicList.some((e) => e.id === voiceEntry.id)).toBe(false);

    const staffList = await repo.searchEntries({
      languageId: lang!.id,
      includeNonValidated: true,
    });
    expect(staffList.some((e) => e.id === voiceEntry.id)).toBe(true);

    await expect(
      repo.moderateEntry({entryId: voiceEntry.id, decision: 'approved'}),
    ).rejects.toThrow(/sans mot écrit/i);

    const fakeSupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: 'sup-voice-1',
                language_id: 'lang-1',
                headword: null,
                headword_folded: '',
                needs_transcription: true,
                ipa: null,
                tone_notes: null,
                entry_type: 'word',
                category_id: null,
                variant: null,
                forms: [],
                notes: null,
                source: 'communauté',
                status: 'pending',
                created_by: 'u1',
                validated_by: null,
                senses: [],
                audio_recordings: [],
                created_at: '2026-12-17T00:00:00.000Z',
                updated_at: '2026-12-17T00:00:00.000Z',
              },
              error: null,
            }),
          }),
        }),
      }),
    } as unknown as import('@supabase/supabase-js').SupabaseClient;

    const supRepo = new SupabaseLexiconRepository(fakeSupabase);
    const loaded = await supRepo.getEntryById('sup-voice-1');
    expect(loaded?.headword).toBeNull();
    expect(loaded?.needsTranscription).toBe(true);
  });
});
