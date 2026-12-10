'use strict';

// Staged migration only. The caller must fence every legacy writer before invoking this
// coordinator. source.clearVerified must compare and clear all three stores atomically.
function createOrchestratorMigration({ admission, lifecycle, legacy, source, vault, lockApi }) {
  const marker = 'orchestratorVaultState';
  const ns = 'orchestrator-control';
  const manifestId = 'migration';
  const rootId = 'root';
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const validId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 100;
  const order = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  function normalize(snapshot) {
    const data = {};
    for (const kind of ['projects', 'tasks', 'summaries']) {
      const rows = snapshot?.[kind];
      if (!Array.isArray(rows) || rows.some((row) => !validId(row?.id)))
        throw Error('Invalid legacy Orchestrator records');
      if (new Set(rows.map((row) => row.id)).size !== rows.length)
        throw Error('Duplicate legacy Orchestrator record');
      data[kind] = [...rows].sort(order);
    }
    const ids = new Set(data.projects.map((project) => project.id));
    if (ids.size > 50 || data.tasks.length !== data.summaries.length)
      throw Error('Invalid legacy Orchestrator relationships');
    const tasks = new Map(data.tasks.map((task) => [task.id, task]));
    const counts = new Map();
    for (const row of data.summaries) {
      const task = tasks.get(row.id);
      if (
        !task ||
        !ids.has(row.projectId) ||
        task.projectId !== row.projectId ||
        typeof task.prompt !== 'string' ||
        row.title !== task.prompt.slice(0, 160) ||
        ['order', 'createdAt', 'state', 'agentId', 'step'].some((key) => row[key] !== task[key])
      )
        throw Error('Inconsistent legacy Orchestrator summary');
      counts.set(row.projectId, (counts.get(row.projectId) || 0) + 1);
      if (counts.get(row.projectId) > 1000) throw Error('Legacy task history limit exceeded');
    }
    return data;
  }

  const encoder = new TextEncoder();
  async function hash(value) {
    const bytes = encoder.encode(JSON.stringify(value));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
      '',
    );
  }

  async function digest(data) {
    const hashes = {};
    for (const kind of ['projects', 'tasks', 'summaries']) {
      hashes[kind] = [];
      for (const row of data[kind]) hashes[kind].push(await hash(row));
    }
    return hash(hashes);
  }

  function records(data) {
    const rows = new Map(data.projects.map((project) => [project.id, []]));
    for (const summary of data.summaries) rows.get(summary.projectId).push(summary);
    return [
      ...data.projects.map((value) => ({ namespace: 'orchestrator-project', id: value.id, value })),
      ...data.tasks.map((value) => ({ namespace: 'orchestrator-task', id: value.id, value })),
      ...[...rows].map(([id, value]) => ({ namespace: 'orchestrator-summaries', id, value })),
    ];
  }

  async function migrate(revision) {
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
      if (![undefined, 'copying', 'committing', 'ready'].includes(state))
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
        const root = await storage.get(ns, rootId);
        if (root?.version !== 1 || !Number.isSafeInteger(root.generation))
          throw Error('Protected Orchestrator root missing');
        await check();
        return;
      }

      let manifest = await storage.get(ns, manifestId);
      if (state === undefined || state === 'copying') {
        const data = normalize(await source.snapshot());
        const expected = {
          version: 2,
          digest: await digest(data),
          projectIds: data.projects.map((project) => project.id),
        };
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
        // Bounded batches avoid sealing an entire task history in one transaction.
        const items = records(data);
        for (let offset = 0; offset < items.length; offset += 16) {
          await check();
          const changes = [];
          for (const item of items.slice(offset, offset + 16)) {
            const previous = await storage.get(item.namespace, item.id);
            if (previous === undefined) changes.push({ ...item, expected: undefined });
            else if (!same(previous, item.value))
              throw Error('Protected migration record conflict');
          }
          if (changes.length) await storage.batch(changes);
        }
        const root = { version: 1, generation: 0, projectIds: manifest.projectIds };
        const previous = await storage.get(ns, rootId);
        if (previous === undefined)
          await storage.batch([{ namespace: ns, id: rootId, expected: undefined, value: root }]);
        else if (!same(previous, root)) throw Error('Protected Orchestrator root conflict');
      }
      if (
        manifest?.version !== 2 ||
        typeof manifest.digest !== 'string' ||
        !Array.isArray(manifest.projectIds)
      )
        throw Error('Protected Orchestrator migration manifest missing');
      const root = await storage.get(ns, rootId);
      if (!same(root, { version: 1, generation: 0, projectIds: manifest.projectIds }))
        throw Error('Protected Orchestrator migration root mismatch');
      const hashes = { projects: [], tasks: [], summaries: [] };
      const taskIds = new Set();
      for (const id of manifest.projectIds) {
        await check();
        const project = await storage.get('orchestrator-project', id);
        if (project?.id !== id) throw Error('Protected Orchestrator project missing');
        hashes.projects.push(await hash(project));
        const rows = await storage.get('orchestrator-summaries', id);
        if (!Array.isArray(rows) || rows.length > 1000)
          throw Error('Protected Orchestrator summaries missing or invalid');
        for (const row of rows) {
          await check();
          if (!validId(row?.id) || row.projectId !== id || taskIds.has(row.id))
            throw Error('Invalid protected Orchestrator summary');
          taskIds.add(row.id);
          const task = await storage.get('orchestrator-task', row.id);
          if (task?.id !== row.id || task.projectId !== id)
            throw Error('Invalid legacy Orchestrator records: protected task missing');
          hashes.tasks.push({ id: row.id, hash: await hash(task) });
          hashes.summaries.push({ id: row.id, hash: await hash(row) });
        }
      }
      for (const kind of ['tasks', 'summaries'])
        hashes[kind] = hashes[kind].sort(order).map((row) => row.hash);
      if ((await hash(hashes)) !== manifest.digest)
        throw Error('Protected Orchestrator migration verification failed');
      const current = normalize(await source.snapshot());
      const empty = !current.projects.length && !current.tasks.length && !current.summaries.length;
      if (!(state === 'committing' && empty) && (await digest(current)) !== manifest.digest)
        throw Error('Legacy Orchestrator source changed');
      await check();
      if (state !== 'committing') {
        await legacy.set({ [marker]: 'committing' });
      }
      // A retry after atomic source removal must verify the protected manifest again.
      if (!empty) await source.clearVerified(current, check);
      await check();
      const remaining = normalize(await source.snapshot());
      if (remaining.projects.length || remaining.tasks.length || remaining.summaries.length)
        throw Error('Legacy Orchestrator cleanup failed');
      await legacy.set({ [marker]: 'ready' });
      await check();
    });
  }

  return Object.freeze({ migrate });
}
