const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { createSmartContinuationService: createService } = loadTestModule(
  'src/app/domain/automation/runtime/smart-continuation.ts',
);

function fixture() {
  const ctx = { turn: {}, editor: {} };
  const state = {
    pending: { expires: 10000 },
    settings: { maxIterations: 5, smartWaitMinutes: 1, smartCompletedMarker: 'DONE' },
    smartState: { waitingSince: null },
    iterations: 2,
  };
  let status = 'TASK_CONTINUE';
  let decision = { action: 'send', reason: 'continue', delay: 0, nextState: {} };
  let prompt = 'next';
  const decisions = [];
  const prompts = [];
  const stops = [];
  const holds = [];
  const sends = [];
  const schedules = [];
  const phases = [];
  const service = createService({
    getState: () => state,
    readStatus: () => status,
    decide(value, model, input) {
      decisions.push({ value, model, input });
      return decision;
    },
    marker: (value) => value,
    continuationPrompt(value) {
      prompts.push(value);
      return prompt;
    },
    add: () => {},
    stop: (...args) => stops.push(args),
    holdSmart: (reason) => holds.push(reason),
    setPhase: (...args) => phases.push(args),
    schedule: (when) => schedules.push(when),
    send: (...args) => sends.push(args),
  });
  return {
    service,
    state,
    ctx,
    decisions,
    prompts,
    stops,
    holds,
    sends,
    schedules,
    phases,
    setStatus: (value) => (status = value),
    setDecision: (value) => (decision = value),
    setPrompt: (value) => (prompt = value),
  };
}

test('a continuation caches the decision without committing its next state', () => {
  const f = fixture();
  f.service.inspect(f.ctx, 'response', 100);
  assert.equal(f.decisions.length, 1);
  assert.equal(f.decisions[0].input.iterations, 2);
  assert.equal(f.decisions[0].input.response, 'response');
  assert.equal(f.state.smartState.waitingSince, null);
  assert.equal(f.state.pending.smartPlan.dueAt, 100);
  assert.deepEqual(f.sends[0], [f.ctx, 'next', 'smart-continue']);
  f.service.inspect(f.ctx, 'response', 101);
  assert.equal(f.decisions.length, 1);
  f.service.inspect(f.ctx, 'changed', 102);
  assert.equal(f.decisions.length, 2);
});

test('waiting preserves the original plan across response changes and honors its deadline', () => {
  const f = fixture();
  f.setStatus('TASK_WAITING');
  f.setDecision({
    action: 'wait',
    reason: 'wait',
    delay: 500,
    nextState: { waitingSince: 100 },
  });
  f.service.inspect(f.ctx, 'waiting', 100);
  f.service.inspect(f.ctx, 'changed', 200);
  assert.equal(f.decisions.length, 1);
  assert.deepEqual(f.schedules, [600, 600]);
  assert.equal(f.sends.length, 0);
  assert.equal(f.state.pending.smartWaitingSince, 100);
  f.service.inspect(f.ctx, 'changed', 600);
  assert.equal(f.sends.length, 1);
  f.service.inspect(f.ctx, 'changed', 60100);
  assert.equal(f.holds.length, 1);
  assert.equal(f.sends.length, 1);
});

test('a replan for waiting retains the first observed waiting timestamp', () => {
  const f = fixture();
  f.setStatus('TASK_WAITING');
  f.setDecision({ action: 'wait', delay: 1000, nextState: { waitingSince: 100 } });
  f.service.inspect(f.ctx, 'waiting', 100);
  f.state.pending.smartPlan = null;
  f.service.inspect(f.ctx, 'waiting', 200);
  assert.equal(f.decisions[1].model.waitingSince, 100);
  assert.equal(f.state.smartState.waitingSince, null);
});

test('terminal and protective decisions stop or pause without preparing a message', () => {
  const completed = fixture();
  completed.setDecision({ action: 'stop', reason: 'completed', delay: 0 });
  completed.service.inspect(completed.ctx, 'done', 100);
  assert.deepEqual(completed.stops, [['Smart Task: задача завершена (DONE).', 'completed']]);
  assert.equal(completed.sends.length, 0);
  const blocked = fixture();
  blocked.setDecision({ action: 'pause', reason: 'confirmation', delay: 0 });
  blocked.service.inspect(blocked.ctx, 'confirm', 100);
  assert.equal(blocked.holds.length, 1);
  assert.equal(blocked.sends.length, 0);
});

test('missing editor waits until expiration without requesting a prompt', () => {
  const f = fixture();
  const ctx = { ...f.ctx, editor: null };
  f.service.inspect(ctx, 'response', 100);
  assert.deepEqual(f.schedules, [10000]);
  f.service.inspect(ctx, 'response', 10000);
  assert.equal(f.stops.length, 1);
  assert.equal(f.prompts.length, 0);
  assert.equal(f.sends.length, 0);
});

test('an absent continuation prompt pauses and missing status is passed as null', () => {
  const f = fixture();
  f.setStatus('NO_STATUS');
  f.setDecision({ action: 'send', reason: 'clarify', delay: 0, nextState: {} });
  f.setPrompt('');
  f.service.inspect(f.ctx, 'response', 100);
  assert.deepEqual(f.prompts, [null]);
  assert.equal(f.holds.length, 1);
  assert.equal(f.sends.length, 0);
});

test('other work request uses the configured continuation prompt', () => {
  const f = fixture();
  f.setStatus('TASK_CONFIRMATION');
  f.setDecision({ action: 'send', reason: 'other_work', delay: 0, nextState: {} });
  f.service.inspect(f.ctx, 'approval needed', 100);
  assert.equal(f.sends.length, 1);
  assert.deepEqual(f.prompts, ['TASK_CONFIRMATION']);
  assert.equal(f.sends[0][1], 'next');
});
