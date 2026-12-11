import {useCallback, useEffect, useState} from 'react';

export type StoragePersistenceStatus =
  | 'checking'
  | 'persisted'
  | 'not-persisted'
  | 'unsupported';

export function useStoragePersistence() {
  const [status, setStatus] = useState<StoragePersistenceStatus>('checking');

  const checkAndRequest = useCallback(async (attemptPersist: boolean) => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.persisted !== 'function'
    ) {
      setStatus('unsupported');
      return 'unsupported' as const;
    }

    try {
      const alreadyPersisted = await navigator.storage.persisted();
      if (alreadyPersisted) {
        setStatus('persisted');
        return 'persisted' as const;
      }

      if (attemptPersist && typeof navigator.storage.persist === 'function') {
        const granted = await navigator.storage.persist();
        const nextStatus = granted ? 'persisted' : 'not-persisted';
        setStatus(nextStatus);
        return nextStatus;
      }

      setStatus('not-persisted');
      return 'not-persisted' as const;
    } catch {
      setStatus('not-persisted');
      return 'not-persisted' as const;
    }
  }, []);

  useEffect(() => {
    void checkAndRequest(true);
  }, [checkAndRequest]);

  const requestPersistence = useCallback(() => {
    return checkAndRequest(true);
  }, [checkAndRequest]);

  return {
    status,
    requestPersistence,
  };
}
