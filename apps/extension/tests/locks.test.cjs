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
