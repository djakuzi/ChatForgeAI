import type { SessionStorageArea, StorageAdapter, StorageFactory, StorageRecord } from './type';

// The worker defaults to session storage only. Never fall back to persistent storage.
declare const chrome: { storage: { session: SessionStorageArea } };

export function createChromeSessionStorageAdapter(
  area: SessionStorageArea = chrome.storage.session,
): StorageAdapter {
  return Object.freeze({
    async read(key: string) {
      return (await area.get(key))[key];
    },
    write(key: string, value: unknown) {
      return area.set({ [key]: value });
    },
  });
}

// Defaults, authorization and serialization remain the responsibility of the owner.
export function createStorageRecord(adapter: StorageAdapter, key: string): StorageRecord {
  if (typeof key !== 'string' || !key) throw Error('Storage key is required');
  return Object.freeze({
    read: () => adapter.read(key),
    write: (value: unknown) => adapter.write(key, value),
  });
}

export const ToolStorage: StorageFactory = Object.freeze({
  createSessionRecord: (key: string) =>
    createStorageRecord(createChromeSessionStorageAdapter(), key),
});

export type { StorageRecord, StorageAdapter, SessionStorageArea, StorageFactory } from './type';
