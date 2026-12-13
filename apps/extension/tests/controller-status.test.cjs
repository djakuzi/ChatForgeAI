const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/app/domain/automation/runtime/controller-status.ts');
const createStatus = vm.runInNewContext(source + '\ncreateControllerStatus');
const clone = (value) => JSON.parse(JSON.stringify(value));

function fixture() {
  const run = {
    mode: 'running',
    phase: 'Генерация',
    stateCode: 'generating',
    stopCode: null,
    startedAt: 100,
    endedAt: null,
    deadlineAt: 5000,
    reason: null,
    iterations: 2,
    boundPath: '/c/bound',
    attemptUncertain: false,
    smartHold: false,
    restoredTurn: null,
    verified: true,
    settings: {
      automationMode: 'classic',
      message: 'next',
      delay: 500,
      maxIterations: 5,
      smartWaitChecks: 3,
      smartRecoveryChecks: 2,
    },
  };
  const ctx = { route: { path: '/c/current' }, key: 'turn', state: 'complete' };
  let pending = null;
  let recovery = null;
  let attempt = null;
  let halted = false;
  let contextFailed = false;
  const events = [];
  const api = createStatus({
    run,
    generationService: { pending: () => pending, hasWork: () => Boolean(pending) },
    recoveryService: { current: () => recovery, checks: () => 1 },
    submissionService: { current: () => attempt },
    timers: { scheduledAt: () => 1000 },
    path: () => ({ path: '/c/path' }),
    isPrivacyHalted: () => halted,
    timeExpired: () => events.push('deadline'),
    report: () => events.push('report'),
    context: () => {
      events.push('context');
      if (contextFailed) throw Error('DOM unavailable');
      return ctx;
    },
    instanceId: 'instance',
    getReportSequence: () => 7,
    log: {
      snapshot: (options) => {
        events.push(options);
        return { logRevision: 3 };
      },
    },
    getPathname: () => '/c/fallback',
    checks: () => [{ ok: true }],
    smartTaskContinuationPrompt: () => 'smart next',
  });
  return {
    api,
    run,
    ctx,
    events,
    setPending: (value) => (pending = value),
    setRecovery: (value) => (recovery = value),
    setAttempt: (value) => (attempt = value),
    halt: () => (halted = true),
    failContext: () => (contextFailed = true),
  };
}

test('worker snapshot preserves the bound route and excludes public diagnostics', () => {
  const f = fixture();
  const result = clone(f.api.snapshot());
  assert.deepEqual(result, {
    mode: 'running',
    phase: 'Генерация',
    stateCode: 'generating',
    stopCode: null,
    startedAt: 100,
    endedAt: null,
    deadlineAt: 5000,
    nextActionAt: 1000,
    recoveryChecks: 1,
    reason: null,
    iterations: 2,
    maxIterations: 5,
    route: '/c/bound',
    attemptUncertain: false,
  });
  assert.deepEqual(f.events, []);
});

test('public status checks deadline and reports before reading diagnostics', () => {
  const f = fixture();
  const options = { logRevision: 2 };
  const result = f.api.status(options);
  assert.deepEqual(f.events, ['deadline', 'report', 'context', options]);
  assert.equal(result.route, '/c/current');
  assert.equal(result.currentTurnKey, 'turn');
  assert.equal(result.canRestoreTurn, true);
  assert.equal(result.instanceId, 'instance');
  assert.equal(result.reportSequence, 7);
  assert.equal(result.logRevision, 3);
  assert.equal(result.verified, true);
  assert.equal(result.checks[0].ok, true);
});

test('privacy halt denies public status without reading context or reporting', () => {
  const f = fixture();
  f.halt();
  assert.deepEqual(clone(f.api.status()), {
    mode: 'stopped',
    rejected: true,
    reason: 'Обработка данных остановлена.',
  });
  assert.deepEqual(f.events, []);
});

test('unavailable context uses pathname fallback without fabricating diagnostics', () => {
  const f = fixture();
  f.failContext();
  const result = clone(f.api.status());
  assert.equal(result.route, '/c/fallback');
  assert.equal(result.currentTurnKey, null);
  assert.equal(result.canRestoreTurn, false);
  assert.deepEqual(result.checks, []);
});

test('waiting and recovery metadata are exposed only in the relevant running state', () => {
  const f = fixture();
  f.run.phase = 'Smart Task: ожидание события';
  f.setPending({ smartPlan: { dueAt: 600, decision: { nextState: { waitChecks: 1 } } } });
  f.setRecovery({ reason: 'offline', dueAt: 700, check: 1 });
  const result = clone(f.api.snapshot());
  assert.deepEqual(result.smartWaiting, { dueAt: 600, check: 1, limit: 3 });
  assert.deepEqual(result.technicalRecovery, {
    reason: 'offline',
    dueAt: 700,
    check: 1,
    limit: 2,
  });
  f.run.mode = 'paused';
  const paused = f.api.snapshot();
  assert.equal(paused.smartWaiting, undefined);
  assert.equal(paused.technicalRecovery, undefined);
  assert.equal(paused.nextActionAt, null);
});

test('hold, restored turn and uncertain submission retain their status flags', () => {
  const f = fixture();
  f.run.mode = 'paused';
  f.run.smartHold = true;
  f.run.restoredTurn = f.ctx;
  f.setAttempt({ phase: 'submitted' });
  assert.equal(f.api.snapshot().stateCode, 'attention');
  assert.equal(f.api.snapshot().canResume, false);
  assert.equal(f.api.snapshot().restored, true);
  assert.equal(f.api.snapshot().attemptUncertain, true);
  f.setPending({});
  assert.equal(f.api.snapshot().canResume, true);
  f.run.mode = 'stopped';
  f.run.attemptUncertain = true;
  assert.equal(f.api.snapshot().stateCode, 'attention');
});

test('Smart continuation preview is limited to active Smart runs', () => {
  const f = fixture();
  assert.equal(f.api.status().settings.smartContinuation, undefined);
  f.run.settings.automationMode = 'smart';
  assert.equal(f.api.status().settings.smartContinuation, 'smart next');
  f.run.mode = 'stopped';
  assert.equal(f.api.status().settings.smartContinuation, undefined);
});
