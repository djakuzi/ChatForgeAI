'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

function fixture() {
  let turns = [];
  const thread = {
    isConnected: true,
    closest: () => null,
    getClientRects: () => [1],
    getAttribute: () => 'chat',
    querySelectorAll: (selector) => (selector === '[data-turn-key]' ? turns : []),
  };
  const document = {
    querySelector: () => null,
    querySelectorAll: (selector) =>
      selector === '[data-chatgpt-conversation-selection-target]' ? [thread] : [],
  };
  const { createChatGptAdapter } = loadTestModule('src/core/integrations/chatgpt/adapter.ts', {
    document,
    location: { pathname: '/c/chat' },
    getComputedStyle: () => ({ visibility: 'visible' }),
  });
  const adapter = createChatGptAdapter({ localThreads: new Map(), getCreation: () => null });
  return { adapter, setTurns: (value) => (turns = value) };
}

function turn(key, state = 'complete', hidden = false) {
  return {
    isConnected: true,
    closest: () => (hidden ? {} : null),
    getClientRects: () => [1],
    getAttribute: (name) => (name === 'data-turn-key' ? key : null),
    querySelectorAll: () => [{ getAttribute: () => state }],
  };
}

test('a hidden virtualized tail is not replaced by a previous visible answer', () => {
  const f = fixture();
  const old = turn('old');
  f.setTurns([old, turn('current', 'in_progress', true)]);
  assert.equal(f.adapter.context().key, null);
  const current = turn('current', 'in_progress');
  f.setTurns([old, current]);
  assert.equal(f.adapter.context().turn, current);
  assert.equal(f.adapter.context().state, 'in_progress');
  f.setTurns([old, turn('current')]);
  assert.equal(f.adapter.context().key, 'current');
  assert.equal(f.adapter.context().state, 'complete');
});

test('duplicate or missing latest keys are not accepted as a current turn', () => {
  const f = fixture();
  f.setTurns([turn('same'), turn('same')]);
  assert.equal(f.adapter.context().turn, null);
  f.setTurns([turn('old'), turn('')]);
  assert.equal(f.adapter.context().key, null);
});
