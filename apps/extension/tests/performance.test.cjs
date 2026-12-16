const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

test('mutation bursts are coalesced and stop cancels pending work', () => {
  let deliver;
  let queued;
  let calls = 0;
  let disconnected = false;
  const { observeChatGptPage } = loadTestModule('src/core/integrations/chatgpt/observer.ts', {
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
  });
  const stop = observeChatGptPage({ refresh: () => calls++ });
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
  const { createChatGptAdapter } = loadTestModule('src/core/integrations/chatgpt/adapter.ts', {
    location: { pathname: '/c/abc' },
    document: {
      querySelector: () => null,
      querySelectorAll: (selector) => (selector.includes('selection-target') ? [thread] : []),
    },
    getComputedStyle: () => ({ visibility: 'visible' }),
  });
  assert.equal(createChatGptAdapter({ localThreads: new Map() }).context().key, 'last');
  assert.equal(visibilityChecks, 2);
  console.log('Long chat: 10000 turns / 2 visibility checks including thread');
});
