import type { StorageRecord } from '../../../../core/platform/tool/storage/type';
import type { SessionState, SessionStateRepository } from '../type';

// The manager serializes writes; this repository owns the session snapshot and revision.
export function createSessionStateRepository(storage: StorageRecord): SessionStateRepository {
  async function load() {
    // Legacy session records are retained verbatim; this is a compatibility
    // assertion, not a validator for every persisted session and queue entry.
    const saved = (await storage.read()) as SessionState | null | undefined;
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
  async function save(state: SessionState) {
    state.revision = (state.revision || 0) + 1;
    await storage.write(state);
  }

  return Object.freeze({ load, save });
}
