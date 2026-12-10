'use strict';

// The worker owns this coordinator. The stop callback must drain all admitted work,
// clear queued starts and confirm cancellation without deleting uncertain-send records.
// Lock order: lifecycle -> settings migration -> vault storage. Read-only gate never locks.
function createPrivacyLifecycle({ repository, storage, quiesce, lockApi = navigator.locks }) {
  const key = 'privacyStopPending';
  let blocked = false;
  const exclusive = (action) => lockApi.request('auto-continue-privacy-lifecycle', action);
  const readPending = async () => (await storage.get(key))[key];

  function validPending(value) {
    return (
      value &&
      typeof value.version === 'string' &&
      ['declined', 'revoked'].includes(value.decision) &&
      Number.isSafeInteger(value.expectedRevision) &&
      value.expectedRevision >= 0
    );
  }
  async function get() {
    const state = await repository.get();
    return { ...state, stopPending: blocked || (await readPending()) !== undefined };
  }
  async function authorize(revision) {
    try {
      if (blocked || (await readPending()) !== undefined) return false;
      if (!(await repository.authorize(revision))) return false;
      return !blocked && (await readPending()) === undefined;
    } catch {
      return false;
    }
  }
  async function stop() {
    if ((await quiesce()) !== true) throw Error('Privacy stop not confirmed');
  }

  async function finish(pending) {
    blocked = true;
    if (!validPending(pending)) throw Error('Invalid privacy stop marker');
    // Persist the user's denial before draining. Even on write failure, try to stop work.
    try {
      const current = await repository.get();
      if (current.policyVersion === pending.version) {
        if (current.revision === pending.expectedRevision) {
          await repository.decide(pending);
        } else if (
          current.revision !== pending.expectedRevision + 1 ||
          current.status !== pending.decision
        ) {
          throw Error('Privacy stop revision conflict');
        }
      } else if (current.status !== 'required') {
        throw Error('Privacy stop policy conflict');
      }
    } finally {
      await stop();
    }
    const current = await repository.get();
    if (current.status === 'accepted' || current.status === 'invalid')
      throw Error('Privacy stop consent not confirmed');
    await storage.remove(key);
    if ((await readPending()) !== undefined) throw Error('Privacy stop marker not cleared');
    blocked = false;
    return get();
  }

  return Object.freeze({
    get,
    authorize,
    decide(request) {
      return exclusive(async () => {
        const state = await repository.get();
        if (
          !state.active ||
          request?.version !== state.policyVersion ||
          request.expectedRevision !== state.revision ||
          state.revision === null ||
          !['accepted', 'declined', 'revoked'].includes(request.decision)
        )
          throw Error('Invalid or outdated privacy decision');
        const pending = await readPending();
        if (request.decision === 'accepted') {
          if (blocked || pending !== undefined) throw Error('Privacy stop pending');
          await repository.decide(request);
          return get();
        }
        if (pending !== undefined) throw Error('Recover pending privacy stop first');
        blocked = true;
        const marker = {
          version: request.version,
          expectedRevision: request.expectedRevision,
          decision: request.decision,
        };
        try {
          await storage.set({ [key]: marker });
          const saved = await readPending();
          if (
            !validPending(saved) ||
            Object.keys(marker).some((field) => saved[field] !== marker[field])
          )
            throw Error('Privacy stop marker not persisted');
        } catch (error) {
          await stop();
          throw error;
        }
        return finish(marker);
      });
    },
    recover() {
      return exclusive(async () => {
        const pending = await readPending();
        if (pending === undefined) {
          if (blocked) throw Error('Privacy stop must be retried');
          return get();
        }
        return finish(pending);
      });
    },
  });
}
