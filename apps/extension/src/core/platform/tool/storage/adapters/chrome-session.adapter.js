'use strict';

// Worker-only session storage. Do not select another area or fall back on failure.
/**
 * @param {import('../type').SessionStorageArea} [area]
 * @returns {import('../type').StorageAdapter}
 */
function createChromeSessionStorageAdapter(area = chrome.storage.session) {
  return Object.freeze({
    async read(key) {
      return (await area.get(key))[key];
    },
    write(key, value) {
      return area.set({ [key]: value });
    },
  });
}
