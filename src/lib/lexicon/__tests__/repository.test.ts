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

    await expect(
      supabaseRepo.createLanguage({
        code: 'ex-test',
        name: '[EXEMPLE] Langue',
        country: 'CM',
        region: 'Centre',
      }),
    ).rejects.toThrow(/\[EXEMPLE\]/);

    await expect(
      supabaseRepo.createCategory({
        language_id: 'lang-1',
        name_fr: '[EXEMPLE] Thème',
      }),
    ).rejects.toThrow(/\[EXEMPLE\]/);
  });

  it('gère langues brouillon/publiée, catégories (copie FR->EN) et protection du dernier responsable en aperçu local', async () => {
    const repo = new LocalPreviewRepository();

    const draftLang = await repo.createLanguage({
      code: 'bassa',
      name: '[EXEMPLE] Bassa',
      native_name: '[EXEMPLE] Ɓàsàa',
      country: 'Cameroun',
      region: 'Littoral',
      special_chars: ['ɓ', 'ɛ', 'ɔ'],
      status: 'draft',
    });

    const publicLangs = await repo.listLanguages();
    expect(publicLangs.some((l) => l.id === draftLang.id)).toBe(false);

    const adminLangs = await repo.listManageableLanguages();
    expect(adminLangs.some((l) => l.id === draftLang.id)).toBe(true);

    const published = await repo.updateLanguage(draftLang.id, {
      status: 'active',
      search_folding: {ɛ: 'e'},
    });
    expect(published.status).toBe('active');
    expect((await repo.listLanguages()).some((l) => l.id === draftLang.id)).toBe(
      true,
    );

    // Catégorie sans nom anglais -> copie du nom français
    const cat = await repo.createCategory({
      language_id: draftLang.id,
      name_fr: 'Salutations',
    });
    expect(cat.name_en).toBe('Salutations');
    expect(cat.slug).toBe('salutations');

    const createdEntry = await repo.createEntry({
      language_id: draftLang.id,
      headword: '[EXEMPLE] mɓɛ',
      entry_type: 'word',
      category_id: cat.id,
      source: 'cahier',
      status: 'validated',
      senses: [
        {
          position: 1,
          translations: [
            {lang_code: 'fr', text: 'bonjour', is_primary: true},
          ],
        },
      ],
    });
    expect(createdEntry.headword_folded).toBe('[exemple] mɓe');
    expect(await repo.countCategoryEntries(cat.id)).toBe(1);

    await repo.deleteCategory(cat.id);
    expect(await repo.countCategoryEntries(cat.id)).toBe(0);

    // Membres et garde dernier responsable
    const initialMembers = await repo.listLanguageMembers(draftLang.id);
    expect(initialMembers).toHaveLength(1);
    await expect(
      repo.removeLanguageMember(draftLang.id, initialMembers[0].user_id),
    ).rejects.toThrow(/dernier responsable/i);

    await expect(
      repo.addLanguageMemberByEmail(
        draftLang.id,
        'inconnu@exemple.org',
        'moderator',
      ),
    ).rejects.toThrow(/la personne doit d'abord s'inscrire/);

    await repo.addLanguageMemberByEmail(
      draftLang.id,
      'moderateur@exemple.local',
      'moderator',
    );
    const updatedMembers = await repo.listLanguageMembers(draftLang.id);
    expect(updatedMembers).toHaveLength(2);
  });

  it('transmet le RPC add_language_member_by_email et le message manquant dans SupabaseLexiconRepository', async () => {
    const {SupabaseLexiconRepository} = await import(
      '@/src/lib/lexicon/supabase-repository'
    );
    const rpcCalls: Array<{fn: string; args: Record<string, unknown>}> = [];
    const fakeClient = {
      rpc: async (fn: string, args: Record<string, unknown>) => {
        rpcCalls.push({fn, args});
        return {
          data: null,
          error: {
            message:
              "Aucun compte pour cet e-mail : la personne doit d'abord s'inscrire",
          },
        };
      },
    } as unknown as import('@supabase/supabase-js').SupabaseClient;

    const supabaseRepo = new SupabaseLexiconRepository(fakeClient);
    await expect(
      supabaseRepo.addLanguageMemberByEmail(
        'lang-uuid',
        'nouveau@exemple.org',
        'steward',
      ),
    ).rejects.toThrow(/la personne doit d'abord s'inscrire/);

    expect(rpcCalls[0]).toEqual({
      fn: 'add_language_member_by_email',
      args: {
        p_language_id: 'lang-uuid',
        p_email: 'nouveau@exemple.org',
        p_role: 'steward',
      },
    });
  });
});
