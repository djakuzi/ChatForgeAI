import type {
  PrivacyDecisionRequest,
  PrivacyLifecycle,
  PrivacyLifecycleOptions,
  PrivacyLifecycleState,
  PrivacyRecoveryRequest,
  PrivacyStopMarker,
} from '../type';

// The worker owns this coordinator. The stop callback must drain all admitted work,
// clear queued starts and confirm cancellation without deleting uncertain-send records.
// Lock order: lifecycle -> settings migration -> vault storage. Read-only gate never locks.
export function createPrivacyLifecycle({
  repository,
  storage,
  quiesce,
  reset = async () => true,
  lockApi = navigator.locks,
}: PrivacyLifecycleOptions): PrivacyLifecycle {
  const key = 'privacyStopPending';
  let blocked = false;
  let unsavedStop: PrivacyStopMarker | null = null;
  const exclusive = <T>(action: () => Promise<T>) =>
    lockApi.request('auto-continue-privacy-lifecycle', action);
  const readPending = async () => (await storage.get(key))[key];

  function validPending(input: unknown): input is PrivacyStopMarker {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
    const value = input as Record<string, unknown>;
    return (
      typeof value.version === 'string' &&
      (value.decision === 'declined' || value.decision === 'revoked') &&
      typeof value.expectedRevision === 'number' &&
      Number.isSafeInteger(value.expectedRevision) &&
      value.expectedRevision >= 0
    );
  }
  async function get(): Promise<PrivacyLifecycleState> {
    const state = await repository.get();
    const pending = await readPending();
    return { ...state, stopPending: blocked || pending !== undefined };
  }
  async function authorize(revision?: number) {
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

  async function persist(pending: PrivacyStopMarker) {
    await storage.set({ [key]: pending });
    const saved = await readPending();
    if (
      !validPending(saved) ||
      Object.entries(pending).some(
        ([field, value]) => (saved as Record<string, unknown>)[field] !== value,
      )
    )
      throw Error('Privacy stop marker not persisted');
  }

  async function resetStoppedRuntime() {
    if ((await reset()) !== true) throw Error('Privacy runtime reset not confirmed');
  }

  async function finish(pending: unknown) {
    blocked = true;
    if (!validPending(pending)) throw Error('Invalid privacy stop marker');
    unsavedStop = pending;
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
    await resetStoppedRuntime();
    await storage.remove(key);
    if ((await readPending()) !== undefined) throw Error('Privacy stop marker not cleared');
    unsavedStop = null;
    blocked = false;
    return get();
  }

  return Object.freeze({
    get,
    authorize,
    decide(request: PrivacyDecisionRequest) {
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
          // A policy upgrade can invalidate an old accepted revision without a
          // revoke marker. Drain that runtime before accepting the new version.
          if (state.status === 'required' && state.revision > 0) {
            await stop();
            await resetStoppedRuntime();
          }
          await repository.decide(request);
          return get();
        }
        if (pending !== undefined) throw Error('Recover pending privacy stop first');
        blocked = true;
        const marker: PrivacyStopMarker = {
          version: request.version,
          expectedRevision: request.expectedRevision,
          decision: request.decision,
        };
        unsavedStop = marker;
        try {
          await persist(marker);
        } catch (error) {
          await stop();
          throw error;
        }
        return finish(marker);
      });
    },
    recover(request?: PrivacyRecoveryRequest) {
      return exclusive(async () => {
        const state = await repository.get();
        if (
          request &&
          (request.version !== state.policyVersion || request.expectedRevision !== state.revision)
        )
          throw Error('Outdated privacy recovery request');
        let pending = await readPending();
        if (pending === undefined && unsavedStop) {
          const marker = unsavedStop;
          pending = marker;
          await persist(marker);
        }
        if (pending === undefined) {
          if (blocked) throw Error('Privacy stop must be retried');
          return get();
        }
        return finish(pending);
      });
    },
  });
}
