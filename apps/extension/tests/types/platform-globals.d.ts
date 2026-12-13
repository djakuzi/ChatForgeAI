// Minimal ambient port for the legacy worker-only default argument.
// This is not a declaration of the complete Chrome API.
declare const chrome: {
  storage: { session: import('../../src/core/platform/tool/storage/type').SessionStorageArea };
};
