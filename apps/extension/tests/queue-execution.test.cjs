const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = [
  'src/app/domain/sessions/model.ts',
  'src/app/domain/sessions/runtime/queue-execution.ts',
]
  .map(readRuntimeSource)
  .join('\n');
const create = vm.runInNewContext(source + '\ncreateQueueExecutionService', { URL });
const clone = (value) => JSON.parse(JSON.stringify(value));

function fixture() {
  const calls = [];
  const state = { queue: [], sessions: {}, nextAt: 0 };
  const prefs = { config: { limit: 3, stagger: 0 } };
  let permitted = true;
  let admitted = true;
  let changed = false;
  let routeReads = 0;
  let failure;
  let saved;
  const tabs = [
    { id: 1, route: '/c/first' },
    { id: 2, route: '/c/first' },
    { id: 3, route: '/c/other' },
  ];
  const execution = create({
    repository: {
      async load() {
        calls.push('load');
        return state;
      },
      async save(value) {
        saved = clone(value);
        calls.push('save');
      },
    },
    preferences: async () => prefs,
    profiles: { resolveSettings: () => ({ message: 'Continue' }) },
    sessions: {
      async record(value, id, status) {
        calls.push('record');
        value.sessions[id] = status;
      },
    },
    scheduler: {
      async arm() {
        calls.push('arm');
      },
    },
    chatRuntime: {
      async listTabs() {
        return tabs;
      },
      async requireRoute() {
        calls.push('route');
        routeReads++;
        if (changed && routeReads === 2) throw Error('Route changed');
      },
      async connect() {
        calls.push('connect');
      },
      async send() {
        calls.push('send');
        assert.equal(saved.queue.length, 0);
        if (failure) throw failure;
        return { mode: 'running' };
      },
    },
    permissionTool: { contains: async () => permitted },
    admission: { capture: async () => 2, authorize: async () => admitted },
    isStopping: () => false,
  });
  return {
    execution,
    state,
    prefs,
    calls,
    deny: () => (permitted = false),
    revoke: () => (admitted = false),
    changeRoute: () => (changed = true),
    fail: () => (failure = Error('Unconfirmed')),
  };
}

test('enqueue deduplicates canonical chats and skips active sessions', async () => {
  const f = fixture();
  f.state.sessions[3] = { mode: 'running', route: '/c/other' };
  await f.execution.enqueue(f.state, f.prefs, [1, 1, 2, 3], 2);
  assert.deepEqual(clone(f.state.queue), [
    { id: 1, route: '/c/first', settings: { message: 'Continue' }, privacyRevision: 2 },
  ]);
  f.deny();
  await assert.rejects(f.execution.enqueue(f.state, f.prefs, [2], 2));
  assert.equal(f.state.queue.length, 1);
});

test('pump persists removal before START and checks the route twice', async () => {
  const f = fixture();
  await f.execution.enqueue(f.state, f.prefs, [1], 2);
  await f.execution.pump();
  assert.deepEqual(f.calls, [
    'load',
    'save',
    'route',
    'connect',
    'route',
    'send',
    'record',
    'save',
    'arm',
  ]);
  assert.equal(f.state.sessions[1].mode, 'running');
});

test('a stale consent revision is removed without attempting a start', async () => {
  const f = fixture();
  await f.execution.enqueue(f.state, f.prefs, [1], 1);
  await f.execution.pump();
  assert.equal(f.state.queue.length, 0);
  assert.deepEqual(f.calls, ['load', 'save', 'arm']);
});

test('route change or revoked admission after injection prevents START', async () => {
  for (const block of ['changeRoute', 'revoke']) {
    const f = fixture();
    await f.execution.enqueue(f.state, f.prefs, [1], 2);
    f[block]();
    await f.execution.pump();
    assert.equal(f.calls.includes('send'), false);
    assert.equal(f.state.sessions[1].stopCode, 'start_unconfirmed');
    assert.equal(f.state.sessions[1].attemptUncertain, true);
    assert.equal(f.state.queue.length, 0);
  }
});

test('unconfirmed START is recorded and never replayed by a later pump', async () => {
  const f = fixture();
  await f.execution.enqueue(f.state, f.prefs, [1], 2);
  f.fail();
  await f.execution.pump();
  await f.execution.pump();
  assert.equal(f.calls.filter((call) => call === 'send').length, 1);
  assert.equal(f.state.sessions[1].stopCode, 'start_unconfirmed');
  assert.equal(f.state.sessions[1].attemptUncertain, true);
});
