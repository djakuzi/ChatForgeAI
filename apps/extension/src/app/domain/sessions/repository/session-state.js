'use strict';

// The manager serializes writes; this repository owns the session snapshot and revision.
function createSessionStateRepository(storage) {
  async function load() {
    return (
      (await storage.read()) || {
        sessions: {},
        queue: [],
        nextAt: 0,
        revision: 0,
        tempProfiles: {},
      }
    );
  }
  async function save(state) {
    state.revision = (state.revision || 0) + 1;
    await storage.write(state);
  }

  return Object.freeze({ load, save });
}
