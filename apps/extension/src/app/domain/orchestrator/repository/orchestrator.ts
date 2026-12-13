import type { GitHubRequest } from '../../../../core/integrations/github/type';
import type { StoredOrchestratorTask } from '../model.type';
import { orchestratorBusinessApi, orchestratorSummary } from './business-api';
import type {
  OrchestratorRecords,
  RecordsAuthorization,
  RecordsWriteTransaction,
} from './orchestrator-records.type';
import type {
  OrchestratorRepository,
  OrchestratorWriteTransaction,
  StoredOrchestratorProject,
  TaskSummary,
} from './orchestrator.type';

function orchestratorRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function orchestratorTransaction<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  action: (tx: IDBTransaction) => T | Promise<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['projects', 'tasks', 'summaries'], mode);
    let result: T;
    let failure: unknown;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || Error('Transaction aborted'));
    function abort(error: unknown) {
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

export function openOrchestratorStore(): Promise<OrchestratorRepository> {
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
export function orchestratorStoreApi(db: IDBDatabase): OrchestratorRepository {
  function run<T>(
    mode: IDBTransactionMode,
    action: (tx: OrchestratorWriteTransaction) => T | Promise<T>,
  ): Promise<T> {
    return orchestratorTransaction(db, mode, (tx) => {
      const projects = tx.objectStore('projects');
      const tasks = tx.objectStore('tasks');
      const summaries = tx.objectStore('summaries');
      // Legacy IndexedDB records use the existing persisted schema; these
      // assertions are a compatibility boundary, not full record validation.
      return action({
        projects: () =>
          orchestratorRequest(projects.getAll() as IDBRequest<StoredOrchestratorProject[]>),
        project: (id) =>
          orchestratorRequest(
            projects.get(id) as IDBRequest<StoredOrchestratorProject | undefined>,
          ),
        task: (id) =>
          orchestratorRequest(
            tasks.get(id) as IDBRequest<StoredOrchestratorTask | undefined>,
          ),
        summaries: (id) =>
          orchestratorRequest(
            summaries.index('projectId').getAll(id) as IDBRequest<TaskSummary[]>,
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
export function protectedOrchestratorStoreApi(
  records: OrchestratorRecords,
  revision: number,
  authorize: RecordsAuthorization,
  request: GitHubRequest = fetch,
): OrchestratorRepository {
  let closed = false;
  async function check() {
    if (closed || !(await authorize(revision))) throw Error('Orchestrator access not authorized');
  }
  async function run<T>(
    mode: 'read' | 'write',
    action: (tx: OrchestratorWriteTransaction) => T | Promise<T>,
  ): Promise<T> {
    await check();
    const adapt = async (tx: RecordsWriteTransaction) => {
      async function summaries(id: string): Promise<TaskSummary[]> {
        const rows = await tx.get('summaries', id);
        if (!tx.projectIds().includes(id)) {
          if (rows !== undefined) throw Error('Orchestrator summary directory mismatch');
          return [];
        }
        if (!Array.isArray(rows)) throw Error('Protected Orchestrator summaries missing');
        return rows as TaskSummary[];
      }
      // Migration provisions these records; keep the existing identity checks.
      // The assertions do not validate every persisted domain field.
      return action({
        async projects() {
          const rows = [];
          for (const id of tx.projectIds()) {
            const row = (await tx.get('project', id)) as StoredOrchestratorProject | undefined;
            if (row?.id !== id) throw Error('Protected Orchestrator project missing');
            rows.push(row);
          }
          return rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        },
        project: async (id) =>
          (await tx.get('project', id)) as StoredOrchestratorProject | undefined,
        task: async (id) =>
          (await tx.get('task', id)) as StoredOrchestratorTask | undefined,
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
          const previous = (await tx.get('task', value.id)) as StoredOrchestratorTask | undefined;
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
        : await records.read(revision, (tx) => adapt(tx as RecordsWriteTransaction));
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
