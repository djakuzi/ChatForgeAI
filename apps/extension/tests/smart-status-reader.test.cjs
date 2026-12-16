'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

function node(overrides = {}) {
  return {
    isConnected: true,
    getClientRects: () => [1],
    innerText: 'TASK_CONTINUE',
    children: [],
    matches: (selector) => selector === 'p',
    closest: () => null,
    querySelectorAll: () => [],
    ...overrides,
  };
}

function fixture() {
  const { createChatGptAdapter } = loadTestModule('src/core/integrations/chatgpt/adapter.ts', {
    getComputedStyle: () => ({ visibility: 'visible' }),
  });
  const adapter = createChatGptAdapter({ localThreads: new Map() });
  const { createSmartStatusReader } = loadTestModule('src/app/domain/automation/smart/protocol.ts');
  const read = createSmartStatusReader(adapter.hasStandaloneFinalParagraph);
  const turn = (...bodies) => ({ querySelectorAll: () => bodies });
  return { adapter, read, turn };
}

test('Core independently verifies an arbitrary standalone final paragraph', () => {
  const { adapter, turn } = fixture();
  const body = node({ innerText: 'arbitrary text' });
  assert.equal(adapter.hasStandaloneFinalParagraph(turn(body), 'arbitrary text'), true);
  assert.equal(adapter.hasStandaloneFinalParagraph(turn(body), 'different'), false);
  assert.equal(adapter.hasStandaloneFinalParagraph(turn(), 'arbitrary text'), false);
});

test('a plain streamed ChatGPT paragraph is a standalone final marker', () => {
  const { read, turn } = fixture();
  const plainRun = {
    matches: (selector) => selector === 'span[data-d-stream-run][data-d-text-flow="run"]',
    children: [],
  };
  const body = node({ innerText: 'TASK_COMPLETED', children: [plainRun] });
  assert.equal(
    read(turn(body), 'Проверка расширения завершена.\n\nTASK_COMPLETED', {}),
    'TASK_COMPLETED',
  );
  const formattedRun = { ...plainRun, children: [{}] };
  assert.equal(read(turn(node({ ...body, children: [formattedRun] })), 'TASK_COMPLETED', {}), null);
});

test('App distinguishes absent, ambiguous and valid markers', () => {
  const { read, turn } = fixture();
  assert.equal(read(turn(), 'ordinary answer', {}), 'NO_STATUS');
  assert.equal(read(turn(), 'TASK_CONTINUE example', {}), null);
  assert.equal(read(turn(node()), 'TASK_COMPLETED\nTASK_CONTINUE', {}), null);
  assert.equal(read(turn(node()), 'answer\nTASK_CONTINUE', {}), 'TASK_CONTINUE');
  assert.equal(read(turn(), 'TASK_CONTINUE', {}), null);
});

test('configured marker is interpreted in App and matched exactly in Core', () => {
  const { read, turn } = fixture();
  const settings = { smartContinueMarker: 'NEXT' };
  const body = node({ innerText: 'NEXT' });
  assert.equal(read(turn(body), 'answer\nNEXT', settings), 'TASK_CONTINUE');
  assert.equal(read(turn(node()), 'NEXT', settings), null);
});

test('formatted markers and markers in restricted ancestors are rejected', () => {
  const { read, turn } = fixture();
  for (const body of [
    node({ children: [{ matches: () => false, children: [] }] }),
    node({ closest: (selector) => (selector.includes('blockquote') ? {} : null) }),
    node({ closest: (selector) => (selector.includes('code') ? {} : null) }),
    node({ closest: (selector) => (selector.includes('table') ? {} : null) }),
    node({ closest: (selector) => (selector.includes('li,') ? {} : null) }),
  ]) {
    assert.equal(read(turn(body), 'TASK_CONTINUE', {}), null);
  }
});

test('only the final nonempty visible response body and its last visible paragraph count', () => {
  const { read, turn } = fixture();
  const marker = node();
  const ordinary = node({ innerText: 'ordinary' });
  const hidden = node({ isConnected: false });
  const empty = node({ innerText: '   ' });
  const wrapper = node({
    matches: () => false,
    querySelectorAll: () => [ordinary, marker, hidden],
  });
  assert.equal(read(turn(wrapper, empty), 'TASK_CONTINUE', {}), 'TASK_CONTINUE');
  assert.equal(read(turn(marker, ordinary), 'TASK_CONTINUE', {}), null);
  assert.equal(read(turn(hidden), 'TASK_CONTINUE', {}), null);
});

test('disabled safety statuses never become ordinary continuation', () => {
  const { read, turn } = fixture();
  for (const marker of ['TASK_CONFIRMATION', 'TASK_NEEDS_INPUT', 'TASK_BLOCKED']) {
    const settings = { smartDisabledMarkers: [marker] };
    assert.equal(read(turn(node({ innerText: marker })), marker, settings), 'DISABLED_SAFETY');
  }
  const settings = { smartDisabledMarkers: ['TASK_CONTINUE'] };
  assert.equal(read(turn(node()), 'TASK_CONTINUE', settings), 'NO_STATUS');
});
