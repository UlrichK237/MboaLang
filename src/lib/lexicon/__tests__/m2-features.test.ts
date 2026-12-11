import {beforeEach, describe, expect, it} from 'vitest';
import {insertCharacterAtCursor} from '@/src/components/SpecialCharBar';
import {findDuplicateCandidates} from '@/src/lib/lexicon/duplicates';
import {
  exportEntriesToCSV,
  exportEntriesToJSON,
} from '@/src/lib/lexicon/export';
import {LocalPreviewRepository} from '@/src/lib/lexicon/local-preview-repository';
import type {CreateEntryInput} from '@/src/lib/lexicon/types';
import {
  clearMemoryOutboxForTests,
  enqueueEntryOutbox,
  flushEntryOutbox,
  listOutboxItems,
  removeConfirmedOutboxItem,
} from '@/src/lib/offline/outbox';

describe('Barre de caractères spéciaux & détection de doublons (M2)', () => {
  it('insère au curseur et normalise en NFC', () => {
    const first = insertCharacterAtCursor('b', 'ɛ', 1, 1);
    expect(first.nextValue).toBe('bɛ');
    const second = insertCharacterAtCursor(
      first.nextValue,
      '\u0301',
      first.nextCursor,
      first.nextCursor,
    );
    expect(second.nextValue).toBe('bɛ\u0301'.normalize('NFC'));
  });

  it('détecte les doublons exacts et tolérants sans bloquer', async () => {
    const repo = new LocalPreviewRepository();
    const [lang] = await repo.listLanguages();
    await repo.createEntry({
      language_id: lang.id,
      headword: '[EXEMPLE] ɓá',
      entry_type: 'word',
      source: 'cahier',
      status: 'validated',
      senses: [
        {
          position: 1,
          part_of_speech: 'nom',
          translations: [{lang_code: 'fr', text: 'test', is_primary: true}],
        },
      ],
    });
    const entries = await repo.searchEntries({
      languageId: lang.id,
      includeNonValidated: true,
    });

    const exact = findDuplicateCandidates('[EXEMPLE] ɓá', entries);
    expect(exact.some((d) => d.matchType === 'exact')).toBe(true);

    const folded = findDuplicateCandidates('[EXEMPLE] ɓa', entries);
    expect(folded.some((d) => d.matchType === 'folded')).toBe(true);
  });
});

describe('Outbox IndexedDB (M2)', () => {
  beforeEach(async () => {
    await clearMemoryOutboxForTests();
  });

  const samplePayload: CreateEntryInput = {
    language_id: 'lang-exemple-1',
    headword: '[EXEMPLE] outbox-1',
    entry_type: 'word',
    source: 'cahier',
    status: 'validated',
    senses: [
      {
        position: 1,
        part_of_speech: 'nom',
        translations: [
          {lang_code: 'fr', text: '[EXEMPLE] hors ligne', is_primary: true},
        ],
      },
    ],
  };

  it('ne supprime jamais un élément tant que le serveur n’a pas confirmé', async () => {
    const item = await enqueueEntryOutbox(samplePayload);
    expect(item.status).toBe('pending');

    // Tentative de suppression avant confirmation : refusée
    const deletedBeforeSync = await removeConfirmedOutboxItem(item.id);
    expect(deletedBeforeSync).toBe(false);

    // Simulation d'erreur réseau : reste conservé en erreur
    const failed = await flushEntryOutbox(async () => {
      throw new Error('Réseau indisponible');
    });
    expect(failed.errorCount).toBe(1);
    expect(failed.items[0].status).toBe('error');

    const deletedDuringError = await removeConfirmedOutboxItem(item.id);
    expect(deletedDuringError).toBe(false);

    // Synchronisation réussie : passe à synced avec remoteEntryId
    const repo = new LocalPreviewRepository();
    const ok = await flushEntryOutbox((p) => repo.createEntry(p));
    expect(ok.syncedCount).toBe(1);
    expect(ok.items[0].status).toBe('synced');
    expect(ok.items[0].remoteEntryId).toBeTruthy();

    // Suppression autorisée uniquement après confirmation serveur
    const deletedAfterSync = await removeConfirmedOutboxItem(item.id);
    expect(deletedAfterSync).toBe(true);
    expect(await listOutboxItems()).toHaveLength(0);
  });
});

describe('Export CSV & JSON (M2)', () => {
  it('génère un CSV UTF-8 avec BOM et un JSON structuré', async () => {
    const repo = new LocalPreviewRepository();
    const [lang] = await repo.listLanguages();
    const entries = await repo.searchEntries({languageId: lang.id});

    const csv = exportEntriesToCSV(entries);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('[EXEMPLE] mot-1');
    expect(csv).toContain('[EXEMPLE] traduction française 1');

    const json = exportEntriesToJSON(entries, lang);
    const parsed = JSON.parse(json) as {
      total_entries: number;
      license: string;
      entries: unknown[];
    };
    expect(parsed.total_entries).toBe(entries.length);
    expect(parsed.license).toBe('CC BY-SA 4.0');
  });
});
