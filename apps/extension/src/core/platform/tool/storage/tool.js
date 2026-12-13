'use strict';

// Bind a record once. Defaults, authorization and serialization belong to its owner.
/**
 * @param {import('./type').StorageAdapter} adapter
 * @param {string} key
 * @returns {import('./type').StorageRecord}
 */
function createStorageRecord(adapter, key) {
  if (typeof key !== 'string' || !key) throw Error('Storage key is required');
  return Object.freeze({
    read: () => adapter.read(key),
    write: (value) => adapter.write(key, value),
  });
}
