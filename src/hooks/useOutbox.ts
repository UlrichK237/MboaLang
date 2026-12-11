import {useCallback, useEffect, useState} from 'react';
import {useOnlineStatus} from '@/src/hooks/useOnlineStatus';
import type {
  AttachAudioInput,
  AudioRecording,
  CreateEntryInput,
  Entry,
} from '@/src/lib/lexicon/types';
import {
  enqueueEntryOutbox,
  flushEntryOutbox,
  listOutboxItems,
  removeConfirmedOutboxItem,
  type OutboxEntryItem,
  type PendingAudioAttachment,
} from '@/src/lib/offline/outbox';

export function useOutbox(
  submitEntryFn: (payload: CreateEntryInput) => Promise<Entry>,
  submitAudioFn?: (input: AttachAudioInput) => Promise<AudioRecording>,
) {
  const isOnline = useOnlineStatus();
  const [items, setItems] = useState<OutboxEntryItem[]>([]);
  const [syncing, setSyncing] = useState(false);

  const refresh = useCallback(async () => {
    const list = await listOutboxItems();
    setItems(list);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const syncAll = useCallback(async () => {
    if (syncing || !isOnline) return;
    setSyncing(true);
    try {
      const result = await flushEntryOutbox(submitEntryFn, submitAudioFn);
      setItems(result.items);
    } finally {
      setSyncing(false);
    }
  }, [isOnline, submitAudioFn, submitEntryFn, syncing]);

  useEffect(() => {
    if (
      isOnline &&
      items.some((i) => i.status === 'pending' || i.status === 'error')
    ) {
      void syncAll();
    }
  }, [isOnline, items, syncAll]);

  const enqueueAndTrySync = useCallback(
    async (
      payload: CreateEntryInput,
      pendingAudio?: PendingAudioAttachment | null,
    ): Promise<OutboxEntryItem> => {
      const item = await enqueueEntryOutbox(payload, pendingAudio);
      if (isOnline) {
        await flushEntryOutbox(submitEntryFn, submitAudioFn);
      }
      const next = await listOutboxItems();
      setItems(next);
      return next.find((x) => x.id === item.id) ?? item;
    },
    [isOnline, submitAudioFn, submitEntryFn],
  );

  const clearSynced = useCallback(async () => {
    const current = await listOutboxItems();
    for (const item of current) {
      if (item.status === 'synced') {
        await removeConfirmedOutboxItem(item.id);
      }
    }
    await refresh();
  }, [refresh]);

  const pendingCount = items.filter((i) => i.status === 'pending').length;
  const errorCount = items.filter((i) => i.status === 'error').length;
  const syncedCount = items.filter((i) => i.status === 'synced').length;

  return {
    items,
    syncing,
    isOnline,
    pendingCount,
    errorCount,
    syncedCount,
    enqueueAndTrySync,
    syncAll,
    clearSynced,
    refresh,
  };
}
