const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { createManualInteractionService: createService } = loadTestModule(
  'src/app/domain/automation/runtime/manual-interaction.ts',
);

function fixture() {
  const form = {};
  const ctx = { form, route: { path: '/c/chat' }, key: 'turn' };
  const state = { token: 'run', restoredTurn: null, pending: {}, creation: null };
  let attempt = null;
  let recovery = null;
  let manual = null;
  let stopped = false;
  let cancelCount = 0;
  let clockCount = 0;
  const stops = [];
  const clears = [];
  const clearedTurns = [];
  const retry = {};
  const service = createService({
    context: () => ctx,
    getState: () => state,
    getAttempt: () => attempt,
    getRecovery: () => recovery,
    getTimeout: () => 1000,
    getDocument: () => ({}),
    now: () => 100,
    isCurrent: (own) => own === state.token && !stopped,
    all: () => [{ getAttribute: () => 'thread' }],
    selectors: { thread: 'thread', editor: 'editor', form: 'form', send: 'send', stop: 'stop' },
    clearCheckpoint: () => new Promise((resolve) => clears.push(resolve)),
    clearPending: (turn) => {
      clearedTurns.push(turn);
      state.pending = null;
    },
    setManual: (value) => {
      manual = value;
    },
    cancelNavigationEvidence: () => {
      cancelCount++;
      state.creation = null;
    },
    retryControl: () => retry,
    clock: () => clockCount++,
    stop: (...args) => stops.push(args),
  });
  return {
    service,
    form,
    state,
    stops,
    clears,
    clearedTurns,
    retry,
    getManual: () => manual,
    cancelCount: () => cancelCount,
    clockCount: () => clockCount,
    setAttempt: (value) => (attempt = value),
    setRecovery: (value) => (recovery = value),
    setStopped: () => (stopped = true),
  };
}

function event(target, trusted = true) {
  return { isTrusted: trusted, target: { closest: () => target } };
}

function button(form, kind) {
  return { matches: (selector) => selector === kind, closest: () => form };
}

test('manual submit records the current turn and existing threads, not foreign forms', () => {
  const f = fixture();
  f.service.manualSubmit({});
  assert.equal(f.clears.length, 0);
  f.service.manualSubmit(f.form);
  assert.equal(f.clears.length, 1);
  assert.equal(f.state.pending, null);
  assert.equal(f.clearedTurns[0].key, 'turn');
  assert.equal(f.clearedTurns[0].form, f.form);
  assert.equal(f.clockCount(), 1);
  const manual = f.getManual();
  assert.equal(manual.path, '/c/chat');
  assert.equal(manual.key, 'turn');
  assert.equal(manual.expires, 1100);
  assert.deepEqual([...manual.previous], ['thread']);
});

test('manual submission invalidates restored turns and stops active recovery', () => {
  const restored = fixture();
  restored.state.restoredTurn = {};
  restored.service.manualSubmit(restored.form);
  assert.equal(restored.stops[0][1], 'manual_stop');
  assert.equal(restored.clears.length, 0);
  const recovering = fixture();
  recovering.setRecovery({});
  recovering.service.manualSubmit(recovering.form);
  assert.equal(recovering.clears.length, 1);
  assert.equal(recovering.stops.length, 1);
  assert.equal(recovering.getManual(), null);
});

test('checkpoint clear failure stops only the current active run', async () => {
  const active = fixture();
  active.service.manualSubmit(active.form);
  active.clears[0](false);
  await Promise.resolve();
  assert.equal(active.stops[0][1], 'blocked');
  const stale = fixture();
  stale.service.manualSubmit(stale.form);
  stale.state.token = 'new-run';
  stale.clears[0](false);
  await Promise.resolve();
  assert.equal(stale.stops.length, 0);
  const stopped = fixture();
  stopped.service.manualSubmit(stopped.form);
  stopped.setStopped();
  stopped.clears[0](false);
  await Promise.resolve();
  assert.equal(stopped.stops.length, 0);
});

test('synthetic clicks and edits do not change run state', () => {
  const f = fixture();
  const attempt = { phase: 'editing' };
  f.setAttempt(attempt);
  f.service.click(event(button(f.form, 'send'), false));
  f.service.edit(event({}, false));
  assert.equal(f.clears.length, 0);
  assert.equal(f.stops.length, 0);
  assert.equal(attempt.userEdited, undefined);
});

test('trusted links cancel navigation evidence and trusted Stop or Retry stops the run', () => {
  const f = fixture();
  f.state.creation = {};
  f.service.click(event({ matches: (selector) => selector === 'a[href], [role="link"]' }));
  assert.equal(f.cancelCount(), 1);
  assert.equal(f.state.creation, null);
  f.service.click(event(button(f.form, 'stop')));
  assert.equal(f.stops[0][1], 'manual_stop');
  f.setRecovery({});
  Object.assign(f.retry, button(f.form, 'retry'));
  f.service.click(event(f.retry));
  assert.equal(f.stops[1][1], 'manual_stop');
});

test('trusted editor changes mark an editing attempt and stop automation', () => {
  const f = fixture();
  const attempt = { phase: 'editing' };
  f.setAttempt(attempt);
  f.service.edit(event({}));
  assert.equal(attempt.userEdited, true);
  assert.equal(f.stops.length, 1);
  assert.equal(f.clockCount(), 0);
});

test('automatic submitted forms are excluded from manual handling', () => {
  const f = fixture();
  f.setAttempt({ phase: 'submitted' });
  f.service.formSubmit(f.form);
  assert.equal(f.clears.length, 0);
  f.setAttempt(null);
  f.service.formSubmit(f.form);
  assert.equal(f.clears.length, 1);
});
