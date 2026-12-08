const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('serializes competing tabs, moves and releases leases', async () => {
  let listener,
    stored = {},
    limit = 3,
    live = new Map([
      [1, 'a'],
      [2, 'b'],
    ]);
  const tabs = new Set([1, 2]);
  const unreachable = new Set();
  const chrome = {
    storage: {
      local: { get: async () => ({ managerConfig: { limit } }) },
      session: {
        get: async () => ({ locks: structuredClone(stored) }),
        set: async (o) => {
          stored = structuredClone(o.locks);
        },
      },
    },
    runtime: { onMessage: { addListener: (fn) => (listener = fn) } },
    tabs: {
      onRemoved: { addListener() {} },
      sendMessage: async (id, m) => {
        if (unreachable.has(id)) throw Error('The message port closed before a response.');
        if (!live.has(id))
          throw Error('Could not establish connection. Receiving end does not exist.');
        return { alive: live.get(id) === m.token };
      },
      get: async (id) => {
        if (!tabs.has(id)) throw Error('missing');
        return { id };
      },
    },
  };
  vm.runInNewContext(fs.readFileSync('src/platform/chrome/background.js', 'utf8'), {
    chrome,
    managerConfig: (input) => input,
    Promise,
    Object,
  });
  const call = (tab, type, key, token) =>
    new Promise((resolve) =>
      listener({ type, key, token }, { tab: { id: tab }, frameId: 0 }, resolve),
    );
  const results = await Promise.all([
    call(1, 'LOCK_ACQUIRE', 'chat:x', 'a'),
    call(2, 'LOCK_ACQUIRE', 'chat:x', 'b'),
  ]);
  assert.equal(results.filter((x) => x.ok).length, 1);
  assert.equal(results[1].ok, false);
  assert.equal((await call(1, 'LOCK_MOVE', 'chat:y', 'a')).ok, true);
  assert.equal((await call(2, 'LOCK_ACQUIRE', 'chat:x', 'b')).ok, true);
  await call(1, 'LOCK_RELEASE', null, 'a');
  assert.equal(stored['chat:y'], undefined);
  assert.equal(stored['chat:x'].tabId, 2);
  unreachable.add(2);
  assert.equal((await call(1, 'LOCK_ACQUIRE', 'chat:x', 'a')).ok, false);
  unreachable.delete(2);
  live.delete(2);
  live.set(1, 'a');
  assert.equal((await call(1, 'LOCK_ACQUIRE', 'chat:x', 'a')).ok, true);
  assert.equal(stored['chat:x'].tabId, 1);
  limit = 1;
  live.set(2, 'b');
  assert.equal((await call(2, 'LOCK_ACQUIRE', 'chat:z', 'b')).ok, false);
  await call(1, 'LOCK_RELEASE', null, 'a');
  assert.equal((await call(2, 'LOCK_ACQUIRE', 'chat:z', 'b')).ok, true);
});

test('Smart Task durable journal survives worker restart and forbids replay of a reviewed turn', async () => {
  const local = { managerConfig: { limit: 3 } };
  const session = {};
  const storage = (data) => ({
    get: async () => structuredClone(data),
    set: async (value) => Object.assign(data, structuredClone(value)),
  });
  let listeners;
  function boot() {
    listeners = [];
    const chrome = {
      storage: { local: storage(local), session: storage(session) },
      runtime: { onMessage: { addListener: (fn) => listeners.push(fn) } },
      tabs: { onRemoved: { addListener() {} } },
    };
    const source = ['src/core/sessions/model.js', 'src/platform/chrome/background.js']
      .map((file) => fs.readFileSync(file, 'utf8'))
      .join('\n');
    vm.runInNewContext(source, { chrome, URL });
  }
  const sender = { tab: { id: 1, url: 'https://chatgpt.com/c/abc' }, frameId: 0 };
  const call = (type, extra = {}, from = sender) =>
    new Promise((resolve) => {
      for (const listener of listeners) {
        if (listener({ type, key: 'chat:abc', token: 'a', ...extra }, from, resolve)) break;
      }
    });
  const first = { attemptId: 'attempt-1', turnKey: 'turn-1' };
  boot();
  assert.equal((await call('LOCK_ACQUIRE')).ok, true);
  assert.equal((await call('SMART_ATTEMPT_RESERVE', first)).ok, true);
  assert.equal(local.smartAttempts['chat:abc'].state, 'reserved');
  assert.equal((await call('SMART_ATTEMPT_RESERVE', first)).ok, false);
  assert.equal((await call('SMART_ATTEMPT_RESERVE', { ...first, key: 'chat:other' })).ok, false);
  boot();
  assert.equal((await call('SMART_ATTEMPT_CHECK')).uncertain, true);
  assert.equal((await call('SMART_ATTEMPT_REVIEW')).ok, false);
  assert.equal((await call('SMART_ATTEMPT_REVIEW', { acknowledged: true })).ok, false);
  assert.equal(
    (await call('SMART_ATTEMPT_REVIEW', { acknowledged: true, expectedAttemptId: 'stale' })).ok,
    false,
  );
  assert.equal(
    (await call('SMART_ATTEMPT_REVIEW', { acknowledged: true, expectedAttemptId: first.attemptId }))
      .ok,
    true,
  );
  assert.equal(local.smartAttempts['chat:abc'].state, 'reviewed');
  assert.equal((await call('SMART_ATTEMPT_RESERVE', first)).ok, false);
  const second = { attemptId: 'attempt-2', turnKey: 'turn-2' };
  assert.equal((await call('SMART_ATTEMPT_RESERVE', second)).ok, true);
  assert.equal((await call('SMART_ATTEMPT_CONFIRM', first)).ok, false);
  assert.equal((await call('SMART_ATTEMPT_CONFIRM', second)).ok, true);
  assert.equal(local.smartAttempts['chat:abc'].state, 'confirmed');
  assert.equal((await call('SMART_ATTEMPT_CHECK')).ok, true);
  assert.equal((await call('SMART_ATTEMPT_RESERVE', second)).ok, false);
  assert.deepEqual(Object.keys(local.smartAttempts['chat:abc']).sort(), [
    'at',
    'attemptId',
    'state',
    'turnKey',
  ]);
});
