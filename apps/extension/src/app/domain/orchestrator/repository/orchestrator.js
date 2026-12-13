'use strict';

/**
 * @template T
 * @param {IDBRequest<T>} request
 * @returns {Promise<T>}
 */
function orchestratorRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * @template T
 * @param {IDBDatabase} db
 * @param {IDBTransactionMode} mode
 * @param {(tx: IDBTransaction) => T | Promise<T>} action
 * @returns {Promise<T>}
 */
function orchestratorTransaction(db, mode, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['projects', 'tasks', 'summaries'], mode);
    /** @type {T} */
    let result;
    /** @type {unknown} */
    let failure;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || Error('Transaction aborted'));
    /** @param {unknown} error */
    function abort(error) {
      failure = error;
      try {
        tx.abort();
      } catch {
        reject(error);
      }
    }
    try {
      Promise.resolve(action(tx)).then((value) => {
        result = value;
      }, abort);
    } catch (error) {
      abort(error);
    }
  });
}

/** @returns {Promise<import('./orchestrator.type').OrchestratorRepository>} */
function openOrchestratorStore() {
  const request = indexedDB.open('auto-continue-orchestrator', 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    db.createObjectStore('projects', { keyPath: 'id' });
    db.createObjectStore('tasks', { keyPath: 'id' });
    db.createObjectStore('summaries', { keyPath: 'id' }).createIndex('projectId', 'projectId');
  };
  return new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Close other Orchestrator tabs to upgrade storage'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(orchestratorStoreApi(db));
    };
  });
}

// Keep business transitions independent of the persistence implementation.
/** @param {IDBDatabase} db */
function orchestratorStoreApi(db) {
  /**
   * @template T
   * @param {IDBTransactionMode} mode
   * @param {(tx: import('./orchestrator.type').OrchestratorWriteTransaction) => T | Promise<T>} action
   * @returns {Promise<T>}
   */
  function run(mode, action) {
    return orchestratorTransaction(db, mode, (tx) => {
      const projects = tx.objectStore('projects');
      const tasks = tx.objectStore('tasks');
      const summaries = tx.objectStore('summaries');
      // Legacy IndexedDB records use the existing persisted schema; these
      // assertions are a compatibility boundary, not full record validation.
      return action({
        projects: () =>
          orchestratorRequest(
            /** @type {IDBRequest<import('./orchestrator.type').StoredOrchestratorProject[]>} */ (
              projects.getAll()
            ),
          ),
        project: (id) =>
          orchestratorRequest(
            /** @type {IDBRequest<import('./orchestrator.type').StoredOrchestratorProject | undefined>} */ (
              projects.get(id)
            ),
          ),
        task: (id) =>
          orchestratorRequest(
            /** @type {IDBRequest<import('../model.type').StoredOrchestratorTask | undefined>} */ (
              tasks.get(id)
            ),
          ),
        summaries: (id) =>
          orchestratorRequest(
            /** @type {IDBRequest<import('./orchestrator.type').TaskSummary[]>} */ (
              summaries.index('projectId').getAll(id)
            ),
          ),
        putProject: (value) => orchestratorRequest(projects.put(value)),
        putTask: (value) =>
          Promise.all([
            orchestratorRequest(tasks.put(value)),
            orchestratorRequest(summaries.put(orchestratorSummary(value))),
          ]),
        removeTask: (id) =>
          Promise.all([
            orchestratorRequest(tasks.delete(id)),
            orchestratorRequest(summaries.delete(id)),
          ]),
        removeProject: (id) => orchestratorRequest(projects.delete(id)),
      });
    });
  }
  return orchestratorBusinessApi({
    read: (action) => run('readonly', action),
    write: (action) => run('readwrite', action),
    close: () => db.close(),
  });
}

// Staged worker-owned adapter. Migration must finish before this API is exposed.
/**
 * @param {import('./orchestrator-records.type').OrchestratorRecords} records
 * @param {number} revision
 * @param {import('./orchestrator-records.type').RecordsAuthorization} authorize
 * @param {import('../../../../core/integrations/github/type').GitHubRequest} [request]
 */
