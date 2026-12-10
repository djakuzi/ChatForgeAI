'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const context = vm.createContext({ AbortController });
vm.runInContext(fs.readFileSync('src/platform/chrome/orchestrator-access.js', 'utf8'), context);
const create = vm.runInContext('createOrchestratorAccess', context);
const register = vm.runInContext('registerOrchestratorMessages', context);

function fixture() {
  let revision = 1;
  let opened = 0;
  let closed = 0;
  let listener;
  let release;
  let entered;
  let signal;
  const started = new Promise((resolve) => (entered = resolve));
  const pending = new Promise((resolve) => (release = resolve));
  const access = create({
    admission: { authorize: async (value) => value === revision },
    async openStore(_revision, requestSignal) {
      signal = requestSignal;
      opened++;
      return {
        projects: async () => ['fixture'],
        task: async (id) => ({ id }),
        async verifyGitHub() {
          entered();
          return pending;
        },
        close: () => closed++,
      };
    },
  });
  const runtime = {
    id: 'test',
    getURL: (file) => 'chrome-extension://test/' + file,
    onMessage: { addListener: (fn) => (listener = fn) },
  };
  register(runtime, access);
  function ask(message, extra = {}) {
    return new Promise((resolve) => {
      const sender = { id: 'test', url: runtime.getURL('orchestrator.html'), frameId: 0, ...extra };
      if (!listener({ type: 'ORCHESTRATOR_DATA', privacyRevision: 1, ...message }, sender, resolve))
        resolve(null);
    });
  }
  return {
    access,
    ask,
    started,
    release,
    aborted: () => signal.aborted,
    opened: () => opened,
    closed: () => closed,
    revision: (value) => (revision = value),
  };
}

test('bridge rejects wrong sender, frame, page and inactive document', async () => {
  const f = fixture();
  const request = { operation: 'projects', args: [] };
  for (const sender of [
    { id: 'other' },
    { url: 'chrome-extension://test/options.html' },
    { url: 'https://chatgpt.com/c/abc' },
    { frameId: 1 },
    { documentLifecycle: 'cached' },
  ])
    assert.equal(await f.ask(request, sender), null);
  assert.equal(f.opened(), 0);
  assert.equal((await f.ask(request)).ok, true);
  assert.equal(f.closed(), 1);
});

test('bridge accepts only explicit operations, bounded arguments and positive current revision', async () => {
  const f = fixture();
  for (const request of [
    { operation: 'constructor', args: [] },
    { operation: 'close', args: [] },
    { operation: 'task', args: [] },
    { operation: 'task', args: ['a', 'b'] },
    { operation: 'task', args: ['a'.repeat(101)] },
    { operation: 'projects', args: [], privacyRevision: 0 },
    { operation: 'projects', args: [], privacyRevision: 2 },
  ])
    assert.equal((await f.ask(request)).ok, false);
  assert.equal(f.opened(), 0);
  assert.equal((await f.ask({ operation: 'task', args: ['a'] })).result.id, 'a');
  assert.equal(f.opened(), 1);
  assert.equal(f.closed(), 1);
});

test('stop rejects new calls and late data, reset waits for pending operation to settle', async () => {
  const f = fixture();
  const result = f.ask({ operation: 'verifyGitHub', args: ['task', 1] });
  await f.started;
  f.revision(2);
  assert.equal(f.access.stop(), false);
  assert.equal(f.aborted(), true);
  assert.equal(f.access.reset(), false);
  assert.equal((await f.ask({ operation: 'projects', args: [], privacyRevision: 2 })).ok, false);
  f.release({ private: 'late result' });
  assert.equal((await result).ok, false);
  assert.equal(f.closed(), 1);
  assert.equal(f.access.stop(), true);
  assert.equal(f.access.reset(), true);
  assert.equal((await f.ask({ operation: 'projects', args: [], privacyRevision: 2 })).ok, true);
});
