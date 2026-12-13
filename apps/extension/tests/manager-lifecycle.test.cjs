const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = [
  'src/app/domain/settings/settings.ts',
  'src/app/domain/sessions/model.ts',
  'src/app/domain/sessions/summary.ts',
  'src/core/platform/tool/locking/index.ts',
  'src/app/domain/sessions/runtime/lifecycle.ts',
]
  .map(readRuntimeSource)
  .join('\n');
const { create, createSerial } = vm.runInNewContext(
  source + '\n({ create: createManagerLifecycle, createSerial: ToolLocking.createSerialExecutor })',
  { URL },
);

function fixture() {
  const calls = [];
  const state = {
    sessions: { 1: { mode: 'running', route: '/c/first' } },
    queue: [{ id: 2, route: '/c/other' }],
    tempProfiles: { 'tab:2': { route: '/c/other' } },
    nextAt: 123,
  };
  const serial = createSerial();
  let permitted = true;
  let failure = false;
  let reply = { mode: 'stopped' };
  const lifecycle = create({
    serial,
    repository: {
      async load() {
        calls.push('load');
        return state;
      },
      async save() {
        calls.push('save');
      },
    },
    admission: { authorize: async () => permitted },
    sessions: {
      async record(value, id, status) {
        calls.push(['record', id, status.stopCode]);
        value.sessions[id] = status;
      },
    },
    scheduler: {
      async cancel() {
        calls.push('cancel');
      },
      async arm() {
        calls.push('arm');
      },
    },
    chatRuntime: {
      async send(id, type) {
        calls.push(['send', id, type]);
        if (failure) throw Error('Unconfirmed');
        return reply;
      },
    },
  });
  return {
    lifecycle,
    serial,
    state,
    calls,
    flush: () => serial(() => {}),
    deny: () => (permitted = false),
    fail: () => (failure = true),
    reply: (value) => (reply = value),
  };
}

test('drain closes admission synchronously and saves queue removal before cancellation', async () => {
  const f = fixture();
  const drained = f.lifecycle.drain();
  assert.equal(f.lifecycle.isStopping(), true);
  assert.deepEqual(Array.from(await drained), [1]);
  assert.equal(f.state.queue.length, 0);
  assert.equal(f.state.nextAt, 0);
  assert.equal(f.state.sessions[1].mode, 'running');
  assert.deepEqual(f.calls, ['load', 'save', 'cancel']);
  f.calls.length = 0;
  assert.equal(await f.lifecycle.reset(), true);
  assert.equal(f.lifecycle.isStopping(), false);
  assert.equal(f.state.sessions[1].mode, 'stopped');
  assert.equal(f.state.sessions[1].stopCode, 'user_stop');
  assert.ok(f.state.tempProfiles['tab:2']);
  assert.deepEqual(f.calls, ['load', 'save']);
});

test('reset refuses an undrained queue and preserves the stop barrier', async () => {
  const f = fixture();
  assert.equal(await f.lifecycle.reset(), false);
  await f.lifecycle.drain();
  f.state.queue.push({ id: 3 });
  assert.equal(await f.lifecycle.reset(), false);
  assert.equal(f.lifecycle.isStopping(), true);
});

test('tab removal records an active stop and removes its queue and temporary profile', async () => {
  const f = fixture();
  f.state.queue.push({ id: 1 });
  f.state.tempProfiles['tab:1'] = { route: '/c/first' };
  f.lifecycle.remove(1);
  await f.flush();
  assert.equal(f.state.sessions[1], undefined);
  assert.equal(f.state.tempProfiles['tab:1'], undefined);
  assert.equal(f.state.queue.length, 1);
  assert.deepEqual(f.calls, ['load', ['record', 1, 'page_closed'], 'save', 'arm']);
});

test('navigation removes stale queued work but denied admission prevents cleanup reads', async () => {
  const f = fixture();
  f.lifecycle.onUpdated(2, { url: 'https://chatgpt.com/c/new' });
  await f.flush();
  assert.equal(f.state.queue.length, 0);
  assert.equal(f.state.tempProfiles['tab:2'], undefined);
  assert.deepEqual(f.calls, ['load', 'save', 'arm']);
  f.calls.length = 0;
  f.deny();
  f.lifecycle.onUpdated(1, { status: 'loading' });
  await f.flush();
  assert.deepEqual(f.calls, []);
});

test('permission removal clears the queue and preserves an unconfirmed active stop', async () => {
  const f = fixture();
  f.lifecycle.onPermissionRemoved({ origins: ['https://example.com/*'] });
  await f.flush();
  assert.deepEqual(f.calls, []);
  f.fail();
  f.lifecycle.onPermissionRemoved({ origins: ['https://chatgpt.com/*'] });
  await f.flush();
  assert.equal(f.state.queue.length, 0);
  assert.equal(f.state.sessions[1].mode, 'running');
  assert.match(f.state.sessions[1].reason, /Доступ отозван/);
  assert.deepEqual(f.calls, ['load', ['send', 1, 'STOP'], 'save', 'arm']);
});

test('permission removal retains active state if controller rejects the stop', async () => {
  const f = fixture();
  f.reply({ mode: 'stopped', rejected: true });
  f.lifecycle.onPermissionRemoved({ origins: ['https://chatgpt.com/*'] });
  await f.flush();
  assert.equal(f.state.queue.length, 0);
  assert.equal(f.state.sessions[1].mode, 'running');
  assert.match(f.state.sessions[1].reason, /Доступ отозван/);
  assert.deepEqual(f.calls, ['load', ['send', 1, 'STOP'], 'save', 'arm']);
});
