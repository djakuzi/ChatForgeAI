const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/app/domain/automation/runtime/technical-recovery.ts');
const createService = vm.runInNewContext(source + '\ncreateTechnicalRecoveryService');

function fixture() {
  const ctx = { thread: {}, key: 'turn', state: 'error', editor: {} };
  const state = {
    settings: {
      automationMode: 'smart',
      smartRecoveryEnabled: true,
      smartRecoveryChecks: 2,
      smartRecoveryDelay: 5,
      smartRecoveryBackoff: true,
      uiTimeout: 1000,
      maxIterations: 3,
    },
    generation: ctx,
    mode: 'running',
    iterations: 0,
  };
  let offline = false;
  let checkpoint = null;
  let clearing = null;
  let finishClear;
  let token = 'run';
  let clicks = 0;
  const stops = [];
  const schedules = [];
  const authorizations = [];
  const retry = { click: () => clicks++ };
  const service = createService({
    getState: () => state,
    getToken: () => token,
    setGeneration: (value) => (state.generation = value),
    isOffline: () => offline,
    journal: {
      clearing: () => clearing,
      checkpointId: () => checkpoint,
      durableRoute: (value) => Boolean(value.thread && value.key),
      clear() {
        clearing = new Promise((resolve) => {
          finishClear = (ok) => {
            if (ok) checkpoint = null;
            clearing = null;
            resolve(ok);
          };
        });
        return clearing;
      },
    },
    sameTurn: (a, b) => a.key === b.key,
    draft: (editor) => Boolean(editor.draft),
    retryControl: (value) => (value.state === 'error' ? retry : null),
    interrupted: new Set(['error', 'failed']),
    authorizeEffect: (kind, subject) => authorizations.push({ kind, subject }),
    timeExpired: () => false,
    clock: () => {},
    schedule: (when) => schedules.push(when),
    setPhase: () => {},
    stop: (...args) => stops.push(args),
    refresh: () => {},
    add: () => {},
  });
  return {
    service,
    state,
    ctx,
    stops,
    schedules,
    authorizations,
    clicks: () => clicks,
    offline: () => (offline = true),
    checkpoint: () => (checkpoint = 'saved'),
    finishClear: (ok) => finishClear(ok),
    changeToken: () => (token = 'new-run'),
  };
}

test('recovery waits for the scheduled time and a matching permit before clicking Retry', () => {
  const f = fixture();
  assert.equal(f.service.inspect(f.ctx, 100, null), true);
  assert.equal(f.service.checks(), 1);
  assert.equal(f.service.current().dueAt, 5100);
  f.service.inspect(f.ctx, 5000, null);
  assert.equal(f.authorizations.length, 0);
  f.service.inspect(f.ctx, 5100, null);
  assert.equal(f.clicks(), 0);
  const permit = f.authorizations[0];
  f.service.inspect(f.ctx, 5100, null, permit);
  assert.equal(f.clicks(), 1);
  assert.equal(f.service.current().retrying, true);
  f.service.inspect(f.ctx, 5200, null);
  assert.equal(f.clicks(), 1);
  f.service.inspect({ ...f.ctx, state: 'in_progress' }, 5300, null);
  assert.equal(f.service.current(), null);
  assert.equal(f.service.checks(), 1);
});

test('offline submission stops without starting recovery', () => {
  const f = fixture();
  f.state.attempt = {};
  f.offline();
  assert.equal(f.service.inspect(f.ctx, 100, null), true);
  assert.equal(f.stops.length, 1);
  assert.equal(f.service.checks(), 0);
  assert.equal(f.clicks(), 0);
});

test('recovery stops on a changed turn or a user draft', () => {
  for (const change of [{ key: 'other' }, { editor: { draft: true } }]) {
    const f = fixture();
    f.service.inspect(f.ctx, 100, null);
    f.service.inspect({ ...f.ctx, ...change }, 5100, null);
    assert.equal(f.stops.length, 1);
    assert.equal(f.authorizations.length, 0);
  }
});

test('checkpoint must clear before Retry admission; failure stops the run', async () => {
  const f = fixture();
  f.service.inspect(f.ctx, 100, null);
  f.checkpoint();
  f.service.inspect(f.ctx, 5100, null);
  f.service.inspect(f.ctx, 5101, null);
  assert.equal(f.authorizations.length, 0);
  f.finishClear(false);
  await Promise.resolve();
  assert.equal(f.stops[0][1], 'blocked');
  assert.equal(f.clicks(), 0);
});

test('pause preserves the budget; resume resets only a non-retrying delay', () => {
  const f = fixture();
  f.service.inspect(f.ctx, 100, null);
  f.state.mode = 'paused';
  f.service.inspect(f.ctx, 6000, null);
  assert.equal(f.authorizations.length, 0);
  f.state.mode = 'running';
  f.service.resume(() => 6000, 5);
  assert.equal(f.service.current().dueAt, 11000);
  assert.equal(f.service.checks(), 1);
  f.service.clear();
  assert.equal(f.service.current(), null);
  assert.equal(f.service.checks(), 1);
  f.service.setChecks(2);
  f.service.inspect(f.ctx, 12000, null);
  assert.equal(f.stops.length, 1);
  assert.equal(f.clicks(), 0);
});

test('offline recovery uses exponential backoff and does not exceed its budget', () => {
  const f = fixture();
  f.offline();
  const ctx = { ...f.ctx, state: 'in_progress' };
  f.service.inspect(ctx, 100, null);
  assert.equal(f.service.current().dueAt, 5100);
  f.service.inspect(ctx, 5100, null);
  assert.equal(f.service.current().dueAt, 15100);
  assert.equal(f.service.checks(), 2);
  f.service.inspect(ctx, 15100, null);
  assert.equal(f.stops.length, 1);
  assert.equal(f.clicks(), 0);
});
