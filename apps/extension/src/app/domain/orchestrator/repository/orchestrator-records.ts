import type {
  OrchestratorRecords,
  OrchestratorRecordsOptions,
  OrchestratorRoot,
  RecordChange,
  RecordEntry,
  RecordKind,
  RecordsReadTransaction,
  RecordsWriteTransaction,
} from './orchestrator-records.type';

// Internal transaction adapter, not an RPC surface. Migration must provision the root
// and validate relationships before this repository can be exposed to the UI.
export function createOrchestratorRecords({
  admission,
  lifecycle,
  vault,
  lockApi,
}: OrchestratorRecordsOptions): OrchestratorRecords {
  const namespaces = {
    project: 'orchestrator-project',
    task: 'orchestrator-task',
    summaries: 'orchestrator-summaries',
  };
  const rootNamespace = 'orchestrator-control';
  const rootId = 'root';
  const clone = <T>(value: T) => structuredClone(value);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const validId = (id: unknown): id is string =>
    typeof id === 'string' && id.length > 0 && id.length <= 100;

  const record = (value: unknown): Record<string, unknown> | null =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;

  function validateRoot(input: unknown): OrchestratorRoot {
    const root = record(input);
    if (
      root?.version !== 1 ||
      typeof root.generation !== 'number' ||
      !Number.isSafeInteger(root.generation) ||
      root.generation < 0 ||
      !Array.isArray(root.projectIds) ||
      root.projectIds.length > 50 ||
      !root.projectIds.every(validId) ||
      new Set(root.projectIds).size !== root.projectIds.length
    )
      throw Error('Protected Orchestrator root missing or invalid');
    return { version: 1, generation: root.generation, projectIds: root.projectIds };
  }

  async function run<T>(
    revision: number,
    writable: boolean,
    action: (tx: RecordsWriteTransaction) => T | Promise<T>,
  ): Promise<T> {
    if (!Number.isSafeInteger(revision) || revision <= 0) throw Error('Invalid consent revision');
    const check = async () => {
      if (!(await admission.authorize(revision))) throw Error('Orchestrator access not authorized');
    };
    return lockApi.request('auto-continue-orchestrator-records', async () => {
      await check();
      const storage = vault(() => lifecycle.authorize(revision));
      const rawRoot = await storage.get(rootNamespace, rootId);
      const root = validateRoot(rawRoot);
      const projectIds = new Set(root.projectIds);
      const cache = new Map<string, Promise<RecordEntry>>();
      let active = true;
      function requireActive() {
        if (!active) throw Error('Orchestrator transaction closed');
      }
      async function entry(kind: RecordKind, id: string) {
        requireActive();
        if (!Object.hasOwn(namespaces, kind) || !validId(id))
          throw Error('Invalid Orchestrator record key');
        const namespace = namespaces[kind];
        const key = JSON.stringify([kind, id]);
        if (!cache.has(key)) {
          cache.set(
            key,
            storage.get(namespace, id).then((expected) => ({
              namespace,
              id,
              expected,
              value: clone(expected),
            })),
          );
        }
        const item = await cache.get(key);
        requireActive();
        if (!item) throw Error('Orchestrator transaction entry missing');
        return item;
      }
      const tx = Object.freeze<RecordsWriteTransaction>({
        projectIds() {
          requireActive();
          return [...projectIds];
        },
        async get(kind, id) {
          return clone((await entry(kind, id)).value);
        },
        async put(kind, id, value) {
          if (!writable) throw Error('Read-only Orchestrator transaction');
          if (value === undefined) throw Error('Invalid Orchestrator record');
          const item = await entry(kind, id);
          if (kind === 'project') {
            if (record(value)?.id !== id) throw Error('Project ID mismatch');
            if (!projectIds.has(id) && projectIds.size >= 50) throw Error('Project limit reached');
            projectIds.add(id);
          }
          if (kind === 'task' && record(value)?.id !== id) throw Error('Task ID mismatch');
          if (
            kind === 'summaries' &&
            (!Array.isArray(value) ||
              value.length > 1000 ||
              value.some((row) => record(row)?.projectId !== id || !validId(record(row)?.id)) ||
              new Set(value.map((row) => record(row)?.id)).size !== value.length)
          )
            throw Error('Invalid Orchestrator summaries');
          item.value = clone(value);
        },
        async remove(kind, id) {
          if (!writable) throw Error('Read-only Orchestrator transaction');
          const item = await entry(kind, id);
          if (kind === 'project') projectIds.delete(id);
          item.value = undefined;
        },
      });
      let result;
      try {
        result = await action(tx);
      } finally {
        active = false;
      }
      await check();
      const changes: RecordChange[] = [];
      for (const pending of cache.values()) {
        const { namespace, id, expected, value } = await pending;
        if (!same(expected, value)) {
          changes.push(
            value === undefined
              ? { namespace, id, expected, remove: true }
              : { namespace, id, expected, value },
          );
        }
      }
      const ids = [...projectIds];
      if (changes.length || !same(ids, root.projectIds)) {
        if (root.generation >= Number.MAX_SAFE_INTEGER)
          throw Error('Orchestrator generation exhausted');
        changes.push({
          namespace: rootNamespace,
          id: rootId,
          expected: rawRoot,
          value: { version: 1, generation: root.generation + 1, projectIds: ids },
        });
        await storage.batch(changes);
      } else if (!same(await storage.get(rootNamespace, rootId), rawRoot)) {
        throw Error('Orchestrator read generation conflict');
      }
      await check();
      return result;
    });
  }

  return Object.freeze({
    read: <T>(revision: number, action: (tx: RecordsReadTransaction) => T | Promise<T>) =>
      run(revision, false, action),
    write: <T>(revision: number, action: (tx: RecordsWriteTransaction) => T | Promise<T>) =>
      run(revision, true, action),
  });
}
