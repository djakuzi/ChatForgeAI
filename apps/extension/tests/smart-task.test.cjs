'use strict';

const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');
const test = require('node:test');

const context = vm.createContext({});
vm.runInContext(readRuntimeSource('src/app/domain/settings/settings.ts'), context);
for (const name of ['protocol', 'prompts', 'state-machine']) {
  vm.runInContext(readRuntimeSource('src/app/domain/automation/smart/' + name + '.ts'), context);
}
const { markers, parse, startPrompt, continuation, initial, decide } = vm.runInContext(
  '({markers: SMART_TASK_MARKERS, parse: parseSmartTaskStatus, startPrompt: smartTaskStartPrompt, continuation: smartTaskContinuationPrompt, initial: smartTaskInitialState, decide: smartTaskDecision})',
  context,
);
const decision = (status, state = initial(), now = 0, iterations = 0) =>
  decide(status, state, { now, iterations, maxIterations: 20 });

test('Smart Task accepts only a standalone final status', () => {
  for (const marker of markers) {
    assert.equal(parse('Результат\r\n' + marker + '\r\n  \n'), marker);
  }
  for (const response of [
    '',
    null,
    'TASK_COMPLETED — готово',
    'TASK_COMPLETED\nПродолжаю работу',
    'task_completed',
    '> TASK_COMPLETED',
    '- TASK_COMPLETED',
    '**TASK_COMPLETED**',
    '`TASK_COMPLETED`',
    '```text\nTASK_COMPLETED',
    '```text\nTASK_COMPLETED\n```',
    '~~~\nTASK_COMPLETED',
    'TASK_CONTINUE\nTASK_COMPLETED',
  ]) {
    assert.equal(parse(response), null, String(response));
  }
  assert.equal(parse('Пример: TASK_COMPLETED\nTASK_CONTINUE'), 'TASK_CONTINUE');
  assert.equal(parse('```\nTASK_COMPLETED\n```\nTASK_CONTINUE'), 'TASK_CONTINUE');
});

test('Smart Task prompts preserve protocol and never automatically authorize actions', () => {
  const prompt = startPrompt('Дополнительные инструкции.');
  for (const marker of markers) assert.ok(prompt.includes(marker));
  assert.ok(prompt.includes('Дополнительные инструкции.'));
  for (const marker of ['TASK_COMPLETED', 'TASK_CONFIRMATION', 'TASK_NEEDS_INPUT', 'TASK_BLOCKED'])
    assert.equal(continuation(marker), null);
  for (const marker of ['TASK_CONTINUE', 'TASK_WAITING', 'TASK_ERROR', null])
    assert.equal(typeof continuation(marker), 'string');
});

test('Smart Task terminal and human-input statuses have priority over the limit', () => {
  assert.equal(decision('TASK_COMPLETED', initial(), 0, 20).reason, 'completed');
  assert.equal(decision('TASK_BLOCKED', initial(), 0, 20).reason, 'blocked');
  assert.equal(decision('TASK_CONFIRMATION', initial(), 0, 20).action, 'pause');
  assert.equal(decision('TASK_NEEDS_INPUT', initial(), 0, 20).action, 'pause');
  assert.equal(decision('TASK_CONTINUE', initial(), 0, 20).reason, 'iteration_limit');
  assert.equal(decision('TASK_CONTINUE').action, 'send');
});

test('Smart Task waiting uses bounded backoff and an independent time limit', () => {
  let state = initial();
  let now = 0;
  for (const delay of [15000, 30000, 60000, 120000, 120000]) {
    const next = decision('TASK_WAITING', state, now);
    assert.equal(next.action, 'wait');
    assert.equal(next.delay, delay);
    assert.equal(next.nextState.waitChecks, state.waitChecks + 1);
    state = next.nextState;
    now += delay;
  }
  assert.equal(decision('TASK_WAITING', state, now).reason, 'wait_limit');
  const first = decision('TASK_WAITING');
  assert.equal(decision('TASK_WAITING', first.nextState, 590000).reason, 'wait_limit');
  const resumed = decision('TASK_CONTINUE', first.nextState, 15000);
  assert.equal(resumed.nextState.waitingSince, null);
  assert.equal(resumed.nextState.waitChecks, 0);
});

