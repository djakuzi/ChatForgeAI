'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const { webcrypto, createHash } = require('node:crypto');
const { TextEncoder } = require('node:util');
const context = vm.createContext({ crypto: webcrypto, TextEncoder });
vm.runInContext(
  fs.readFileSync('src/platform/chrome/orchestrator-migration-checkpoint.js', 'utf8'),
  context,
);
const create = vm.runInContext('createOrchestratorMigrationCheckpoint', context);
const ns = 'orchestrator-migration-v3';
const clone = (value) => structuredClone(value);

function fixture() {
  const disk = new Map();
  let revision = 1;
  let fail = false;
  let tail = Promise.resolve();
  const admission = { authorize: async (value) => value === revision };
  const options = {
    admission,
    lifecycle: admission,
    lockApi: {
      request(_name, action) {
        const next = tail.then(action);
        tail = next.catch(() => {});
        return next;
      },
    },
    vault: (authorize) => ({
      async get(namespace, id) {
        if (!(await authorize())) throw Error('Vault not authorized');
        return clone(disk.get(namespace + ':' + id));
      },
      async batch(changes) {
        if (!(await authorize())) throw Error('Vault not authorized');
        for (const change of changes) {
          const key = change.namespace + ':' + change.id;
          assert.deepEqual(disk.get(key), clone(change.expected));
        }
        if (fail) throw Error('Fixture transaction interrupted');
        for (const change of changes)
          disk.set(change.namespace + ':' + change.id, clone(change.value));
      },
    }),
  };
  return {
    api: () => create(options),
    disk,
    revision: (value) => (revision = value),
    fail: (value) => (fail = value),
  };
}
const page = (kind, after, rows, next = null) => ({ kind, after, rows, next });

test('checkpoint, copied records and page evidence advance together', async () => {
  const f = fixture();
  const api = f.api();
  let state = await api.begin(1);
  const project = { id: 'p', context: 'private' };
  state = await api.append(1, state, page('projects', null, [project], 'p'));
  assert.equal(state.after, 'p');
  assert.equal(state.generation, 1);
  assert.deepEqual(f.disk.get('orchestrator-project:p'), project);
  assert.deepEqual(f.disk.get(ns + ':page:1').hashes, [
    { id: 'p', hash: createHash('sha256').update(JSON.stringify(project)).digest('hex') },
  ]);
  assert.deepEqual(clone(await f.api().load(1)), clone(state));
  state = await api.append(1, state, page('projects', 'p', []));
  assert.equal(state.phase, 1);
  const task = { id: 't', projectId: 'p', prompt: 'private task' };
  state = await api.append(1, state, page('tasks', null, [task]));
  state = await api.append(1, state, page('summaries', null, [{ id: 't', projectId: 'p' }]));
  assert.equal(state.phase, 3);
  assert.deepEqual(clone(state.counts), [1, 1, 1]);
  assert.deepEqual(f.disk.get('orchestrator-task:t'), task);
  assert.deepEqual(f.disk.get('orchestrator-migration-summary:t'), { id: 't', projectId: 'p' });
  assert.equal(f.disk.has('orchestrator-control:root'), false);
  await assert.rejects(api.append(1, state, page('summaries', null, [])), /Invalid/);
});

test('interruption leaves cursor, page proof and record unchanged; retry resumes once', async () => {
  const f = fixture();
  const api = f.api();
  const initial = await api.begin(1);
  const first = page('projects', null, [{ id: 'p' }], 'p');
  f.fail(true);
  await assert.rejects(api.append(1, initial, first), /interrupted/);
  assert.deepEqual(clone(await api.load(1)), clone(initial));
  assert.equal(f.disk.size, 1);
  f.fail(false);
  const restarted = f.api();
  const next = await restarted.append(1, await restarted.load(1), first);
  await assert.rejects(api.append(1, initial, first), /conflict/);
  assert.equal(f.disk.size, 3);
  assert.equal(next.after, 'p');
  await assert.rejects(restarted.begin(1), /already exists/);
});

test('concurrent appends from the same checkpoint permit only one commit', async () => {
  const f = fixture();
  const api = f.api();
  const initial = await api.begin(1);
  const results = await Promise.allSettled([
    api.append(1, initial, page('projects', null, [{ id: 'a' }], 'a')),
    f.api().append(1, initial, page('projects', null, [{ id: 'b' }], 'b')),
  ]);
  assert.equal(results.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal(results.filter((item) => item.status === 'rejected').length, 1);
  assert.equal(f.disk.size, 3);
});

test('rejects invalid page order, phase, cursor, consent and corrupt checkpoint', async () => {
  const f = fixture();
  const api = f.api();
  await assert.rejects(api.load(1), /Invalid/);
  const initial = await api.begin(1);
  for (const invalid of [
    page('tasks', null, []),
    page('projects', 'other', []),
    page('projects', null, [{ id: 'b' }, { id: 'a' }]),
    page('projects', null, [{ id: 'a' }, { id: 'a' }]),
    page('projects', null, [], 'x'),
    page('projects', null, [{ id: 'a' }], 'b'),
    page(
      'projects',
      null,
      Array.from({ length: 17 }, (_, index) => ({ id: String(index) })),
    ),
  ])
    await assert.rejects(api.append(1, initial, invalid), /Invalid/);
  f.revision(2);
  await assert.rejects(api.append(1, initial, page('projects', null, [])), /not authorized/);
  assert.deepEqual(clone(await api.load(2)), clone(initial));
  f.disk.set(ns + ':checkpoint', { ...clone(initial), phase: 8 });
  await assert.rejects(api.load(2), /Invalid/);
});

test('existing protected record cannot be overwritten by a fresh copy page', async () => {
  const f = fixture();
  const api = f.api();
  const initial = await api.begin(1);
  f.disk.set('orchestrator-project:p', { id: 'p', context: 'existing' });
  await assert.rejects(api.append(1, initial, page('projects', null, [{ id: 'p' }])));
  assert.deepEqual(clone(await api.load(1)), clone(initial));
  assert.equal(f.disk.get('orchestrator-project:p').context, 'existing');
  assert.equal(f.disk.has(ns + ':page:1'), false);
});
