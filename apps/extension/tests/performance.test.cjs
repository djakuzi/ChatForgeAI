const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');

test('mutation bursts are coalesced and stop cancels pending work', () => {
  let deliver;
  let queued;
  let calls = 0;
  let disconnected = false;
  const context = vm.createContext({
    AbortController,
    document: { documentElement: {}, addEventListener() {} },
    window: { addEventListener() {} },
    MutationObserver: class {
      constructor(fn) {
        deliver = fn;
      }
      observe() {}
      disconnect() {
        disconnected = true;
      }
    },
    setTimeout: (fn) => {
      queued = fn;
      return 1;
    },
    clearTimeout: () => {
      queued = null;
    },
    refresh: () => calls++,
  });
  vm.runInContext(readRuntimeSource('src/core/integrations/chatgpt/observer.ts'), context);
  const stop = vm.runInContext('observeChatGptPage({ refresh })', context);
  for (let i = 0; i < 1000; i++) deliver([]);
  assert.equal(calls, 1);
  queued();
  assert.equal(calls, 2);
  deliver([{ attributeName: 'data-talvt-turn-state' }]);
  assert.equal(calls, 3, 'state transition bypasses the text throttle');
  stop();
  deliver([]);
  assert.equal(queued, null);
  assert.equal(calls, 3);
  assert.equal(disconnected, true);
  console.log('Mutation burst: 1000 callbacks / 2 inspections (one trailing window)');
});

test('long chats check visibility only until the last visible turn', () => {
  let visibilityChecks = 0;
  const node = {
    isConnected: true,
    closest: () => null,
    getClientRects() {
      visibilityChecks++;
      return [1];
    },
    getAttribute: () => 'abc',
    querySelectorAll: () => [],
  };
  const last = { ...node, getAttribute: () => 'last' };
  const turns = [...Array(9999).fill(node), last];
  const thread = { ...node, querySelectorAll: () => turns };
  const context = vm.createContext({
    location: { pathname: '/c/abc' },
    document: {
      querySelector: () => null,
      querySelectorAll: (selector) => (selector.includes('selection-target') ? [thread] : []),
    },
    getComputedStyle: () => ({ visibility: 'visible' }),
  });
  vm.runInContext(readRuntimeSource('src/core/integrations/chatgpt/adapter.ts'), context);
  assert.equal(
    vm.runInContext('createChatGptAdapter({ localThreads: new Map() }).context().key', context),
    'last',
  );
  assert.equal(visibilityChecks, 2);
  console.log('Long chat: 10000 turns / 2 visibility checks including thread');
});
