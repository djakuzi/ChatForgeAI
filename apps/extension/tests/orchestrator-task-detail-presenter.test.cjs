'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const model = loadTestModule('src/app/domain/orchestrator/model.ts');
const { orchestratorTaskDetail } = loadTestModule(
  'src/app/view/orchestrator/task-detail-presenter.ts',
);

function fixture() {
  const workflow = model.orchestratorDefaultWorkflow().map((node) => ({
    ...node,
    chatUrl: 'https://chatgpt.com/g/project/c/' + node.id,
  }));
  const project = model.orchestratorProject({
    id: 'p',
    name: 'Project',
    projectRoute: '/g/project',
    context: 'Follow AGENTS.md',
    workflow,
  });
  const task = model.orchestratorStart(model.orchestratorTask(project, 't', 'Implement feature'));
  return { ...task, order: 1, createdAt: 0 };
}

test('Orchestrator task detail preserves draft reset and manual handoff rules', () => {
  const task = fixture();
  const view = orchestratorTaskDetail(task, task, false);
  assert.equal(view.changed, false);
  assert.equal(view.heading, 'Задача 1');
  assert.equal(view.handoffHidden, false);
  assert.equal(view.autoRunDisabled, false);
  assert.equal(view.preparedPrompt, model.orchestratorPrompt(task));
  assert.equal(orchestratorTaskDetail(task, { ...task, step: 0 }, false).changed, true);
  assert.equal(orchestratorTaskDetail(task, null, false).changed, true);
});

test('Orchestrator detail blocks replay of a claimed auto step', () => {
  const task = fixture();
  task.autoTurn = { step: task.step, token: 'token', active: true, startedAt: 0 };
  const stopped = orchestratorTaskDetail(task, task, false);
  assert.equal(stopped.autoRunDisabled, true);
  assert.equal(stopped.autoRecoverHidden, false);
  const running = orchestratorTaskDetail(task, task, true);
  assert.equal(running.handoffHidden, true);
  assert.equal(running.autoStopHidden, false);
  assert.equal(running.autoRecoverHidden, true);
});

test('Orchestrator detail hides handoff and auto start until release preflight', () => {
  const task = fixture();
  task.agentId = 'release';
  task.config.githubRepo = 'owner/repo';
  task.config.githubWorkflows = ['verify.yml'];
  const view = orchestratorTaskDetail(task, null, false);
  assert.equal(view.preflightHidden, false);
  assert.equal(view.autoRunDisabled, true);
  assert.equal(view.handoffHidden, true);
  assert.equal(view.preparedPrompt, '');
  assert.equal(view.releaseEvidenceRequired, false);
});

test('Orchestrator detail projects recovery, verification and terminal states', () => {
  const task = fixture();
  const blocked = orchestratorTaskDetail({ ...task, state: 'blocked' }, task, false);
  assert.deepEqual(
    Array.from(blocked.recovery, (option) => option.value),
    ['resume', 'rotate'],
  );
  const verifying = orchestratorTaskDetail(
    { ...task, state: 'awaiting_verification' },
    task,
    false,
  );
  assert.equal(verifying.verificationHidden, false);
  assert.equal(verifying.recovery[0].value, 'reject_release');
  const complete = orchestratorTaskDetail(
    {
      ...task,
      state: 'completed',
      verification: { method: 'manual', evidence: 'Evidence', at: 0 },
    },
    task,
    false,
  );
  assert.equal(complete.cancelHidden, true);
  assert.equal(complete.deleteHidden, false);
  assert.equal(complete.report, 'Ручная проверка: Evidence');
  assert.equal(complete.preparedPrompt, '');
});
