'use strict';

const ToolStorage = Object.freeze({
  createSessionRecord: (key) => createStorageRecord(createChromeSessionStorageAdapter(), key),
});
