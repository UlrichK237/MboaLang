import {describe, expect, it} from 'vitest';
import {LocalPreviewRepository} from '@/src/lib/lexicon/local-preview-repository';

describe('LocalPreviewRepository (contrat commun LexiconRepository)', () => {
  it('retourne uniquement des langues et entrées de démonstration [EXEMPLE]', async () => {
    const repo = new LocalPreviewRepository();
    const langs = await repo.listLanguages();
    expect(langs.length).toBeGreaterThan(0);
    expect(langs[0].name).toContain('[EXEMPLE]');

    const entries = await repo.searchEntries({languageId: langs[0].id});
    expect(entries.length).toBeGreaterThan(0);
    expect(entries[0].headword).toContain('[EXEMPLE]');
    expect(entries[0].senses[0].part_of_speech).toBeTruthy();
  });

  it('classe les correspondances exactes avant les correspondances tolérantes', async () => {
    const repo = new LocalPreviewRepository();
    const [lang] = await repo.listLanguages();

    await repo.createEntry({
      language_id: lang.id,
      headword: '[EXEMPLE] bɛ',
      entry_type: 'word',
      source: 'cahier',
      status: 'validated',
      senses: [
        {
          position: 1,
          part_of_speech: 'nom',
          translations: [
            {lang_code: 'fr', text: '[EXEMPLE] sans ton', is_primary: true},
          ],
        },
      ],
    });

    await repo.createEntry({
      language_id: lang.id,
      headword: '[EXEMPLE] bɛ́',
      entry_type: 'word',
      source: 'cahier',
      status: 'validated',
      senses: [
        {
          position: 1,
          part_of_speech: 'nom',
          translations: [
            {lang_code: 'fr', text: '[EXEMPLE] avec ton', is_primary: true},
          ],
        },
      ],
    });

    const results = await repo.searchEntries({
      languageId: lang.id,
      query: '[EXEMPLE] bɛ́',
    });

    expect(results.length).toBe(2);
    expect(results[0].headword).toBe('[EXEMPLE] bɛ́');
  });

  it('bloque toute écriture [EXEMPLE] via SupabaseLexiconRepository', async () => {
    const {SupabaseLexiconRepository} = await import(
      '@/src/lib/lexicon/supabase-repository'
    );
    const fakeClient = {} as unknown as import('@supabase/supabase-js').SupabaseClient;
    const supabaseRepo = new SupabaseLexiconRepository(fakeClient);

    await expect(
      supabaseRepo.createEntry({
        language_id: 'lang-1',
        headword: '[EXEMPLE] interdit',
        entry_type: 'word',
        source: 'cahier',
        senses: [
          {
            position: 1,
            part_of_speech: 'nom',
            translations: [
              {lang_code: 'fr', text: 'test', is_primary: true},
            ],
          },
        ],
      }),
    ).rejects.toThrow(/\[EXEMPLE\]/);
  });
});
