'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

function fixture() {
  const events = [];
  let stored = {};
  let revision = 2;
  let listener;
  loadTestModule('src/app/domain/sessions/runtime/lease-rpc.ts', {
    chrome: {
      runtime: { onMessage: { addListener: (fn) => (listener = fn) } },
      storage: {
        session: {
          async get() {
            events.push('read');
            return { locks: structuredClone(stored) };
          },
          async set(value) {
            events.push('write');
            stored = structuredClone(value.locks);
          },
        },
      },
      tabs: {
        sendMessage: async () => undefined,
        onRemoved: { addListener() {} },
      },
    },
    managerStorage: { get: async () => ({ managerConfig: {} }) },
    privacyAdmission: {
      capture: async () => revision,
      authorize: async (expected) => revision !== null && expected === revision,
    },
  });
  return {
    events,
    stored: () => stored,
    revision: (value) => (revision = value),
    ask(message, id = 1, frameId = 0) {
      return new Promise((resolve) => {
        if (!listener(message, { tab: { id }, frameId }, resolve)) resolve(null);
      });
    },
  };
}

test('invalid lease RPC envelope or tab identity does not access storage', async () => {
  const f = fixture();
  const acquire = { type: 'LOCK_ACQUIRE', key: 'chat:x', token: 'run' };
  assert.equal(await f.ask(acquire, '1'), null);
  assert.equal(await f.ask(acquire, 1.5), null);
  assert.equal(await f.ask(acquire, 1, 2), null);
  assert.equal(await f.ask({ type: 'UNKNOWN' }), null);
  assert.equal((await f.ask({ ...acquire, token: 1 })).ok, false);
  assert.deepEqual(f.events, []);
});

test('unknown liveness keeps ownership and denied consent still permits owner cleanup', async () => {
  const f = fixture();
  const acquire = { type: 'LOCK_ACQUIRE', key: 'chat:x', token: 'run' };
  assert.equal((await f.ask(acquire)).ok, true);
  assert.equal((await f.ask({ ...acquire, token: 'other' }, 2)).ok, false);
  assert.equal(f.stored()['chat:x'].tabId, 1);
  f.revision(3);
  assert.equal((await f.ask({ ...acquire, type: 'LOCK_MOVE', key: 'chat:y' })).ok, false);
  f.revision(null);
  assert.equal((await f.ask({ type: 'LOCK_RELEASE', token: 'run' }, 2)).ok, true);
  assert.ok(f.stored()['chat:x']);
  assert.equal((await f.ask({ type: 'LOCK_RELEASE', token: 'run' })).ok, true);
  assert.deepEqual(Object.keys(f.stored()), []);
});
