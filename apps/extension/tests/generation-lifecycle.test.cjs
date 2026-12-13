const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/app/domain/automation/runtime/generation-lifecycle.ts');
const createService = vm.runInNewContext(source + '\ncreateGenerationLifecycleService');

function fixture() {
  const settings = {
    automationMode: 'classic',
    delay: 500,
    uiTimeout: 2000,
    smartGuidance: 'task',
  };
  const run = { mode: 'running', settings, iterations: 0, smartStartupPending: false };
  const ctx = {
    key: 'turn',
    route: { id: 'chat', path: '/c/chat' },
    state: 'complete',
    busy: false,
    turn: {},
    editor: {},
  };
  let response = 'answer';
  let reason = null;
  let matched = false;
  const sends = [];
  const smart = [];
  const stops = [];
  const schedules = [];
  const phases = [];
  const service = createService({
    getRun: () => run,
    getSettings: () => settings,
    sameTurn: (a, b) => a.key === b.key && a.route.path === b.route.path,
    readFinalResponse: () => response,
    continuationStopReason: () => reason,
    matchesStop: () => matched,
    smartTaskStartPrompt: (guidance) => 'start: ' + guidance,
    continueSmart: (...args) => smart.push(args),
    send: (...args) => sends.push(args),
    clock: () => {},
    schedule: (value) => schedules.push(value),
    setPhase: (...args) => phases.push(args),
    stop: (...args) => stops.push(args),
    add: () => {},
  });
  return {
    service,
    run,
    settings,
    ctx,
    sends,
    smart,
    stops,
    schedules,
    phases,
    response: (value) => (response = value),
    limit: (value, stopWord = false) => {
      reason = value;
      matched = stopWord;
    },
  };
}

test('Classic observes a generation and waits for a stable completed response', () => {
  const f = fixture();
  f.service.inspect(f.ctx, 100);
  assert.equal(f.service.pending(), null);
  const generating = { ...f.ctx, state: 'in_progress' };
  f.service.inspect(generating, 200);
  assert.equal(f.service.generation(), generating);
  f.service.inspect(f.ctx, 300);
  assert.equal(f.service.generation(), null);
  assert.equal(f.service.pending().readyAt, 800);
  f.response('updated');
  f.service.inspect(f.ctx, 700);
  assert.equal(f.service.pending().readyAt, 1200);
  f.service.inspect(f.ctx, 1199);
  assert.equal(f.sends.length, 0);
  f.service.inspect(f.ctx, 1200);
  assert.deepEqual(f.sends, [[f.ctx]]);
});

test('manual submission evidence is consumed only by a new completed turn', () => {
  const f = fixture();
  const manual = { path: '/c/chat', key: 'old', expires: 1000 };
  f.service.setManual(manual);
  f.service.inspect({ ...f.ctx, key: 'old' }, 100);
  assert.equal(f.service.pending(), null);
  assert.equal(f.service.manual(), manual);
  f.service.inspect(f.ctx, 200);
  assert.equal(f.service.manual(), null);
  assert.equal(f.service.pending().key, 'turn');
});

test('changed generation or pending turn cannot trigger continuation', () => {
  const f = fixture();
  f.service.inspect({ ...f.ctx, state: 'in_progress' }, 100);
  f.service.inspect({ ...f.ctx, key: null }, 200);
  assert.equal(f.stops.length, 0);
  f.service.inspect({ ...f.ctx, key: 'other' }, 300);
  assert.equal(f.stops.length, 1);
  assert.equal(f.sends.length, 0);
  const pending = fixture();
  pending.service.queueCompleted(pending.ctx, 100);
  pending.service.inspect({ ...pending.ctx, key: 'other' }, 200);
  assert.equal(pending.stops.length, 1);
  assert.equal(pending.sends.length, 0);
});

test('missing final response or editor waits only until pending expiration', () => {
  const f = fixture();
  f.service.queueCompleted(f.ctx, 100);
  f.response('');
  f.service.inspect(f.ctx, 200);
  assert.deepEqual(f.schedules, [2100]);
  f.service.inspect(f.ctx, 2100);
  assert.equal(f.stops.length, 1);
  const editor = fixture();
  editor.service.queueCompleted(editor.ctx, 100);
  editor.service.inspect({ ...editor.ctx, editor: null }, 200);
  editor.service.inspect({ ...editor.ctx, editor: null }, 700);
  assert.equal(editor.schedules.at(-1), 2100);
  editor.service.inspect({ ...editor.ctx, editor: null }, 2100);
  assert.equal(editor.stops.length, 1);
  assert.equal(editor.sends.length, 0);
});

test('pause prevents sending and resume restarts the stability delay', () => {
  const f = fixture();
  f.service.queueCompleted(f.ctx, 100);
  f.run.mode = 'paused';
  f.service.inspect(f.ctx, 200);
  f.service.inspect(f.ctx, 900);
  assert.equal(f.sends.length, 0);
  f.run.mode = 'running';
  f.service.resetDelay();
  f.service.inspect(f.ctx, 1000);
  assert.equal(f.service.pending().readyAt, 1500);
  f.service.inspect(f.ctx, 1500);
  assert.equal(f.sends.length, 1);
});

test('Smart startup and continuation use their existing separate callbacks', () => {
  const f = fixture();
  f.settings.automationMode = 'smart';
  f.run.smartStartupPending = true;
  f.service.inspect(f.ctx, 100);
  f.service.inspect(f.ctx, 600);
  assert.deepEqual(f.sends, [[f.ctx, 'start: task', 'smart-start']]);
  assert.equal(f.smart.length, 0);
  f.run.smartStartupPending = false;
  f.service.inspect(f.ctx, 601);
  assert.deepEqual(f.smart, [[f.ctx, 'answer', 601]]);
});

test('Classic completion and iteration limit retain their stop codes', () => {
  for (const [matched, code] of [
    [true, 'completed'],
    [false, 'iteration_limit'],
  ]) {
    const f = fixture();
    f.service.queueCompleted(f.ctx, 100);
    f.limit('limit', matched);
    f.service.inspect(f.ctx, 200);
    f.service.inspect(f.ctx, 700);
    assert.deepEqual(f.stops, [['limit', code]]);
    assert.equal(f.sends.length, 0);
  }
});

test('taking and resetting pending state preserves ownership and navigation evidence', () => {
  const f = fixture();
  const manual = { key: 'old' };
  f.service.setManual(manual);
  f.service.queueCompleted(f.ctx, 100);
  const pending = f.service.pending();
  assert.equal(f.service.takePending(), pending);
  assert.equal(f.service.hasWork(), false);
  f.service.setPending(pending);
  f.service.setGeneration(f.ctx);
  assert.equal(f.service.hasWork(), true);
  f.service.clearObserved();
  assert.equal(f.service.hasWork(), false);
  assert.equal(f.service.manual(), manual);
  f.service.reset();
  assert.equal(f.service.manual(), null);
});
