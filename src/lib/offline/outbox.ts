import type {
  AttachAudioInput,
  AudioRecording,
  CreateEntryInput,
  Entry,
  OutboxSyncState,
} from '@/src/lib/lexicon/types';

export interface PendingAudioAttachment {
  blob: Blob;
  mime_type: string;
  duration_ms: number;
  speaker_name?: string | null;
  consent_given: true;
  speaker_consent_confirmed: true;
  consent_at: string;
  consent_version: string;
  publish_directly?: boolean;
}

export interface OutboxEntryItem {
  id: string;
  kind: 'entry';
  payload: CreateEntryInput;
  pendingAudio?: PendingAudioAttachment | null;
  status: OutboxSyncState;
  errorMessage: string | null;
  remoteEntryId: string | null;
  remoteAudioId: string | null;
  createdAt: string;
  updatedAt: string;
}

const DB_NAME = 'mboalang-offline-v1';
const DB_VERSION = 1;
const STORE_OUTBOX = 'outbox';
const STORE_DRAFTS = 'drafts';

const memoryOutbox = new Map<string, OutboxEntryItem>();
const memoryDrafts = new Map<string, unknown>();

function hasIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        db.createObjectStore(STORE_OUTBOX, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, {keyPath: 'key'});
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB inaccessible'));
  });
}

export async function listOutboxItems(): Promise<OutboxEntryItem[]> {
  if (!hasIndexedDB()) {
    return Array.from(memoryOutbox.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, 'readonly');
    const store = tx.objectStore(STORE_OUTBOX);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as OutboxEntryItem[]) ?? [];
      resolve(items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function putOutboxItem(item: OutboxEntryItem): Promise<void> {
  if (!hasIndexedDB()) {
    memoryOutbox.set(item.id, item);
    return;
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    tx.objectStore(STORE_OUTBOX).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function enqueueEntryOutbox(
  payload: CreateEntryInput,
  pendingAudio?: PendingAudioAttachment | null,
): Promise<OutboxEntryItem> {
  const now = new Date().toISOString();
  const item: OutboxEntryItem = {
    id: `outbox-${crypto.randomUUID()}`,
    kind: 'entry',
    payload: structuredClone(payload),
    pendingAudio: pendingAudio ?? null,
    status: 'pending',
    errorMessage: null,
    remoteEntryId: null,
    remoteAudioId: null,
    createdAt: now,
    updatedAt: now,
  };
  await putOutboxItem(item);
  return item;
}

/**
 * Règle de sécurité : un élément ne peut être supprimé qu'après confirmation complète du serveur.
 */
export async function removeConfirmedOutboxItem(id: string): Promise<boolean> {
  const items = await listOutboxItems();
  const target = items.find((it) => it.id === id);
  if (!target || target.status !== 'synced' || !target.remoteEntryId) {
    return false;
  }
  if (target.pendingAudio && !target.remoteAudioId) {
    return false;
  }

  if (!hasIndexedDB()) {
    memoryOutbox.delete(id);
    return true;
  }

  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    tx.objectStore(STORE_OUTBOX).delete(id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Synchronise chaque élément (entrée puis audio éventuel) et ne marque 'synced'
 * qu'après confirmation du serveur pour toutes les parties.
 */
export async function flushEntryOutbox(
  submitEntryFn: (payload: CreateEntryInput) => Promise<Entry>,
  submitAudioFn?: (input: AttachAudioInput) => Promise<AudioRecording>,
): Promise<{syncedCount: number; errorCount: number; items: OutboxEntryItem[]}> {
  const items = await listOutboxItems();
  let syncedCount = 0;
  let errorCount = 0;

  for (const item of items) {
    if (item.status === 'synced') continue;

    let current = {...item};
    try {
      if (!current.remoteEntryId) {
        const created = await submitEntryFn(current.payload);
        if (!created?.id) {
          throw new Error('Réponse de confirmation serveur manquante.');
        }
        current.remoteEntryId = created.id;
        current.updatedAt = new Date().toISOString();
        // Sauvegarde intermédiaire pour ne jamais recréer l'entrée si l'audio échoue ensuite
        await putOutboxItem(current);
      }

      if (current.pendingAudio && !current.remoteAudioId) {
        if (!submitAudioFn) {
          throw new Error('Gestionnaire d’envoi audio indisponible.');
        }
        const rec = await submitAudioFn({
          entry_id: current.remoteEntryId,
          ...current.pendingAudio,
        });
        if (!rec?.id) {
          throw new Error('Confirmation serveur audio manquante.');
        }
        current.remoteAudioId = rec.id;
      }

      current = {
        ...current,
        status: 'synced',
        errorMessage: null,
        updatedAt: new Date().toISOString(),
      };
      await putOutboxItem(current);
      syncedCount += 1;
    } catch (err) {
      errorCount += 1;
      await putOutboxItem({
        ...current,
        status: 'error',
        errorMessage:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la synchronisation.',
        updatedAt: new Date().toISOString(),
      });
    }
  }

  const updated = await listOutboxItems();
  return {syncedCount, errorCount, items: updated};
}

export async function saveDraft<T>(key: string, data: T): Promise<void> {
  if (!hasIndexedDB()) {
    memoryDrafts.set(key, structuredClone(data));
    return;
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readwrite');
    tx.objectStore(STORE_DRAFTS).put({
      key,
      data,
      updatedAt: new Date().toISOString(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadDraft<T>(key: string): Promise<T | null> {
  if (!hasIndexedDB()) {
    return (memoryDrafts.get(key) as T | undefined) ?? null;
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readonly');
    const req = tx.objectStore(STORE_DRAFTS).get(key);
    req.onsuccess = () => {
      const record = req.result as {key: string; data: T} | undefined;
      resolve(record?.data ?? null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function clearMemoryOutboxForTests(): Promise<void> {
  memoryOutbox.clear();
  memoryDrafts.clear();
}