test('Smart Task retry and clarification budgets cannot be reset by alternating statuses', () => {
  const original = initial();
  const first = decision('TASK_ERROR', original);
  assert.equal(original.errorRetries, 0);
  assert.equal(first.reason, 'recover');
  const second = decision('TASK_ERROR', decision('TASK_CONTINUE', first.nextState).nextState);
  assert.equal(second.reason, 'recover');
  assert.equal(decision('TASK_ERROR', second.nextState).reason, 'retry_limit');
  const unknown = decision(null);
  assert.equal(unknown.reason, 'clarify');
  assert.equal(
    decision(null, decision('TASK_CONTINUE', unknown.nextState).nextState).action,
    'pause',
  );
});

test('Smart Task applies custom backoff and zero retry budgets', () => {
  const settings = {
    smartWaitInitial: 5,
    smartWaitMax: 7,
    smartWaitChecks: 2,
    smartWaitMinutes: 1,
    smartErrorRetries: 0,
    smartClarifications: 0,
  };
  const options = { now: 0, iterations: 0, maxIterations: 20, settings };
  const first = decide('TASK_WAITING', initial(), options);
  assert.equal(first.delay, 5000);
  const second = decide('TASK_WAITING', first.nextState, { ...options, now: 5000 });
  assert.equal(second.delay, 7000);
  assert.equal(decide('TASK_WAITING', second.nextState, options).reason, 'wait_limit');
  assert.equal(decide('TASK_ERROR', initial(), options).reason, 'retry_limit');
  assert.equal(decide(null, initial(), options).reason, 'unknown_status');
  assert.match(startPrompt('Custom'), /Самостоятельно принимай/);
  assert.match(startPrompt('Custom'), /Custom/);
});

test('Smart Task custom markers map to stable statuses and reject conflicts', () => {
  const settings = { smartCompletedMarker: 'DONE', smartBlockedMarker: 'BLOCKED' };
  const validate = vm.runInContext('validateSettings', context);
  assert.equal(validate(settings), null);
  assert.equal(parse('Finished\nDONE', settings), 'TASK_COMPLETED');
  assert.equal(parse('BLOCKED', settings), 'TASK_BLOCKED');
  assert.equal(parse('TASK_COMPLETED', settings), null);
  assert.equal(parse('DONE\nBLOCKED', settings), null);
  assert.equal(parse('```\nDONE\n```', settings), null);
  assert.ok(startPrompt('', settings).includes('DONE —'));
  assert.ok(startPrompt('', settings).includes('BLOCKED —'));
  assert.ok(!startPrompt('', settings).includes('TASK_COMPLETED —'));
  assert.ok(validate({ ...settings, smartBlockedMarker: 'DONE' }));
  assert.ok(validate({ smartCompletedMarker: 'TASK_BLOCKED' }));
  assert.ok(validate({ smartCompletedMarker: 'two words' }));
});

