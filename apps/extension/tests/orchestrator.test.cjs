const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

const model = vm.runInNewContext(
  fs.readFileSync('src/core/orchestrator/model.js', 'utf8') +
    '\n({' +
    'orchestratorDefaultWorkflow, orchestratorProject, orchestratorTask, orchestratorNext, ' +
    'orchestratorStart, orchestratorAccept, orchestratorReplaceSession, orchestratorPrompt' +
    '})',
);

function project(limits = {}) {
  const workflow = model.orchestratorDefaultWorkflow().map((node) => ({
    ...node,
    chatUrl: 'https://chatgpt.com/g/project/c/' + node.id,
  }));
  return model.orchestratorProject({
    id: 'p',
    name: 'Project',
    projectRoute: '/g/project',
    context: 'Follow AGENTS.md',
    workflow,
    limits,
  });
}
function start(limits) {
  return model.orchestratorStart(model.orchestratorTask(project(limits), 't', 'Implement feature'));
}
function result(task, status, extra = {}) {
  return JSON.stringify({
    version: 1,
    taskId: task.id,
    step: task.step,
    agentId: task.agentId,
    status,
    output: 'Evidence and checkpoint',
    ...extra,
  });
}
function advance(task, status, extra) {
  return model.orchestratorAccept(task, result(task, status, extra));
}

test('standard workflow requires approval of the exact revision', () => {
  let task = advance(advance(start(), 'COMPLETE'), 'COMPLETE');
  task = advance(task, 'IN_PROGRESS');
  task = advance(task, 'COMPLETE', { revision: 'abc' });
  assert.throws(() => advance(task, 'APPROVED', { revision: 'different' }), /revision/);
  task = advance(task, 'CHANGES_REQUIRED');
  assert.equal(task.agentId, 'developer');
  task = advance(task, 'COMPLETE', { revision: 'def' });
  task = advance(task, 'APPROVED', { revision: 'def' });
  assert.equal(task.agentId, 'release');
  assert.throws(() => advance(task, 'RELEASED', { revision: 'abc' }), /approval/);
  task = advance(task, 'RELEASED', { revision: 'def' });
  assert.equal(task.state, 'completed');
  assert.equal(task.artifacts.length, 8);
});

test('rejects duplicate or stale results and unsupported transitions', () => {
  const task = start();
  const envelope = result(task, 'COMPLETE');
  const next = model.orchestratorAccept(task, envelope);
  assert.throws(() => model.orchestratorAccept(next, envelope), /Stale/);
  assert.throws(() => advance(task, 'RELEASED'), /not allowed/);
  assert.throws(() => model.orchestratorAccept(task, 'not JSON'));
});

test('enforces bounded iterations, retries and review cycles', () => {
  assert.equal(advance(start({ iterations: 1 }), 'IN_PROGRESS').state, 'failed');
  assert.equal(advance(start({ retries: 1 }), 'RETRY').state, 'failed');
  let task = advance(advance(start({ reviews: 1 }), 'COMPLETE'), 'COMPLETE');
  task = advance(task, 'COMPLETE', { revision: 'abc' });
  assert.equal(advance(task, 'CHANGES_REQUIRED').state, 'failed');
});

test('rotation preserves artifacts and rejects a different project or an assigned chat', () => {
  const task = advance(start(), 'CONTEXT_LIMIT');
  assert.equal(task.state, 'awaiting_session');
  assert.throws(
    () => model.orchestratorReplaceSession(task, 'https://chatgpt.com/g/other/c/new'),
    /different project/,
  );
  assert.throws(
    () => model.orchestratorReplaceSession(task, 'https://chatgpt.com/g/project/c/planner'),
    /different conversation/,
  );
  const next = model.orchestratorReplaceSession(task, 'https://chatgpt.com/g/project/c/new');
  assert.equal(next.state, 'running');
  assert.equal(next.artifacts.length, 1);
  assert.match(model.orchestratorPrompt(next), /Evidence and checkpoint/);
});

test('queue is sequential and does not advance after unresolved failure', () => {
  const p = project();
  const first = model.orchestratorTask(p, 'first', 'Task one');
  const second = model.orchestratorTask(p, 'second', 'Task two');
  assert.equal(model.orchestratorNext([first, second], p.id).id, 'first');
  assert.equal(model.orchestratorNext([model.orchestratorStart(first), second], p.id), null);
  assert.equal(model.orchestratorNext([{ ...first, state: 'failed' }, second], p.id), null);
  assert.equal(
    model.orchestratorNext([{ ...first, state: 'completed' }, second], p.id).id,
    'second',
  );
});

test('validates conversation identity and snapshots task settings', () => {
  const p = project();
  const task = model.orchestratorTask(p, 't', 'Task');
  p.workflow[0].prompt = 'New role prompt';
  assert.equal(task.config.workflow[0].prompt === p.workflow[0].prompt, false);
  p.workflow[1].chatUrl = p.workflow[0].chatUrl;
  assert.throws(() => model.orchestratorProject(p), /two agents/);
});

test('keeps early handoffs and rejects a previously retired session', () => {
  let task = advance(start(), 'COMPLETE', { output: 'Manager acceptance criteria' });
  task = advance(task, 'COMPLETE', { output: 'Planner architecture decisions' });
  for (let i = 0; i < 12; i++) task = advance(task, 'IN_PROGRESS');
  assert.match(model.orchestratorPrompt(task), /Manager acceptance criteria/);
  assert.match(model.orchestratorPrompt(task), /Planner architecture decisions/);
  task = advance(task, 'CONTEXT_LIMIT');
  task = model.orchestratorReplaceSession(task, 'https://chatgpt.com/g/project/c/new');
  task = advance(task, 'CONTEXT_LIMIT');
  assert.throws(
    () => model.orchestratorReplaceSession(task, 'https://chatgpt.com/g/project/c/developer'),
    /different conversation/,
  );
});