function protectedOrchestratorStoreApi(records, revision, authorize, request = fetch) {
  let closed = false;
  async function check() {
    if (closed || !(await authorize(revision))) throw Error('Orchestrator access not authorized');
  }
  /**
   * @template T
   * @param {'read' | 'write'} mode
   * @param {(tx: import('./orchestrator.type').OrchestratorWriteTransaction) => T | Promise<T>} action
   * @returns {Promise<T>}
   */
  async function run(mode, action) {
    await check();
    /**
     * @param {import('./orchestrator-records.type').RecordsWriteTransaction} tx
     */
    const adapt = async (tx) => {
      /**
       * @param {string} id
       * @returns {Promise<import('./orchestrator.type').TaskSummary[]>}
       */
      async function summaries(id) {
        const rows = await tx.get('summaries', id);
        if (!tx.projectIds().includes(id)) {
          if (rows !== undefined) throw Error('Orchestrator summary directory mismatch');
          return [];
        }
        if (!Array.isArray(rows)) throw Error('Protected Orchestrator summaries missing');
        return /** @type {import('./orchestrator.type').TaskSummary[]} */ (rows);
      }
      // Migration provisions these records; keep the existing identity checks.
      // The assertions do not validate every persisted domain field.
      return action({
        async projects() {
          const rows = [];
          for (const id of tx.projectIds()) {
            const row =
              /** @type {import('./orchestrator.type').StoredOrchestratorProject | undefined} */ (
                await tx.get('project', id)
              );
            if (row?.id !== id) throw Error('Protected Orchestrator project missing');
            rows.push(row);
          }
          return rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        },
        project: async (id) =>
          /** @type {import('./orchestrator.type').StoredOrchestratorProject | undefined} */ (
            await tx.get('project', id)
          ),
        task: async (id) =>
          /** @type {import('../model.type').StoredOrchestratorTask | undefined} */ (
            await tx.get('task', id)
          ),
        summaries,
        async putProject(value) {
          if (!tx.projectIds().includes(value.id)) {
            if ((await tx.get('project', value.id)) !== undefined)
              throw Error('Orchestrator project directory mismatch');
            if ((await tx.get('summaries', value.id)) !== undefined)
              throw Error('Orchestrator summary directory mismatch');
            await tx.put('summaries', value.id, []);
          }
          await tx.put('project', value.id, value);
        },
        async putTask(value) {
          const rows = await summaries(value.projectId);
          const index = rows.findIndex((row) => row.id === value.id);
          const previous =
            /** @type {import('../model.type').StoredOrchestratorTask | undefined} */ (
              await tx.get('task', value.id)
            );
          if (
            !tx.projectIds().includes(value.projectId) ||
            (previous !== undefined && previous.projectId !== value.projectId) ||
            (index === -1) !== (previous === undefined)
          )
            throw Error('Orchestrator task directory mismatch');
          const summary = orchestratorSummary(value);
          if (index === -1) rows.push(summary);
          else rows[index] = summary;
          await tx.put('task', value.id, value);
          await tx.put('summaries', value.projectId, rows);
        },
        async removeTask(id, projectId) {
          const rows = await summaries(projectId);
          if (!rows.some((row) => row.id === id))
            throw Error('Protected Orchestrator summary missing');
          await tx.remove('task', id);
          await tx.put(
            'summaries',
            projectId,
            rows.filter((row) => row.id !== id),
          );
        },
        async removeProject(id) {
          if ((await summaries(id)).length) throw Error('Orchestrator project is not empty');
          await tx.remove('summaries', id);
          await tx.remove('project', id);
        },
      });
    };
    const result =
      mode === 'write'
        ? await records.write(revision, adapt)
        : await records.read(revision, (tx) =>
            adapt(
              /** @type {import('./orchestrator-records.type').RecordsWriteTransaction} */ (tx),
            ),
          );
    await check();
    return result;
  }
  return orchestratorBusinessApi({
    read: (action) => run('read', action),
    write: (action) => run('write', action),
    close: () => (closed = true),
    checkExternal: check,
    request,
  });
}
