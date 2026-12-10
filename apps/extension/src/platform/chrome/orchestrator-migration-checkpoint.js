'use strict';

// Staged internal API for a fresh v3 migration. The coordinator must initialize the vault,
// fence legacy writers and select the protocol before calling begin. Not a runtime RPC.
function createOrchestratorMigrationCheckpoint({ admission, lifecycle, vault, lockApi }) {
  const namespace = 'orchestrator-migration-v3';
  const kinds = ['projects', 'tasks', 'summaries'];
  const recordNamespaces = [
    'orchestrator-project',
    'orchestrator-task',
    'orchestrator-migration-summary',
  ];
  const limits = [50, 50000, 50000];
  const initial = () => ({
    version: 3,
    generation: 0,
    phase: 0,
    after: null,
    counts: [0, 0, 0],
  });
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  const id = (value) => typeof value === 'string' && value.length > 0 && value.length <= 100;
  const encoder = new TextEncoder();
  function validate(value) {
    if (
      value?.version !== 3 ||
      !Number.isSafeInteger(value.generation) ||
      value.generation < 0 ||
      value.generation > 100053 ||
      !Number.isInteger(value.phase) ||
      value.phase < 0 ||
      value.phase > 3 ||
      (value.after !== null && (!id(value.after) || value.phase === 3)) ||
      !Array.isArray(value.counts) ||
      value.counts.length !== 3 ||
      !value.counts.every(
        (count, index) =>
          Number.isSafeInteger(count) &&
          count >= 0 &&
          count <= limits[index] &&
          (index <= value.phase || count === 0),
      ) ||
      value.generation > value.counts.reduce((sum, count) => sum + count, 0) + value.phase ||
      (value.after !== null && value.counts[value.phase] === 0) ||
      (value.generation === 0 && !same(value, initial()))
    )
      throw Error('Invalid Orchestrator migration checkpoint');
    return value;
  }
  async function run(revision, action) {
    const check = async () => {
      if (
        !Number.isSafeInteger(revision) ||
        revision <= 0 ||
        !(await admission.authorize(revision))
      )
        throw Error('Orchestrator migration not authorized');
    };
    return lockApi.request('auto-continue-orchestrator-records', async () => {
      await check();
      const storage = vault(() => lifecycle.authorize(revision));
      const result = await action(storage, check);
      await check();
      return result;
    });
  }
  async function hash(bytes) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
      '',
    );
  }
  return Object.freeze({
    load(revision) {
      return run(revision, async (storage) => validate(await storage.get(namespace, 'checkpoint')));
    },
    begin(revision) {
      return run(revision, async (storage, check) => {
        if ((await storage.get(namespace, 'checkpoint')) !== undefined)
          throw Error('Orchestrator migration checkpoint already exists');
        const next = initial();
        await check();
        await storage.batch([{ namespace, id: 'checkpoint', expected: undefined, value: next }]);
        return next;
      });
    },
    append(revision, expected, page) {
      return run(revision, async (storage, check) => {
        const previous = validate(await storage.get(namespace, 'checkpoint'));
        if (!same(previous, expected)) throw Error('Orchestrator migration checkpoint conflict');
        if (
          previous.phase === 3 ||
          page?.kind !== kinds[previous.phase] ||
          page.after !== previous.after ||
          !Array.isArray(page.rows) ||
          page.rows.length > 16 ||
          (page.next !== null && (!page.rows.length || page.next !== page.rows.at(-1)?.id))
        )
          throw Error('Invalid Orchestrator migration page');

        const hashes = [];
        const changes = [];
        let last = previous.after;
        let size = 0;
        for (const row of page.rows) {
          if (!id(row?.id) || (last !== null && row.id <= last))
            throw Error('Invalid Orchestrator migration row order');
          last = row.id;
          const bytes = encoder.encode(JSON.stringify(row));
          size += bytes.byteLength;
          if (page.rows.length > 1 && size > 4 * 1024 * 1024)
            throw Error('Orchestrator migration page exceeds byte target');
          await check();
          hashes.push({ id: row.id, hash: await hash(bytes) });
          changes.push({
            namespace: recordNamespaces[previous.phase],
            id: row.id,
            expected: undefined,
            value: row,
          });
        }
        const counts = [...previous.counts];
        counts[previous.phase] += page.rows.length;
        const next = validate({
          version: 3,
          generation: previous.generation + 1,
          phase: previous.phase + (page.next === null ? 1 : 0),
          after: page.next,
          counts,
        });
        const proof = {
          version: 3,
          generation: next.generation,
          kind: page.kind,
          after: page.after,
          next: page.next,
          hashes,
        };
        changes.push(
          { namespace, id: 'page:' + next.generation, expected: undefined, value: proof },
          { namespace, id: 'checkpoint', expected: previous, value: next },
        );
        await check();
        await storage.batch(changes);
        return next;
      });
    },
  });
}
