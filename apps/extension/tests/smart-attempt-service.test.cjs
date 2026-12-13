const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/app/domain/automation/runtime/smart-attempt.ts');
const createService = vm.runInNewContext(source + '\ncreateSmartAttemptService');
const clone = (value) => JSON.parse(JSON.stringify(value));

function fixture() {
  const owned = { attemptId: 'attempt', key: 'old-turn' };
  const ctx = { route: { path: '/c/chat' }, key: 'new-turn', state: 'complete' };
  let token = 'run';
  let active = owned;
  let running = true;
  let refreshes = 0;
  let checkpointId = 'previous';
  const calls = [];
  const replies = [];
  const stops = [];
  const phases = [];
  const state = {
    settings: { automationMode: 'smart' },
    startedAt: 100,
    deadlineAt: 200,
    iterations: 3,
    recoveryChecks: 1,
    smartState: { waitingSince: null },
  };
  const service = createService({
    journal: {
      durableRoute: (value) => value.route.path === '/c/chat',
      setCheckpoint: (id) => (checkpointId = id),
      request(...args) {
        calls.push(clone(args));
        return new Promise((resolve) => replies.push(resolve));
      },
    },
    getToken: () => token,
    isCurrent: (own, attempt) => own === token && active === attempt,
    isRunning: () => running,
    checkpointState: () => state,
    setPhase: (...args) => phases.push(args),
    stop: (reason) => stops.push(reason),
    refresh: () => refreshes++,
  });
  return {
    service,
    owned,
    ctx,
    calls,
    replies,
    stops,
    phases,
    state,
    refreshes: () => refreshes,
    checkpointId: () => checkpointId,
    pause: () => (running = false),
    newRun: () => (token = 'new-run'),
    replaceAttempt: () => (active = {}),
  };
}

test('reservation is recorded before the reply and only success permits the next inspection', async () => {
  const f = fixture();
  f.service.reserve(f.owned);
  assert.equal(f.owned.reservationStarted, true);
  assert.equal(f.owned.reserved, undefined);
  assert.equal(f.calls[0][0], 'SMART_ATTEMPT_RESERVE');
  assert.equal(f.calls[0][1], 'run');
  assert.equal(f.calls[0][3], 'attempt');
  assert.equal(f.phases[0][1], 'preparing');
  assert.equal(f.refreshes(), 0);
  f.replies[0]({ ok: true });
  await Promise.resolve();
  assert.equal(f.owned.reserved, true);
  assert.equal(f.checkpointId(), null);
  assert.equal(f.refreshes(), 1);
});

test('reservation ignores stale attempts, changed tokens and paused runs', async () => {
  for (const change of [(f) => f.newRun(), (f) => f.replaceAttempt(), (f) => f.pause()]) {
    const f = fixture();
    f.service.reserve(f.owned);
    change(f);
    f.replies[0]({ ok: true });
    await Promise.resolve();
    assert.equal(f.owned.reserved, undefined);
    assert.equal(f.checkpointId(), 'previous');
    assert.equal(f.refreshes(), 0);
  }
});

test('confirmation builds the checkpoint before persistence and allows an already submitted paused run', async () => {
  const f = fixture();
  f.pause();
  f.service.confirm(f.owned, f.ctx);
  assert.equal(f.owned.confirming, true);
  assert.equal(f.owned.confirmed, undefined);
  assert.equal(f.checkpointId(), 'attempt');
  assert.equal(f.calls[0][0], 'SMART_ATTEMPT_CONFIRM');
  assert.deepEqual(f.calls[0][4], {
    checkpoint: { version: 1, route: '/c/chat', turnKey: 'new-turn', ...f.state },
  });
  f.replies[0]({ ok: true });
  await Promise.resolve();
  assert.equal(f.owned.confirmed, true);
  assert.equal(f.refreshes(), 1);
});

test('confirmation without a new canonical turn does not create a checkpoint', () => {
  const f = fixture();
  for (const ctx of [
    { ...f.ctx, key: 'old-turn' },
    { ...f.ctx, route: { path: '/' } },
    { ...f.ctx, state: 'unknown' },
  ]) {
    f.service.confirm(f.owned, ctx);
    assert.equal(f.calls.at(-1)[4].checkpoint, null);
    assert.equal(f.checkpointId(), null);
  }
});

test('failed journal writes stop the current attempt without confirming it', async () => {
  const f = fixture();
  f.service.reserve(f.owned);
  f.replies[0]({ ok: false, reason: 'Reserve failed' });
  await Promise.resolve();
  assert.equal(f.owned.reserved, undefined);
  f.service.confirm(f.owned, f.ctx);
  f.replies[1]({ ok: false, reason: 'Confirm failed' });
  await Promise.resolve();
  assert.equal(f.owned.confirmed, undefined);
  assert.deepEqual(f.stops, ['Reserve failed', 'Confirm failed']);
  assert.equal(f.refreshes(), 0);
});

test('confirmation from an old run cannot refresh or stop a newer attempt', async () => {
  const f = fixture();
  f.service.confirm(f.owned, f.ctx);
  f.newRun();
  f.replies[0]({ ok: false });
  await Promise.resolve();
  assert.equal(f.owned.confirmed, undefined);
  assert.equal(f.stops.length, 0);
  assert.equal(f.refreshes(), 0);
});
