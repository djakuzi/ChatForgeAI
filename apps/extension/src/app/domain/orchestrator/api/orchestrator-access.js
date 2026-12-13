'use strict';

// Worker-only service. Never expose raw storage, transactions or arbitrary methods.
/**
 * @param {import('./orchestrator-access.type').OrchestratorAccessOptions} options
 * @returns {import('./orchestrator-access.type').OrchestratorAccess}
 */
function createOrchestratorAccess({ admission, openStore, advanceMigration }) {
  /**
   * @param {unknown} value
   * @param {number} limit
   */
  const text = (value, limit) =>
    typeof value === 'string' && value.length > 0 && value.length <= limit;
  /** @typedef {(value: unknown) => boolean} Validator */
  /** @type {Validator} */
  const id = (value) => text(value, 100);
  /** @type {Validator} */
  const step = (value) =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 1001;
  /** @type {Validator} */
  const version = (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
  /** @type {Validator} */
  const token = (value) => text(value, 100);
  /** @type {Validator} */
  const boolean = (value) => typeof value === 'boolean';
  /** @type {Validator} */
  const project = (value) =>
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    'confirmedMembership' in value &&
    value.confirmedMembership === true &&
    JSON.stringify(value).length <= 512000;
  /** @type {(validate: Validator) => Validator} */
  const optional = (validate) => (value) => value === undefined || validate(value);
  /** @type {(validate: Validator) => Validator} */
  const nullable = (validate) => (value) => value === null || validate(value);
  /** @type {Readonly<Record<import('./orchestrator-access.type').AccessOperation, Validator[]>>} */
  const operations = Object.freeze({
    migrationAdvance: [],
    projects: [],
    tasks: [id],
    task: [id],
    saveProject: [project, optional(nullable(version))],
    enqueue: [id, id, (value) => text(value, 16000)],
    startNext: [id, optional(boolean)],
    checkPreflight: [id, step],
    claimAutoTurn: [id, step, token],
    finishAutoTurn: [id, token],
    accept: [id, (value) => text(value, 200000), optional(nullable(token))],
    verify: [id, step, (value) => text(value, 2000)],
    verifyGitHub: [id, step],
    recover: [
      id,
      step,
      (value) =>
        typeof value === 'string' && ['resume', 'rotate', 'reject_release'].includes(value),
      (value) => text(value, 2000),
    ],
    replaceSession: [id, step, (value) => text(value, 2000), (value) => value === true],
    cancel: [id, (value) => value === 0 || step(value), (value) => text(value, 64)],
    removeTask: [id],
    removeProject: [id, version],
  });
  /** @type {Set<AbortController>} */
  const pending = new Set();
  let stopped = false;

  /** @param {unknown} revision */
  async function check(revision) {
    if (
      stopped ||
      typeof revision !== 'number' ||
      !Number.isSafeInteger(revision) ||
      revision <= 0 ||
      !(await admission.authorize(revision)) ||
      stopped
    )
      throw Error('Orchestrator access not authorized');
    return revision;
  }

  /**
   * @param {unknown} revision
   * @param {unknown} operation
   * @param {unknown} args
   */
  async function execute(revision, operation, args) {
    if (typeof operation !== 'string' || !Object.hasOwn(operations, operation))
      throw Error('Unknown Orchestrator operation');
    const name = /** @type {import('./orchestrator-access.type').AccessOperation} */ (operation);
    const validators = operations[name];
    if (
      !Array.isArray(args) ||
      args.length > validators.length ||
      !validators.every((validate, index) => validate(args[index]))
    )
      throw Error('Invalid Orchestrator arguments');
    if (stopped || pending.size >= 8) throw Error('Orchestrator unavailable');
    const controller = new AbortController();
    pending.add(controller);
    /** @type {import('../repository/orchestrator.type').OrchestratorRepository | undefined} */
    let store;
    try {
      const admittedRevision = await check(revision);
      if (name === 'migrationAdvance') {
        if (typeof advanceMigration !== 'function')
          throw Error('Orchestrator migration unavailable');
        const raw = await advanceMigration(admittedRevision, controller.signal);
        await check(revision);
        const status =
          raw && typeof raw === 'object' ? /** @type {Record<string, unknown>} */ (raw) : null;
        if (
          typeof status?.phase !== 'string' ||
          !['copying', 'verifying', 'cleaning', 'ready'].includes(status.phase) ||
          status.ready !== (status.phase === 'ready')
        )
          throw Error('Invalid Orchestrator migration status');
        return { phase: status.phase, ready: status.ready };
      }
      store = await openStore(admittedRevision, controller.signal);
      await check(revision);
      // The allowlist and per-position validators above are the runtime boundary.
      // Dispatch only their validated operation/argument combinations.
      const call = /** @type {import('./orchestrator-access.type').RepositoryCall} */ ([
        name,
        ...args,
      ]);
      const result = await dispatchOrchestratorRepository(store, call);
      await check(revision);
      return result;
    } catch (error) {
      await check(revision);
      throw error;
    } finally {
      try {
        store?.close();
      } finally {
        pending.delete(controller);
      }
    }
  }

  return Object.freeze({
    execute,
    // Stop admission immediately. Pending external work must settle before reset.
    stop() {
      stopped = true;
      for (const controller of pending) controller.abort();
      return pending.size === 0;
    },
    reset() {
      if (!stopped || pending.size) return false;
      stopped = false;
      return true;
    },
  });
}

/**
 * @param {import('../repository/orchestrator.type').OrchestratorRepository} store
 * @param {import('./orchestrator-access.type').RepositoryCall} call
 * @returns {Promise<unknown>}
 */
function dispatchOrchestratorRepository(store, call) {
  switch (call[0]) {
    case 'projects':
      return store.projects();
    case 'tasks':
      return store.tasks(call[1]);
    case 'task':
      return store.task(call[1]);
    case 'saveProject':
      return store.saveProject(call[1], call[2]);
    case 'enqueue':
      return store.enqueue(call[1], call[2], call[3]);
    case 'startNext':
      return store.startNext(call[1], call[2]);
    case 'checkPreflight':
      return store.checkPreflight(call[1], call[2]);
    case 'claimAutoTurn':
      return store.claimAutoTurn(call[1], call[2], call[3]);
    case 'finishAutoTurn':
      return store.finishAutoTurn(call[1], call[2]);
    case 'accept':
      return store.accept(call[1], call[2], call[3]);
    case 'verify':
      return store.verify(call[1], call[2], call[3]);
    case 'verifyGitHub':
      return store.verifyGitHub(call[1], call[2]);
    case 'recover':
      return store.recover(call[1], call[2], call[3], call[4]);
    case 'replaceSession':
      return store.replaceSession(call[1], call[2], call[3], call[4]);
    case 'cancel':
      return store.cancel(call[1], call[2], call[3]);
    case 'removeTask':
      return store.removeTask(call[1]);
    case 'removeProject':
      return store.removeProject(call[1], call[2]);
    default:
      throw Error('Unknown Orchestrator operation');
  }
}

/**
 * @param {import('./orchestrator-access.type').OrchestratorMessageRuntime} runtime
 * @param {import('./orchestrator-access.type').OrchestratorAccess} access
 */
function registerOrchestratorMessages(runtime, access) {
  const page = runtime.getURL('orchestrator.html');
  runtime.onMessage.addListener((raw, sender, respond) => {
    const message =
      raw && typeof raw === 'object' ? /** @type {Record<string, unknown>} */ (raw) : null;
    if (message?.type !== 'ORCHESTRATOR_DATA') return;
    if (
      sender.id !== runtime.id ||
      (sender.url || '').split('#')[0] !== page ||
      (sender.frameId !== undefined && sender.frameId !== 0) ||
      (sender.documentLifecycle && sender.documentLifecycle !== 'active')
    )
      return;
    Promise.resolve()
      .then(() => access.execute(message.privacyRevision, message.operation, message.args))
      .then(
        (result) => respond({ ok: true, result: result ?? null }),
        (error) => {
          /** @type {unknown} */
          const failure = error;
          const detail =
            failure && typeof failure === 'object'
              ? /** @type {Record<string, unknown>} */ (failure)
              : null;
          if (message.operation === 'migrationAdvance') {
            /** @type {NonNullable<Extract<import('./orchestrator-access.type').OrchestratorDataReply, {ok: false}>['code']>} */
            let code = 'migration_failed';
            if (detail?.name === 'QuotaExceededError') code = 'migration_quota';
            else if (detail?.message === 'Vault encryption budget exhausted')
              code = 'migration_budget';
            else if (
              [
                'Close legacy Orchestrator tabs before migration',
                'Vault data database blocked',
              ].includes(typeof detail?.message === 'string' ? detail.message : '')
            )
              code = 'migration_blocked';
            respond({ ok: false, reason: 'Orchestrator migration failed', code });
            return;
          }
          respond({ ok: false, reason: String(detail?.message || failure).slice(0, 1000) });
        },
      );
    return true;
  });
}
