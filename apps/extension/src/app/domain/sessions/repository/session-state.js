'use strict';

// The manager serializes writes; this repository owns the session snapshot and revision.
/**
 * @param {import('../../../../core/platform/tool/storage/type').StorageRecord} storage
 * @returns {import('../type').SessionStateRepository}
 */
function createSessionStateRepository(storage) {
  async function load() {
    // Legacy session records are retained verbatim; this is a compatibility
    // assertion, not a validator for every persisted session and queue entry.
    const saved = /** @type {import('../type').SessionState | null | undefined} */ (
      await storage.read()
    );
    return (
      saved || {
        sessions: {},
        queue: [],
        nextAt: 0,
        revision: 0,
        tempProfiles: {},
      }
    );
  }
  /** @param {import('../type').SessionState} state */
  async function save(state) {
    state.revision = (state.revision || 0) + 1;
    await storage.write(state);
  }

  return Object.freeze({ load, save });
}
