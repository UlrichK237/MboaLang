import {describe, expect, it} from 'vitest';
import {LocalPreviewRepository} from '@/src/lib/lexicon/local-preview-repository';
import {normalizePromptLabel} from '@/src/lib/lexicon/prompt-matching';
import {buildThemeSummaries} from '@/src/lib/lexicon/say-it-progress';
import type {Category, LanguagePrompt} from '@/src/lib/lexicon/types';

// Ces paires proviennent de la fonction SQL normalize_prompt_label : TypeScript et SQL doivent rester identiques.
const SQL_REFERENCE: Array<[string, string]> = [
    ["Bonjour (le matin)", "bonjour"],
    ["bonjour", "bonjour"],
    ["L'eau", "eau"],
    ["l’eau", "eau"],
    ["Eau !", "eau"],
    ["Œuf", "oeuf"],
    ["œuf !", "oeuf"],
    ["Père", "pere"],
    ["PÈRE", "pere"],
    ["Mon père", "pere"],
    ["Je m'appelle...", "je m appelle"],
    ["je m’appelle", "je m appelle"],
    ["Où vas-tu ?", "ou vas tu"],
    ["Ou vas tu", "ou vas tu"],
    ["Du pain", "pain"],
    ["De la pluie", "pluie"],
    ["Des œufs", "oeufs"],
    ["Un", "un"],
    ["Une maison", "maison"],
    ["Beaucoup", "beaucoup"],
    ["Comment allez-vous ?", "comment allez vous"],
    ["Peut-être", "peut etre"],
    ["S'asseoir", "s asseoir"],
    ["l", "l"],
    ["le", "le"],
    ["D'accord", "accord"],
    ["Ça va ?", "ca va"],
    ["  Bonne   nuit  ", "bonne nuit"],
    ["Maïs", "mais"],
    ["Canne à sucre", "canne a sucre"],
    ["Où est... ?", "ou est"],
    ["(vide)", ""],
    ["", ""],
];

function prompt(id: string, textFr: string, position: number): LanguagePrompt {
  return {
    id,
    language_id: 'lang-1',
    text_fr: textFr,
    text_en: null,
    category_id: 'cat-1',
    position,
  };
}

describe('normalizePromptLabel', () => {
  it.each(SQL_REFERENCE)('normalise %j en %j comme la base de données', (input, expected) => {
    expect(normalizePromptLabel(input)).toBe(expected);
  });
});

describe('file des invites de Dis-le', () => {
  const categories = [
    {id: 'cat-1', language_id: 'lang-1', slug: 'famille', name_fr: 'Famille', name_en: 'Family'},
  ] as unknown as Category[];

  it("ne repropose pas une invite déjà traitée par quelqu'un, ni celles déjà faites ou passées par l'utilisateur", () => {
    const prompts = [
      prompt('p1', 'Père', 1),
      prompt('p2', 'Mère', 2),
      prompt('p3', 'Frère', 3),
      prompt('p4', 'Sœur', 4),
    ];
    const [theme] = buildThemeSummaries({
      prompts,
      categories,
      answeredIds: new Set(['p3']),
      skippedIds: new Set(['p4']),
      answerCounts: {p2: 2},
      locale: 'fr',
      generalLabel: 'Général',
    });
    expect(theme.remainingPrompts.map((p) => p.id)).toEqual(['p1']);
    expect(theme.totalPrompts).toBe(4);
    expect(theme.doneCount).toBe(3);
  });

  it("considère le thème terminé quand toutes les invites sont déjà couvertes", () => {
    const prompts = [prompt('p1', 'Père', 1), prompt('p2', 'Mère', 2)];
    const [theme] = buildThemeSummaries({
      prompts,
      categories,
      answeredIds: new Set(),
      skippedIds: new Set(),
      answerCounts: {p1: 1, p2: 3},
      locale: 'fr',
      generalLabel: 'Général',
    });
    expect(theme.completed).toBe(true);
    expect(theme.progressPercent).toBe(100);
  });
});

describe('comptage des réponses par invite (aperçu local)', () => {
  it('compte les entrées de tous les canaux, sauf les rejetées et celles d une autre langue', async () => {
    const repo = new LocalPreviewRepository();
    repo.setPreviewActor({
      userId: 'local-preview-user',
      globalRole: 'admin',
      displayName: 'Admin',
    });
    const [lang, other] = await repo.listLanguages();
    await repo.importLanguagePrompts(lang!.id, [
      {language_id: lang!.id, text_fr: 'Bonjour (le matin)', text_en: null, category_id: null, position: 1},
      {language_id: lang!.id, text_fr: 'Eau', text_en: null, category_id: null, position: 2},
      {language_id: lang!.id, text_fr: 'Merci', text_en: null, category_id: null, position: 3},
      {language_id: lang!.id, text_fr: 'Poule', text_en: null, category_id: null, position: 4},
    ]);
    const prompts = await repo.listLanguagePrompts(lang!.id);
    const byText = (t: string) => prompts.find((p) => p.text_fr === t)!;

    const make = (languageId: string, frText: string, status: 'pending' | 'validated' | 'rejected', headword: string) =>
      repo.createEntry({
        language_id: languageId,
        headword,
        needsTranscription: false,
        entry_type: 'word',
        source: 'communauté',
        status,
        senses: [{position: 1, translations: [{lang_code: 'fr', text: frText, is_primary: true}]}],
      });

    await make(lang!.id, 'bonjour', 'validated', 'mot-a'); // import ou Contribuer
    await make(lang!.id, "l'eau", 'pending', 'mot-b'); // saisie rapide, avec article
    await make(lang!.id, 'Merci', 'rejected', 'mot-c'); // rejetée : ne compte pas
    if (other) await make(other.id, 'Poule', 'validated', 'mot-d'); // autre langue : ne compte pas

    const counts = await repo.listPromptAnswerCounts(lang!.id);
    expect(counts[byText('Bonjour (le matin)').id]).toBe(1);
    expect(counts[byText('Eau').id]).toBe(1);
    expect(counts[byText('Merci').id]).toBeUndefined();
    expect(counts[byText('Poule').id]).toBeUndefined();
  });
});
