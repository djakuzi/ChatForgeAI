const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/app/domain/automation/runtime/orchestrator-bridge.ts');
const createService = vm.runInNewContext(source + '\ncreateOrchestratorBridgeService');
const clone = (value) => JSON.parse(JSON.stringify(value));

function fixture() {
  const editor = { innerText: '', focus: () => {} };
  const ctx = {
    editor,
    form: {},
    route: { id: 'chat', path: '/c/chat' },
    thread: {},
    key: 'before',
    state: 'complete',
    busy: false,
    turn: {},
  };
  const run = { mode: 'stopped', attemptUncertain: false };
  const leaseState = { token: null };
  const calls = [];
  const released = [];
  const replies = [];
  let current = ctx;
  let time = 0;
  let clicks = 0;
  let inserts = 0;
  let admitted = true;
  let leaseAllowed = true;
  let aborts = 0;
  let listener;
  let disconnect;
  const message = { expectedRoute: '/c/chat', prompt: 'hello' };
  const port = {
    name: 'orchestrator-turn',
    sender: { id: 'extension', url: 'extension://orchestrator.html' },
    onDisconnect: { addListener: (callback) => (disconnect = callback) },
    onMessage: { addListener: (callback) => (listener = callback) },
    postMessage: (value) => replies.push(clone(value)),
  };
  const button = {
    matches: () => true,
    closest: () => null,
    click() {
      clicks++;
      current = { ...ctx, key: 'after' };
    },
  };
  const service = createService({
    run,
    leaseState,
    isPrivacyHalted: () => !admitted,
    privacy: { check: async () => admitted },
    runtime: {
      id: 'extension',
      getURL: (path) => 'extension://' + path,
      getManifest: () => ({}),
      sendMessage: async (value) => {
        calls.push(clone(value));
        return { ok: leaseAllowed };
      },
    },
    getHostname: () => 'chatgpt.com',
    createId: () => 'lease',
    now: () => time,
    sleep: async () => {
      time += 300;
    },
    createAbort: () => ({ signal: {}, abort: () => aborts++ }),
    pageDocument: { addEventListener: () => {} },
    pageWindow: { addEventListener: () => {} },
    context: () => current,
    draft: (value) => Boolean(value.innerText),
    blocked: () => false,
    sameTurn: (a, b) => a.key === b.key && a.route.path === b.route.path,
    composer: {
      insert(value, prompt) {
        inserts++;
        value.innerText = prompt;
        return { inserted: true };
      },
      matchesMultiline: (value, prompt) => value.innerText === prompt,
    },
    keyFor: (route) => 'chat:' + route.id,
    releaseLease: (own) => released.push(own),
    interrupted: new Set(['error']),
    selectors: { editor: 'editor', send: 'send', stop: 'stop', body: 'body' },
    all: (_area, selector) => (selector === 'send' ? [button] : []),
    readFinalResponse: () => 'answer',
  });
  return {
    service,
    port,
    run,
    leaseState,
    editor,
    ctx,
    message,
    calls,
    released,
    replies,
    clicks: () => clicks,
    inserts: () => inserts,
    aborts: () => aborts,
    listener: () => listener,
    disconnect: () => disconnect(),
    deny: () => (admitted = false),
    denyLease: () => (leaseAllowed = false),
    setContext: (value) => (current = value),
  };
}

test('draft preparation shares the lease and never clicks Send', async () => {
  const f = fixture();
  const work = f.service.prepareDraft(f.message);
  assert.equal(f.leaseState.token, 'lease');
  assert.equal((await work).ok, true);
  assert.equal(f.editor.innerText, 'hello');
  assert.equal(f.clicks(), 0);
  assert.equal(f.leaseState.token, null);
  assert.deepEqual(f.released, ['lease']);
});

test('busy run, uncertain attempt and user draft prevent draft preparation', async () => {
  for (const change of [
    (f) => (f.run.mode = 'running'),
    (f) => (f.run.attemptUncertain = true),
    (f) => (f.leaseState.token = 'other'),
    (f) => (f.editor.innerText = 'user draft'),
  ]) {
    const f = fixture();
    change(f);
    assert.equal((await f.service.prepareDraft(f.message)).ok, false);
    assert.equal(f.calls.length, 0);
    assert.equal(f.inserts(), 0);
  }
});

test('draft preparation rechecks the context after focus and releases its lease', async () => {
  const f = fixture();
  f.editor.focus = () => f.setContext({ ...f.ctx, key: 'changed' });
  assert.equal((await f.service.prepareDraft(f.message)).ok, false);
  assert.equal(f.inserts(), 0);
  assert.deepEqual(f.released, ['lease']);
  assert.equal(f.leaseState.token, null);
});

test('untrusted port is ignored', () => {
  const f = fixture();
  f.port.sender.url = 'extension://popup.html';
  f.service.connectOrchestrator(f.port);
  assert.equal(f.listener(), undefined);
});

test('orchestrator port permits one exchange and releases acquired resources', async () => {
  const f = fixture();
  f.service.connectOrchestrator(f.port);
  await f.listener()(f.message);
  await f.listener()(f.message);
  assert.deepEqual(f.replies, [{ ok: true, response: 'answer' }]);
  assert.equal(f.clicks(), 1);
  assert.equal(f.inserts(), 1);
  assert.equal(f.aborts(), 1);
  assert.equal(f.leaseState.token, null);
  assert.deepEqual(f.released, ['lease']);
});

test('lease denial and privacy denial do not send a message', async () => {
  for (const change of [(f) => f.denyLease(), (f) => f.deny()]) {
    const f = fixture();
    change(f);
    f.service.connectOrchestrator(f.port);
    await f.listener()(f.message);
    assert.equal(f.replies[0].ok, false);
    assert.equal(f.clicks(), 0);
    assert.equal(f.inserts(), 0);
    assert.equal(f.aborts(), 1);
    assert.equal(f.leaseState.token, null);
    assert.deepEqual(f.released, []);
  }
});

test('disconnect stops an in-flight exchange without posting a result', async () => {
  const f = fixture();
  f.service.connectOrchestrator(f.port);
  const work = f.listener()(f.message);
  f.disconnect();
  await work;
  assert.equal(f.replies.length, 0);
  assert.equal(f.clicks(), 0);
  assert.equal(f.aborts(), 1);
  assert.equal(f.leaseState.token, null);
});
