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
    querySelectorAll: (selector) =>
      selector === '[data-turn-key]'
        ? turns
        : turns.flatMap((turn) => turn.querySelectorAll(selector)),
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

function turn(key, state = 'complete', hidden = false, promptId = null, userMessageId = null) {
  const user = userMessageId
    ? {
        isConnected: true,
        closest: () => (hidden ? {} : null),
        getClientRects: () => [1],
        getAttribute: () => userMessageId,
      }
    : null;
  return {
    isConnected: true,
    closest: () => (hidden ? {} : null),
    getClientRects: () => [1],
    getAttribute: (name) => (name === 'data-turn-key' ? key : null),
    querySelectorAll: (selector) =>
      selector === '[data-talvt-turn-state]'
        ? [{ getAttribute: () => state }]
        : user &&
            ['[data-message-id]', '[data-message-author-role="user"][data-message-id]'].includes(
              selector,
            )
          ? [user]
          : selector === '[data-accepted-prompt-id]' && promptId
            ? [
                {
                  isConnected: true,
                  closest: () => (hidden ? {} : null),
                  getClientRects: () => [1],
                  getAttribute: () => promptId,
                },
              ]
            : [],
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

test('only an unambiguous visible accepted prompt provides identity evidence', () => {
  const f = fixture();
  f.setTurns([turn('old'), turn('temporary', 'in_progress', false, 'accepted')]);
  const ctx = f.adapter.context();
  assert.equal(ctx.acceptedPromptId, 'accepted');
  assert.deepEqual(Array.from(ctx.mountedTurnKeys), ['old', 'temporary']);
  f.setTurns([
    turn('old', 'complete', true, 'accepted'),
    turn('accepted', 'complete', false, 'accepted'),
  ]);
  assert.equal(f.adapter.context().acceptedPromptId, null);
  f.setTurns([turn('old'), turn('accepted', 'complete', true, 'accepted')]);
  assert.equal(f.adapter.context().acceptedPromptId, null);
});

test('independent user-message identity must be visible and unique in the thread', () => {
  const f = fixture();
  f.setTurns([turn('old'), turn('current', 'in_progress', false, 'accepted', 'user-id')]);
  assert.equal(f.adapter.context().userMessageId, 'user-id');
  f.setTurns([
    turn('old', 'complete', false, null, 'user-id'),
    turn('current', 'complete', false, 'accepted', 'user-id'),
  ]);
  assert.equal(f.adapter.context().userMessageId, null);
});
