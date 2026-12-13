const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/app/domain/automation/runtime/run-lifecycle.ts');
const { createState, createService } = vm.runInNewContext(
  source +
    '\n({ createState: createAutomationRunState, createService: createRunLifecycleService })',
);

function fixture() {
  const defaults = { automationMode: 'classic', maxRunMinutes: 2, smartRecoveryDelay: 5 };
  const initial = () => ({ checks: 0 });
  const run = createState(defaults, initial);
  const ctx = {
    route: { id: 'chat', path: '/c/chat' },
    key: 'turn',
    state: 'complete',
    editor: {},
    thread: {},
  };
  let current = ctx;
  let attempt = null;
  let pending = null;
  let checkpoint = null;
  let clear = null;
  let resolveLease;
  let pageHide;
  const events = [];
  const released = [];
  const requests = [];
  const service = createService({
    run,
    defaults,
    smartTaskInitialState: initial,
    validateSettings: () => null,
    validSmartCheckpoint: (value) => Boolean(value),
    isPrivacyHalted: () => false,
    getDraftLease: () => null,
    getHostname: () => 'chatgpt.com',
    createId: () => 'run-id',
    now: () => 1000,
    context: () => current,
    allowed: () => true,
    draft: () => false,
    blocked: () => false,
    sameTurn: (a, b) => a.key === b.key,
    privacy: { check: async () => true },
    journalService: {
      reset: () => events.push('journal-reset'),
      clearing: () => clear,
    },
    durableSmartRoute: () => true,
    smartJournal: async (...args) => {
      requests.push(args);
      return { ok: true, checkpoint };
    },
    clearCheckpoint: () => {
      events.push('clear-checkpoint');
      return clear;
    },
    navigationService: { reset: () => events.push('navigation-reset') },
    generationService: {
      reset: () => {
        pending = null;
      },
      setPending: (value) => {
        pending = value;
      },
      queueCompleted: (value) => {
        pending = value;
      },
      hasWork: () => Boolean(pending),
      resetDelay: () => events.push('reset-delay'),
    },
    recoveryService: {
      clear: () => {},
      setChecks: (value) => events.push('checks:' + value),
      resume: () => events.push('recovery-resume'),
    },
    submissionService: { current: () => attempt },
    releaseAttempt: () => {
      attempt = null;
      events.push('release-attempt');
    },
    cancelEffectCheck: () => events.push('cancel-effect'),
    timers: { clearDeadline: () => events.push('clear-deadline') },
    armDeadline: () => events.push('arm-deadline'),
    timeExpired: () => false,
    clock: () => events.push('clock'),
    keyFor: (route) => 'chat:' + route.id,
    sendMessage: (message) => {
      requests.push(message);
      return new Promise((resolve) => (resolveLease = resolve));
    },
    releaseLease: (own) => released.push(own),
    observe: (onHide) => {
      pageHide = onHide;
      events.push('observe');
      return () => events.push('unsubscribe');
    },
    setPhase: (phase, code) => {
      run.phase = phase;
      run.stateCode = code;
    },
    log: { clear: () => {} },
    add: () => {},
    report: () => {},
    refresh: () => events.push('refresh'),
    status: () => run.mode,
  });
  return {
    run,
    ctx,
    service,
    events,
    released,
    requests,
    pending: () => pending,
    resolveLease: (value) => resolveLease(value),
    setContext: (value) => (current = value),
    setAttempt: (value) => (attempt = value),
    setCheckpoint: (value) => (checkpoint = value),
    setClear: (value) => (clear = value),
    hide: () => pageHide(),
  };
}

