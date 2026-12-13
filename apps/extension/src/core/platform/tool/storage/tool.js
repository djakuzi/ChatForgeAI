'use strict';

// Bind a record once. Defaults, authorization and serialization belong to its owner.
function createStorageRecord(adapter, key) {
  if (typeof key !== 'string' || !key) throw Error('Storage key is required');
  return Object.freeze({
    read: () => adapter.read(key),
    write: (value) => adapter.write(key, value),
  });
}
