'use strict';

/** @type {import('./type').StorageFactory} */
const ToolStorage = Object.freeze({
  createSessionRecord: (key) => createStorageRecord(createChromeSessionStorageAdapter(), key),
});
