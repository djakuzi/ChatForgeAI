const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { createGenerationLifecycleService: createService } = loadTestModule(
  'src/app/domain/automation/runtime/generation-lifecycle.ts',
);

function fixture() {
  const settings = {
    automationMode: 'classic',
    delay: 500,
    uiTimeout: 2000,
    smartGuidance: 'task',
    contextRecoveryEnabled: false,
    contextRecoveryChecks: 3,
  };
  const run = { mode: 'running', settings, iterations: 0, smartStartupPending: false };
  const ctx = {
    key: 'turn',
    id: 'chat',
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
  const logs = [];
  const service = createService({
    getRun: () => run,
    getSettings: () => settings,
    sameTurn: (a, b) => a.key === b.key && a.id === b.id && a.route.path === b.route.path,
    canRecoverContext: () => true,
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
    add: (...args) => logs.push(args),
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
    logs,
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
  assert.equal(f.stops.length, 0);
  f.service.inspect({ ...f.ctx, key: 'other' }, 2200);
  assert.equal(f.stops.length, 1);
  assert.equal(f.sends.length, 0);
  const pending = fixture();
  pending.service.queueCompleted(pending.ctx, 100);
  pending.service.inspect({ ...pending.ctx, key: 'other' }, 200);
  assert.equal(pending.stops.length, 0);
  pending.service.inspect({ ...pending.ctx, key: 'other' }, 2200);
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

test('both modes retain the observed generation across a virtualized historical turn', () => {
  for (const mode of ['classic', 'smart']) {
    const f = fixture();
    f.settings.automationMode = mode;
    const generating = { ...f.ctx, state: 'in_progress' };
    f.service.inspect(generating, 100);
    f.service.inspect({ ...f.ctx, key: 'old' }, 200);
    f.service.inspect({ ...f.ctx, key: null, state: null }, 300);
    f.service.inspect({ ...generating, key: 'old' }, 400);
    assert.equal(f.service.generation(), generating);
    assert.equal(f.service.pending(), null);
    assert.equal(f.stops.length, 0);
    assert.equal(f.sends.length + f.smart.length, 0);
    f.service.inspect(f.ctx, 500);
    f.service.inspect(f.ctx, 999);
    assert.equal(f.sends.length + f.smart.length, 0);
    f.service.inspect(f.ctx, 1000);
    assert.equal(f.sends.length, mode === 'classic' ? 1 : 0);
    assert.equal(f.smart.length, mode === 'smart' ? 1 : 0);
    assert.equal(f.logs.filter(([message]) => message.includes('временно')).length, 1);
    assert.equal(
      f.logs.some(([message]) => message.includes('снова доступен')),
      true,
    );
  }
});

test('missing or changing turn keys do not extend the same observation deadline', () => {
  const f = fixture();
  const generating = { ...f.ctx, state: 'in_progress' };
  f.service.inspect(generating, 100);
  f.service.inspect({ ...f.ctx, key: null, state: null }, 200);
  f.service.inspect({ ...generating, key: 'other' }, 2199);
  assert.equal(f.stops.length, 0);
  assert.equal(f.schedules.at(-1), 2200);
  f.service.inspect({ ...f.ctx, key: null }, 2200);
  assert.equal(f.stops.length, 1);
  assert.equal(f.sends.length + f.smart.length, 0);
});

test('conversation identity and route mismatch still stop immediately', () => {
  for (const change of [{ id: 'foreign' }, { route: { id: 'foreign', path: '/c/foreign' } }]) {
    const f = fixture();
    f.service.inspect({ ...f.ctx, state: 'in_progress' }, 100);
    f.service.inspect({ ...f.ctx, ...change, state: 'in_progress' }, 200);
    assert.equal(f.stops.length, 1);
    assert.equal(f.stops[0][1], 'navigation');
    assert.equal(f.sends.length + f.smart.length, 0);
  }
});

test('pending Smart plan survives context loss and restarts the stability delay', () => {
  const f = fixture();
  f.settings.automationMode = 'smart';
  f.service.queueCompleted(f.ctx, 100);
  f.service.inspect(f.ctx, 100);
  const pending = f.service.pending();
  const plan = { dueAt: 20000, status: 'TASK_WAITING' };
  pending.smartPlan = plan;
  f.service.inspect({ ...f.ctx, key: 'old' }, 200);
  f.service.inspect({ ...f.ctx, state: 'in_progress' }, 300);
  assert.equal(f.service.pending(), pending);
  assert.equal(f.service.pending().smartPlan, plan);
  f.service.inspect(f.ctx, 400);
  assert.equal(f.service.pending().readyAt, 900);
  f.service.inspect(f.ctx, 899);
  assert.equal(f.smart.length, 0);
  f.service.inspect(f.ctx, 900);
  assert.equal(f.smart.length, 1);
  assert.equal(f.service.pending().smartPlan, plan);
});

test('pause and reset do not authorize a replacement turn', () => {
  const f = fixture();
  f.service.inspect({ ...f.ctx, state: 'in_progress' }, 100);
  f.run.mode = 'paused';
  f.service.inspect({ ...f.ctx, key: 'old' }, 200);
  f.service.inspect(f.ctx, 300);
  f.service.inspect(f.ctx, 900);
  assert.equal(f.sends.length, 0);
  f.service.reset();
  f.run.mode = 'running';
  f.service.inspect({ ...f.ctx, state: 'in_progress' }, 3000);
  f.service.inspect({ ...f.ctx, key: 'old' }, 3100);
  assert.equal(f.stops.length, 0);
  assert.equal(f.schedules.at(-1), 3350);
});

test('both modes accept canonical completion only with the same unique accepted prompt', () => {
  for (const mode of ['classic', 'smart']) {
    const f = fixture();
    f.settings.automationMode = mode;
    const thread = {};
    const generating = {
      ...f.ctx,
      thread,
      key: 'temporary',
      acceptedPromptId: 'accepted',
      state: 'in_progress',
      mountedTurnKeys: ['old', 'temporary'],
    };
    const complete = {
      ...f.ctx,
      thread,
      key: 'accepted',
      acceptedPromptId: 'accepted',
      mountedTurnKeys: ['old', 'accepted'],
    };
    f.service.inspect(generating, 100);
    f.service.inspect(complete, 500);
    assert.equal(f.stops.length, 0);
    assert.equal(f.service.pending().key, 'accepted');
    f.service.inspect(complete, 999);
    assert.equal(f.sends.length + f.smart.length, 0);
    f.service.inspect(complete, 1000);
    assert.equal(f.sends.length, mode === 'classic' ? 1 : 0);
    assert.equal(f.smart.length, mode === 'smart' ? 1 : 0);
  }
});

test('missing, different or ambiguous prompt identity cannot authorize a new key', () => {
  for (const change of [
    { acceptedPromptId: null },
    { acceptedPromptId: 'foreign' },
    { key: 'different' },
    { mountedTurnKeys: ['temporary', 'accepted'] },
    { mountedTurnKeys: undefined },
    { state: 'in_progress' },
    { busy: true },
  ]) {
    const f = fixture();
    f.settings.automationRecoveryEnabled = false;
    const generating = {
      ...f.ctx,
      thread: {},
      key: 'temporary',
      acceptedPromptId: 'accepted',
      state: 'in_progress',
    };
    const complete = {
      ...f.ctx,
      thread: {},
      key: 'accepted',
      acceptedPromptId: 'accepted',
      mountedTurnKeys: ['accepted'],
      ...change,
    };
    f.service.inspect(generating, 100);
    f.service.inspect(complete, 200);
    assert.equal(f.service.generation(), generating);
    assert.equal(f.service.pending(), null);
    f.service.inspect(complete, 2200);
    assert.equal(f.stops.length, 1);
    assert.equal(f.sends.length + f.smart.length, 0);
    assert.equal(
      f.logs.some(([message]) => message.includes('принятый запрос:')),
      true,
    );
  }
});

test('late prompt identity is captured only on the already observed streaming key', () => {
  const f = fixture();
  const generating = { ...f.ctx, thread: {}, key: 'temporary', state: 'in_progress' };
  f.service.inspect(generating, 100);
  f.service.inspect({ ...generating, acceptedPromptId: 'accepted' }, 200);
  assert.equal(f.service.generation().acceptedPromptId, 'accepted');
  f.service.inspect(
    {
      ...f.ctx,
      thread: {},
      key: 'accepted',
      acceptedPromptId: 'accepted',
      mountedTurnKeys: ['accepted'],
    },
    300,
  );
  assert.equal(f.service.pending().key, 'accepted');
});

test('a different accepted prompt on the same streaming key is not a valid completion', () => {
  const f = fixture();
  f.service.inspect({ ...f.ctx, state: 'in_progress', acceptedPromptId: 'first' }, 100);
  const changed = { ...f.ctx, acceptedPromptId: 'second' };
  f.service.inspect(changed, 200);
  f.service.inspect(changed, 2200);
  assert.equal(f.stops.length, 1);
  assert.equal(f.sends.length + f.smart.length, 0);
});

test('canonical observation exception does not migrate a completed pending turn', () => {
  const f = fixture();
  f.settings.automationRecoveryEnabled = false;
  f.service.queueCompleted({ ...f.ctx, key: 'temporary', acceptedPromptId: 'accepted' }, 100);
  const changed = {
    ...f.ctx,
    thread: {},
    key: 'accepted',
    acceptedPromptId: 'accepted',
    mountedTurnKeys: ['accepted'],
  };
  f.service.inspect(changed, 200);
  f.service.inspect(changed, 2200);
  assert.equal(f.stops.length, 1);
  assert.equal(f.sends.length + f.smart.length, 0);
});

test('both modes replenish context recovery only after confirmed automatic continuation', () => {
  for (const mode of ['classic', 'smart']) {
    const f = fixture();
    f.settings.automationMode = mode;
    f.settings.contextRecoveryEnabled = true;
    f.settings.contextRecoveryChecks = 1;
    const generating = { ...f.ctx, state: 'in_progress' };
    const mismatch = { ...f.ctx, key: 'other' };
    f.service.inspect(generating, 100);
    f.service.inspect(mismatch, 200);
    f.service.inspect(mismatch, 2200);
    assert.equal(f.stops.length, 0);
    f.service.inspect(f.ctx, 2300);
    f.service.inspect(f.ctx, 2800);
    assert.equal(f.sends.length + f.smart.length, 1);
    f.service.takePending();
    f.service.confirmContinuation();
    f.service.inspect({ ...generating, key: 'next' }, 3000);
    f.service.inspect(mismatch, 3100);
    f.service.inspect(mismatch, 5100);
    assert.equal(f.stops.length, 0);
    f.service.inspect(mismatch, 7100);
    assert.equal(f.stops.length, 1);
    assert.equal(f.sends.length + f.smart.length, 1);
  }
});

test('returning to the original turn does not replenish the recovery allowance', () => {
  const f = fixture();
  f.settings.contextRecoveryEnabled = true;
  f.settings.contextRecoveryChecks = 1;
  const generating = { ...f.ctx, state: 'in_progress' };
  const mismatch = { ...f.ctx, key: 'other' };
  f.service.inspect(generating, 100);
  f.service.inspect(mismatch, 200);
  f.service.inspect(mismatch, 2200);
  f.service.inspect(generating, 2300);
  f.service.inspect(mismatch, 2400);
  f.service.inspect(mismatch, 4400);
  assert.equal(f.stops.length, 1);
  assert.equal(f.sends.length, 0);
});

test('changed key and prompt may recover only with independently matching user message identity', () => {
  for (const mode of ['classic', 'smart']) {
    const f = fixture();
    f.settings.automationMode = mode;
    f.settings.contextRecoveryEnabled = true;
    const generating = {
      ...f.ctx,
      thread: {},
      key: 'temporary',
      acceptedPromptId: 'temporary',
      userMessageId: 'same-message',
      state: 'in_progress',
    };
    const complete = {
      ...f.ctx,
      thread: {},
      key: 'canonical',
      acceptedPromptId: 'canonical',
      userMessageId: 'same-message',
      mountedTurnKeys: ['canonical'],
    };
    f.service.inspect(generating, 100);
    f.service.inspect(complete, 200);
    f.service.inspect(complete, 2200);
    f.service.inspect(complete, 2450);
    assert.equal(f.service.pending(), null);
    f.service.inspect(complete, 2700);
    assert.equal(f.service.pending().key, 'canonical');
    f.service.inspect(complete, 3199);
    assert.equal(f.sends.length + f.smart.length, 0);
    f.service.inspect(complete, 3200);
    assert.equal(f.sends.length, mode === 'classic' ? 1 : 0);
    assert.equal(f.smart.length, mode === 'smart' ? 1 : 0);
  }
});

test('an unrelated replacement exhausts bounded recovery without sending', () => {
  for (const userMessageId of [null, 'unrelated']) {
    const f = fixture();
    f.settings.automationRecoveryEnabled = false;
    f.settings.contextRecoveryEnabled = true;
    f.settings.contextRecoveryChecks = 2;
    const generating = {
      ...f.ctx,
      thread: {},
      key: 'old',
      acceptedPromptId: 'old',
      userMessageId: 'original',
      state: 'in_progress',
    };
    const mismatch = {
      ...f.ctx,
      thread: {},
      key: 'new',
      acceptedPromptId: 'new',
      userMessageId,
      mountedTurnKeys: ['new'],
    };
    f.service.inspect(generating, 100);
    f.service.inspect(mismatch, 200);
    for (const now of [2200, 2450, 4200, 4450]) f.service.inspect(mismatch, now);
    assert.equal(f.stops.length, 0);
    f.service.inspect(mismatch, 6200);
    assert.equal(f.stops.length, 1);
    assert.equal(f.sends.length + f.smart.length, 0);
  }
});

test('automation fallback resumes both modes after context retries are exhausted', () => {
  for (const mode of ['classic', 'smart']) {
    const f = fixture();
    f.settings.automationMode = mode;
    f.settings.contextRecoveryEnabled = true;
    f.settings.contextRecoveryChecks = 1;
    f.settings.automationRecoveryEnabled = true;
    const old = { ...f.ctx, key: 'old', state: 'in_progress' };
    const current = {
      ...f.ctx,
      thread: {},
      key: 'new',
      acceptedPromptId: 'new',
      mountedTurnKeys: ['new'],
    };
    f.service.inspect(old, 100);
    f.service.inspect(current, 200);
    f.service.inspect(current, 2200);
    f.service.inspect(current, 4200);
    assert.equal(f.service.pending().automationRecovery, true);
    assert.equal(f.sends.length + f.smart.length, 0);
    f.service.inspect(current, 4450);
    f.service.inspect(current, 4950);
    assert.equal(f.sends.length, mode === 'classic' ? 1 : 0);
    assert.equal(f.smart.length, mode === 'smart' ? 1 : 0);
    assert.equal(f.stops.length, 0);
  }
});

test('automation fallback respects the Classic stop marker', () => {
  const f = fixture();
  f.settings.automationRecoveryEnabled = true;
  f.limit('DONE', true);
  f.service.inspect({ ...f.ctx, key: 'old', state: 'in_progress' }, 100);
  const current = {
    ...f.ctx,
    thread: {},
    key: 'new',
    acceptedPromptId: 'new',
    mountedTurnKeys: ['new'],
  };
  f.service.inspect(current, 200);
  f.service.inspect(current, 2200);
  f.service.inspect(current, 2450);
  f.service.inspect(current, 2950);
  assert.equal(f.sends.length, 0);
  assert.equal(f.stops[0][1], 'completed');
});