test('Smart Task templates expand configured markers and validate variables', () => {
  const validate = vm.runInContext('validateSettings', context);
  const defaults = vm.runInContext('DEFAULTS', context);
  const settings = {
    smartCompletedMarker: 'DONE',
    smartErrorPrompt: 'Исправь ошибку; если готово, напиши {{completed}}.',
  };
  assert.equal(validate(settings), null);
  assert.match(startPrompt('', settings), /DONE —/);
  assert.doesNotMatch(startPrompt('', settings), /\{\{/);
  assert.equal(continuation('TASK_ERROR', settings), 'Исправь ошибку; если готово, напиши DONE.');
  assert.equal(continuation('TASK_CONTINUE'), 'Дальше');
  assert.equal(continuation('TASK_CONTINUE', { message: 'Ещё' }), 'Ещё');
  assert.equal(
    continuation('TASK_CONTINUE', {
      smartStrategy: 'contextual',
      smartContinuePrompt: 'Проверь результат.',
    }),
    'Проверь результат.',
  );
  assert.ok(validate({ smartErrorPrompt: '{{unknown}}' }));
  assert.ok(
    validate({ smartStartTemplate: defaults.smartStartTemplate.replace('{{blocked}}', '') }),
  );
  assert.ok(validate({ smartCompletedMarker: null }));
  assert.ok(validate({ smartCompletedMarker: 'DONE', smartBlockedMarker: 'done' }));
  assert.ok(validate({ smartCompletedMarker: 'task_blocked' }));
});

test('marker-free policy never treats malformed status as ordinary continuation', () => {
  const hasMarker = vm.runInContext('smartTaskHasMarker', context);
  assert.equal(hasMarker('Работа продолжается.'), false);
  assert.equal(hasMarker('**task_completed**'), true);
  assert.equal(hasMarker('TASK_COMPLETED', { smartCompletedMarker: 'DONE' }), true);
  assert.equal(hasMarker('> DONE', { smartCompletedMarker: 'DONE' }), true);
  assert.equal(
    parse('TASK_BLOCKED\nNEXT', { smartContinueMarker: 'NEXT', smartBlockedMarker: 'BLOCKED' }),
    null,
  );
  assert.equal(decision('NO_STATUS').reason, 'continue');
  assert.equal(decision(null).reason, 'clarify');
  const options = { now: 0, iterations: 0, maxIterations: 20 };
  assert.equal(
    decide('NO_STATUS', initial(), { ...options, settings: { smartStrategy: 'contextual' } })
      .reason,
    'clarify',
  );
  assert.equal(
    decide('NO_STATUS', initial(), { ...options, settings: { smartMissingStatus: 'pause' } })
      .action,
    'pause',
  );
});

test('disabled marker preferences validate and filter startup instructions', () => {
  const validate = vm.runInContext('validateSettings', context);
  const settings = { smartDisabledMarkers: ['TASK_COMPLETED', 'TASK_WAITING'] };
  assert.equal(validate(settings), null);
  assert.ok(validate({ smartDisabledMarkers: 'TASK_WAITING' }));
  assert.ok(validate({ smartDisabledMarkers: ['UNKNOWN'] }));
  assert.ok(validate({ smartDisabledMarkers: ['TASK_WAITING', 'TASK_WAITING'] }));
  assert.doesNotMatch(startPrompt('', settings), /TASK_COMPLETED|TASK_WAITING/);
  assert.match(startPrompt('', settings), /TASK_ERROR/);
  assert.doesNotMatch(startPrompt('', { smartDisabledMarkers: [...markers] }), /TASK_/);
  assert.equal(decision('DISABLED_SAFETY').reason, 'disabled_safety');
});

test('marker validation identifies the exact conflicting field', () => {
  const invalid = vm.runInContext('invalidSmartMarker', context);
  assert.equal(invalid({ smartCompletedMarker: 'TASK_BLOCKED' }), 'TASK_COMPLETED');
  assert.equal(
    invalid({ smartCompletedMarker: 'Done', smartWaitingMarker: 'done' }),
    'TASK_WAITING',
  );
  assert.equal(invalid({ smartCompletedMarker: 'two words' }), 'TASK_COMPLETED');
  assert.equal(invalid({ smartCompletedMarker: 'DONE' }), undefined);
});

test('Smart Task classic exports preserve settings dependencies and reinjection', () => {
  const sandbox = vm.createContext({});
  const files = [
    'src/app/domain/settings/settings.ts',
    'src/app/domain/automation/smart/protocol.ts',
    'src/app/domain/automation/smart/prompts.ts',
    'src/app/domain/automation/smart/state-machine.ts',
  ];
  const source = files.map(readRuntimeSource).join('\n');
  vm.runInContext(source, sandbox);
  vm.runInContext(source, sandbox);
  assert.equal(
    sandbox.parseSmartTaskStatus('NEXT', { smartContinueMarker: 'NEXT' }),
    'TASK_CONTINUE',
  );
  assert.equal(sandbox.smartTaskContinuationPrompt('TASK_CONFIRMATION'), null);
  const decision = sandbox.smartTaskDecision('TASK_NEEDS_INPUT', sandbox.smartTaskInitialState(), {
    now: 0,
    iterations: 20,
    maxIterations: 20,
  });
  assert.equal(decision.action, 'pause');
  assert.equal(decision.reason, 'input');
  assert.equal(vm.runInContext('typeof require', sandbox), 'undefined');
  assert.equal(vm.runInContext('typeof exports', sandbox), 'undefined');
});
