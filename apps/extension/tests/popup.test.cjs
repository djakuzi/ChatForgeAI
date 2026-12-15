const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

function fixture(admitted = true) {
  const handlers = new Map();
  const elements = new Map();
  const storageListeners = [];
  const runtimeRequests = [];
  let interval;
  let resolvePoll;
  let markPollStarted;
  const pollStarted = new Promise((resolve) => (markPollStarted = resolve));
  let polls = 0;
  let reads = 0;
  let injections = 0;
  let viewReads = 0;
  const status = (mode) => ({
    mode,
    route: '/c/test',
    reason: null,
    checks: [],
    iterations: 0,
    maxIterations: 20,
  });
  const element = () => ({
    dataset: {},
    textContent: '',
    children: [],
    setAttribute() {},
    focus() {},
    append(...children) {
      this.children.push(...children);
    },
    replaceChildren(...children) {
      this.children = children;
    },
  });
  const get = (selector) => {
    if (!elements.has(selector)) {
      elements.set(selector, {
        ...element(),
        addEventListener: (_name, listener) => handlers.set(selector, listener),
      });
    }
    return elements.get(selector);
  };
  const document = {
    documentElement: { dataset: {} },
    body: element(),
    querySelector(selector) {
      if (selector === '[data-notice-center]') return null;
      if (selector === '#status-icon') viewReads++;
      return get(selector);
    },
    querySelectorAll: () => [],
    createElement: element,
    createTextNode: (text) => ({ textContent: text }),
  };
  const read = async () => {
    reads++;
    return {};
  };
  const chrome = {
    storage: {
      local: { get: read },
      session: { get: read },
      onChanged: { addListener: (fn) => storageListeners.push(fn) },
    },
    tabs: {
      query: async () => [{ id: 1, url: 'https://chatgpt.com/c/test' }],
      sendMessage: async (_id, message) => {
        if (message.type === 'START') return status('running');
        assert.equal(message.type, 'STATUS');
        polls++;
        if (polls === 1) return status('stopped');
        return new Promise((resolve) => {
          resolvePoll = resolve;
          markPollStarted();
        });
      },
    },
    scripting: {
      async executeScript(details) {
        assert.deepEqual(Array.from(details.files), ['content.js']);
        injections++;
      },
    },
    runtime: {
      getManifest: () => ({ background: { service_worker: 'background.js' } }),
      getURL: (file) => 'chrome-extension://fixture/' + file,
      async sendMessage(message) {
        runtimeRequests.push(message.type);
        if (message.type === 'PRIVACY_ADMISSION') return { ok: admitted, revision: 0 };
        if (message.type === 'GLOBAL_SETTINGS') return { ok: true, settings: {}, revision: 0 };
        if (message.type === 'MANAGER_DATA') return { ok: true, data: {} };
        assert.fail('Unexpected runtime request: ' + message.type);
      },
    },
  };
  const { mountPopup } = loadTestModule('src/app/view/popup/popup-controller.ts', {
    chrome,
    document,
    URL,
    setInterval: (callback) => (interval = callback),
  });
  mountPopup();
  return {
    get,
    document,
    runtimeRequests,
    polls: () => polls,
    reads: () => reads,
    injections: () => injections,
    viewReads: () => viewReads,
    poll: () => interval(),
    pollStarted,
    start: () => handlers.get('#start')(),
    resolveStale: () => resolvePoll(status('stopped')),
    async changed(changes, area) {
      for (const listener of storageListeners) await listener(changes, area);
    },
  };
}

test('an old STATUS reply cannot overwrite a command or start a second poll', async () => {
  const f = fixture();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(f.document.documentElement.dataset.privacyAccess, 'allowed');
  assert.equal(f.get('#start').hidden, false);
  assert.equal(f.get('#start').disabled, false);
  assert.equal(f.injections(), 1);
  const stale = f.poll();
  await f.pollStarted;
  await f.poll();
  assert.equal(f.polls(), 2);
  await f.start();
  assert.equal(f.get('#start').hidden, true);
  assert.equal(f.get('#status-icon').dataset.tone, 'active');
  f.resolveStale();
  await stale;
  assert.equal(f.get('#start').hidden, true);
  assert.equal(f.get('#status-icon').dataset.tone, 'active');
  const count = f.viewReads();
  await f.changed({ manager: { newValue: { sessions: { 2: { mode: 'running' } } } } }, 'session');
  assert.equal(f.viewReads(), count);
});

test('popup does not read settings or inject scripts when initial admission is denied', async () => {
  const f = fixture(false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(f.document.documentElement.dataset.privacyAccess, 'blocked');
  assert.equal(f.reads(), 0);
  assert.equal(f.injections(), 0);
  assert.equal(f.polls(), 0);
  assert.deepEqual(f.runtimeRequests, ['PRIVACY_ADMISSION']);
});