test('Classic starts only after lease acquisition and stops with resource cleanup', async () => {
  const f = fixture();
  const work = f.service.begin({});
  assert.equal(f.run.mode, 'starting');
  assert.equal(f.run.deadlineAt, 121000);
  assert.equal(f.events.includes('observe'), false);
  f.resolveLease({ ok: true });
  assert.equal(await work, 'running');
  assert.equal(f.pending(), null);
  f.service.stop('done', 'completed');
  assert.equal(f.run.mode, 'stopped');
  assert.equal(f.run.token, null);
  assert.equal(f.run.stopCode, 'completed');
  assert.equal(f.events.includes('unsubscribe'), true);
  assert.deepEqual(f.released, ['run-id']);
});

test('stale successful lease is released after stopping during startup', async () => {
  const f = fixture();
  const work = f.service.begin({});
  f.service.stop();
  f.resolveLease({ ok: true });
  assert.equal(await work, 'stopped');
  assert.equal(f.events.includes('observe'), false);
  assert.deepEqual(f.released, ['run-id', 'run-id']);
});

test('a changed context after lease acquisition stops before observing', async () => {
  const f = fixture();
  const work = f.service.begin({});
  f.setContext({ ...f.ctx, route: { id: 'other', path: '/c/other' } });
  f.resolveLease({ ok: true });
  assert.equal(await work, 'stopped');
  assert.equal(f.events.includes('observe'), false);
});

test('restore preserves the saved deadline and remains paused until explicit resume', async () => {
  const f = fixture();
  f.setCheckpoint({
    route: '/c/chat',
    turnKey: 'turn',
    settings: { automationMode: 'smart' },
    startedAt: 500,
    deadlineAt: 90000,
    iterations: 3,
    recoveryChecks: 2,
    smartState: { checks: 1 },
  });
  const work = f.service.begin(null, 'saved');
  f.resolveLease({ ok: true });
  assert.equal(await work, 'paused');
  assert.equal(f.run.deadlineAt, 90000);
  assert.equal(f.run.iterations, 3);
  assert.equal(f.run.restoredTurn, f.ctx);
  assert.equal(f.pending(), null);
  assert.equal(f.requests[1][0], 'SMART_CHECKPOINT_TAKE');
  assert.equal(f.service.resume(), 'running');
  assert.equal(f.pending(), f.ctx);
  assert.equal(f.run.restoredTurn, null);
});

test('pause releases an editing attempt but preserves deadline and pending turn', async () => {
  const f = fixture();
  const work = f.service.begin({});
  f.resolveLease({ ok: true });
  await work;
  f.setAttempt({ phase: 'editing', waiting: f.ctx });
  assert.equal(f.service.pause(), 'paused');
  assert.equal(f.pending(), f.ctx);
  assert.equal(f.run.deadlineAt, 121000);
  assert.equal(f.service.resume(), 'running');
  assert.equal(f.events.includes('reset-delay'), true);
  f.setAttempt({ phase: 'editing', reservationStarted: true });
  assert.equal(f.service.pause(), 'stopped');
  assert.equal(f.run.attemptUncertain, true);
});

test('intentional stop waits for checkpoint clearing before releasing lease', async () => {
  const f = fixture();
  const work = f.service.begin({});
  f.resolveLease({ ok: true });
  await work;
  let finish;
  f.setClear(new Promise((resolve) => (finish = resolve)));
  f.service.stop();
  assert.deepEqual(f.released, []);
  finish(true);
  await Promise.resolve();
  assert.deepEqual(f.released, ['run-id']);
});

test('pagehide preserves eligible checkpoints and protective hold does not auto-resume', async () => {
  const f = fixture();
  const work = f.service.begin({});
  f.resolveLease({ ok: true });
  await work;
  f.service.holdSmart('attention');
  assert.equal(f.run.mode, 'paused');
  assert.equal(f.run.smartHold, true);
  assert.equal(f.service.resume(), 'paused');
  const clears = f.events.filter((value) => value === 'clear-checkpoint').length;
  f.hide();
  assert.equal(f.run.stopCode, 'page_closed');
  assert.equal(f.events.filter((value) => value === 'clear-checkpoint').length, clears);
});
