import type { RecordChange } from '../repository/orchestrator-records.type';
import type {
  LegacyMigration,
  LegacyMigrationOptions,
  MigrationCheck,
  MigrationHashes,
  MigrationKind,
  MigrationManifest,
  MigrationRow,
  RowHash,
} from './migration.type';

type MigrationCopyItem = { namespace: string; id: string; value: unknown };

// Staged migration only. The caller must fence every legacy writer before invoking this
// coordinator. source.clearHashed must compare and clear all three stores atomically.
export function createOrchestratorMigration({
  admission,
  lifecycle,
  legacy,
  source,
  vault,
  lockApi,
}: LegacyMigrationOptions): LegacyMigration {
  const marker = 'orchestratorVaultState';
  const ns = 'orchestrator-control';
  const manifestId = 'migration';
  const rootId = 'root';
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const validId = (id: unknown): id is string =>
    typeof id === 'string' && id.length > 0 && id.length <= 100;
  const order = (a: RowHash, b: RowHash) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const record = (value: unknown): Record<string, unknown> | null =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;

  const encoder = new TextEncoder();
  async function hash(value: unknown) {
    const bytes = encoder.encode(JSON.stringify(value));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
      '',
    );
  }

  const kinds: MigrationKind[] = ['projects', 'tasks', 'summaries'];
  const projection = (row: Record<string, unknown>) => ({
    id: row.id,
    projectId: row.projectId,
    order: row.order,
    createdAt: row.createdAt,
    title: row.title,
    state: row.state,
    agentId: row.agentId,
    step: row.step,
  });

  async function fingerprint(hashes: MigrationHashes) {
    const ordered: Record<MigrationKind, string[]> = { projects: [], tasks: [], summaries: [] };
    for (const kind of kinds) ordered[kind] = hashes[kind].sort(order).map((row) => row.hash);
    return hash(ordered);
  }

  async function* pages(kind: MigrationKind, check: MigrationCheck) {
    let after: string | null = null;
    do {
      await check();
      const page = await source.page(kind, after);
      if (!Array.isArray(page?.rows) || page.rows.length > 100)
        throw Error('Invalid legacy Orchestrator page');
      let last: string | null = after;
      for (const row of page.rows) {
        if (!validId(row?.id) || (last !== null && row.id <= last))
          throw Error('Invalid legacy Orchestrator record order');
        last = row.id;
      }
      if (page.next !== null && (!page.rows.length || page.next !== last))
        throw Error('Invalid legacy Orchestrator cursor');
      yield page.rows;
      after = page.next;
    } while (after !== null);
  }

  async function scan(
    check: MigrationCheck,
    copy: ((changes: MigrationCopyItem[]) => Promise<void>) | null = null,
  ): Promise<MigrationManifest> {
    const hashes: MigrationHashes = { projects: [], tasks: [], summaries: [] };
    const projectIds = new Set<string>();
    const tasks = new Map<string, string>();
    const counts = new Map<string, number>();
    const buckets = new Map<string, MigrationRow[]>();
    for (const kind of kinds) {
      for await (const rows of pages(kind, check)) {
        const changes: MigrationCopyItem[] = [];
        for (const row of rows) {
          await check();
          if (kind === 'projects') {
            if (projectIds.size >= 50) throw Error('Legacy project limit exceeded');
            projectIds.add(row.id);
            if (copy) buckets.set(row.id, []);
            changes.push({ namespace: 'orchestrator-project', id: row.id, value: row });
          } else if (kind === 'tasks') {
            if (
              typeof row.projectId !== 'string' ||
              !projectIds.has(row.projectId) ||
              typeof row.prompt !== 'string'
            )
              throw Error('Invalid legacy Orchestrator relationships');
            const count = (counts.get(row.projectId) || 0) + 1;
            if (count > 1000) throw Error('Legacy task history limit exceeded');
            counts.set(row.projectId, count);
            tasks.set(row.id, await hash(projection({ ...row, title: row.prompt.slice(0, 160) })));
            changes.push({ namespace: 'orchestrator-task', id: row.id, value: row });
          } else {
            if (
              typeof row.projectId !== 'string' ||
              !projectIds.has(row.projectId) ||
              tasks.get(row.id) !== (await hash(projection(row)))
            )
              throw Error('Inconsistent legacy Orchestrator summary');
            tasks.delete(row.id);
            if (copy) {
              const bucket = buckets.get(row.projectId);
              if (!bucket) throw Error('Invalid legacy Orchestrator relationships');
              bucket.push(row);
            }
          }
          hashes[kind].push({ id: row.id, hash: await hash(row) });
        }
        if (copy && changes.length) await copy(changes);
      }
    }
    if (tasks.size) throw Error('Invalid legacy Orchestrator relationships');
    if (copy) {
      for (const [id, value] of buckets)
        await copy([{ namespace: 'orchestrator-summaries', id, value }]);
    }
    return { version: 2, digest: await fingerprint(hashes), projectIds: [...projectIds] };
  }

  async function isEmpty(check: MigrationCheck) {
    for (const kind of kinds) {
      await check();
      const page = await source.page(kind, null, 1);
      if (page.rows.length) return false;
      if (page.next !== null) throw Error('Invalid legacy Orchestrator cursor');
    }
    return true;
  }

  async function migrate(revision: number) {
    if (!Number.isSafeInteger(revision) || revision <= 0) throw Error('Invalid consent revision');
    const check = async () => {
      if (!(await admission.authorize(revision))) throw Error('Orchestrator access not authorized');
    };
    return lockApi.request('auto-continue-orchestrator-records', async () => {
      await check();
      const flags = await legacy.get([
        marker,
        'settingsVaultState',
        'managerVaultState',
        'smartJournalVaultState',
      ]);
      const state = flags[marker];
      if (
        state !== undefined &&
        (typeof state !== 'string' || !['copying', 'committing', 'ready'].includes(state))
      )
        throw Error('Invalid Orchestrator migration marker');
      const storage = vault(() => lifecycle.authorize(revision));
      await storage.initialize({
        allowCreate:
          state === undefined &&
          flags.settingsVaultState === undefined &&
          flags.managerVaultState === undefined &&
          flags.smartJournalVaultState === undefined,
      });
      if (state === 'ready') {
        const root = record(await storage.get(ns, rootId));
        if (
          root?.version !== 1 ||
          typeof root.generation !== 'number' ||
          !Number.isSafeInteger(root.generation)
        )
          throw Error('Protected Orchestrator root missing');
        await check();
        return;
      }

      let manifest = await storage.get(ns, manifestId);
      if (state === undefined || state === 'copying') {
        const expected = await scan(check);
        if (manifest === undefined && state === undefined) {
          await check();
          await storage.batch([
            { namespace: ns, id: manifestId, expected: undefined, value: expected },
          ]);
          manifest = expected;
        }
        if (!same(manifest, expected)) throw Error('Legacy Orchestrator source changed');
        await check();
        if (state === undefined) await legacy.set({ [marker]: 'copying' });
        const copied = await scan(check, async (items) => {
          const changes: RecordChange[] = [];
          for (const item of items) {
            const previous = await storage.get(item.namespace, item.id);
            if (previous === undefined) changes.push({ ...item, expected: undefined });
            else if (!same(previous, item.value))
              throw Error('Protected migration record conflict');
          }
          if (changes.length) await storage.batch(changes);
        });
        if (!same(copied, manifest)) throw Error('Legacy Orchestrator source changed');
        const root = { version: 1, generation: 0, projectIds: copied.projectIds };
        const previous = await storage.get(ns, rootId);
        if (previous === undefined)
          await storage.batch([{ namespace: ns, id: rootId, expected: undefined, value: root }]);
        else if (!same(previous, root)) throw Error('Protected Orchestrator root conflict');
      }
      const saved = record(manifest);
      if (
        saved?.version !== 2 ||
        typeof saved.digest !== 'string' ||
        !Array.isArray(saved.projectIds) ||
        !saved.projectIds.every(validId)
      )
        throw Error('Protected Orchestrator migration manifest missing');
      const root = await storage.get(ns, rootId);
      if (!same(root, { version: 1, generation: 0, projectIds: saved.projectIds }))
        throw Error('Protected Orchestrator migration root mismatch');
      const hashes: MigrationHashes = { projects: [], tasks: [], summaries: [] };
      const taskIds = new Set<string>();
      for (const id of saved.projectIds) {
        await check();
        const project = record(await storage.get('orchestrator-project', id));
        if (project?.id !== id) throw Error('Protected Orchestrator project missing');
        hashes.projects.push({ id, hash: await hash(project) });
        const rows = await storage.get('orchestrator-summaries', id);
        if (!Array.isArray(rows) || rows.length > 1000)
          throw Error('Protected Orchestrator summaries missing or invalid');
        for (const row of rows) {
          await check();
          if (!validId(row?.id) || row.projectId !== id || taskIds.has(row.id))
            throw Error('Invalid protected Orchestrator summary');
          taskIds.add(row.id);
          const task = record(await storage.get('orchestrator-task', row.id));
          if (!task || task.id !== row.id || task.projectId !== id)
            throw Error('Invalid legacy Orchestrator records: protected task missing');
          hashes.tasks.push({ id: row.id, hash: await hash(task) });
          hashes.summaries.push({ id: row.id, hash: await hash(row) });
        }
      }
      if ((await fingerprint(hashes)) !== saved.digest)
        throw Error('Protected Orchestrator migration verification failed');
      if (state !== 'committing') {
        await check();
        await legacy.set({ [marker]: 'committing' });
      }
      // An empty source alone is not evidence that the verified cleanup committed.
      if (state !== 'committing' || !(await source.cleanupReceipt()))
        await source.clearHashed(hashes, check, hash);
      await check();
      if (!(await source.cleanupReceipt()) || !(await isEmpty(check)))
        throw Error('Legacy Orchestrator cleanup failed');
      await legacy.set({ [marker]: 'ready' });
      await check();
    });
  }

  return Object.freeze({ migrate });
}
