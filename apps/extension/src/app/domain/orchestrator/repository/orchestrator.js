'use strict';

function orchestratorRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function orchestratorTransaction(db, mode, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['projects', 'tasks', 'summaries'], mode);
    let result;
    let failure;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || Error('Transaction aborted'));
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
function orchestratorStoreApi(db) {
  function run(mode, action) {
    return orchestratorTransaction(db, mode, (tx) => {
      const projects = tx.objectStore('projects');
      const tasks = tx.objectStore('tasks');
      const summaries = tx.objectStore('summaries');
      return action({
        projects: () => orchestratorRequest(projects.getAll()),
        project: (id) => orchestratorRequest(projects.get(id)),
        task: (id) => orchestratorRequest(tasks.get(id)),
        summaries: (id) => orchestratorRequest(summaries.index('projectId').getAll(id)),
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
function protectedOrchestratorStoreApi(records, revision, authorize, request = fetch) {
  let closed = false;
  async function check() {
    if (closed || !(await authorize(revision))) throw Error('Orchestrator access not authorized');
  }
  async function run(mode, action) {
    await check();
    const result = await records[mode](revision, async (tx) => {
      async function summaries(id) {
        const rows = await tx.get('summaries', id);
        if (!tx.projectIds().includes(id)) {
          if (rows !== undefined) throw Error('Orchestrator summary directory mismatch');
          return [];
        }
        if (!Array.isArray(rows)) throw Error('Protected Orchestrator summaries missing');
        return rows;
      }
      return action({
        async projects() {
          const rows = [];
          for (const id of tx.projectIds()) {
            const row = await tx.get('project', id);
            if (row?.id !== id) throw Error('Protected Orchestrator project missing');
            rows.push(row);
          }
          return rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        },
        project: (id) => tx.get('project', id),
        task: (id) => tx.get('task', id),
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
          const previous = await tx.get('task', value.id);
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
    });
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
