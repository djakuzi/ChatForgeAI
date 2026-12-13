const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');

const model = vm.runInNewContext(
  readRuntimeSource('src/app/domain/orchestrator/release-model.ts') +
    '\n' +
    fs.readFileSync('src/app/domain/orchestrator/model.js', 'utf8') +
    '\n({' +
    'orchestratorDefaultWorkflow, orchestratorProject, orchestratorTask, orchestratorNext, ' +
    'orchestratorStart, orchestratorAccept, orchestratorReplaceSession, orchestratorPrompt, ' +
    'orchestratorRecover, orchestratorReport, orchestratorFindTab, orchestratorRotationCandidates, ' +
    'orchestratorNeedsPreflight, orchestratorProjectRoute, orchestratorProjectKey, orchestratorChat' +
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

test('validates review and release gates before starting a task', () => {
  const p = project();
  assert.throws(() => model.orchestratorProject({ ...p, start: 'release' }), /review approval/);
  const reviewer = p.workflow.find((node) => node.id === 'reviewer');
  const developer = p.workflow.find((node) => node.id === 'developer');
  developer.transitions.COMPLETE = 'release';
  reviewer.transitions.APPROVED = 'developer';
  assert.throws(() => model.orchestratorProject(p), /review approval/);
});

test('GitHub projects require a full revision and a published release tag in the protocol', () => {
  const p = model.orchestratorProject({ ...project(), githubRepo: 'owner/repo' });
  let task = model.orchestratorStart(model.orchestratorTask(p, 'github', 'Task'));
  task = advance(advance(task, 'COMPLETE'), 'COMPLETE');
  assert.throws(() => advance(task, 'COMPLETE', { revision: 'abc' }), /full lowercase/);
  const revision = 'a'.repeat(40);
  task = advance(task, 'COMPLETE', { revision });
  task = advance(task, 'APPROVED', { revision });
  assert.throws(() => advance(task, 'RELEASED', { revision }), /release tag/);
  task = advance(task, 'RELEASED', { revision, releaseTag: 'v1.0.0' });
  assert.equal(task.releaseTag, 'v1.0.0');
  assert.equal(task.artifacts.at(-1).releaseTag, 'v1.0.0');
});

test('blocked task can resume without resetting counters or accepting stale responses', () => {
  let task = advance(start(), 'IN_PROGRESS');
  task = advance(task, 'BLOCKED');
  const step = task.step;
  task = model.orchestratorRecover(task, 'resume', 'Access restored; previous action checked');
  assert.equal(task.state, 'running');
  assert.equal(task.step, step + 1);
  assert.equal(task.iterations, 1);
  assert.equal(task.retries, 1);
  assert.equal(task.artifacts.at(-1).source, 'operator');
  assert.throws(() => advance(task, 'COMPLETE', { step }), /Stale/);
});

test('operator can rotate an unavailable chat without inventing an agent response', () => {
  let task = advance(start(), 'IN_PROGRESS');
  task = model.orchestratorRecover(task, 'rotate', 'Conversation unavailable');
  assert.equal(task.state, 'awaiting_session');
  assert.equal(task.rotations, 1);
  assert.equal(task.iterations, 1);
  task = model.orchestratorReplaceSession(task, 'https://chatgpt.com/g/project/c/rotated');
  assert.match(model.orchestratorPrompt(task), /Conversation unavailable/);
  assert.equal(task.state, 'running');
});

test('rejected release returns to development and requires fresh review', () => {
  let task = advance(advance(start(), 'COMPLETE'), 'COMPLETE');
  task = advance(task, 'COMPLETE', { revision: 'abc' });
  task = advance(task, 'APPROVED', { revision: 'abc' });
  task = advance(task, 'RELEASED', { revision: 'abc' });
  task = model.orchestratorRecover(
    { ...task, state: 'awaiting_verification' },
    'reject_release',
    'Published artifact does not meet release rules',
  );
  assert.equal(task.state, 'running');
  assert.equal(task.agentId, 'developer');
  assert.equal(task.revision, null);
  assert.equal(task.approvedRevision, null);
  assert.equal(task.releaseTag, null);
  assert.equal(task.reviews, 1);
  assert.match(model.orchestratorPrompt(task), /Published artifact does not meet release rules/);
  task = advance(task, 'COMPLETE', { revision: 'def' });
  assert.throws(() => advance(task, 'APPROVED', { revision: 'abc' }), /revision/);
});

test('recovery cannot restart failed tasks or bypass execution budgets', () => {
  const blocked = advance(start({ retries: 1 }), 'BLOCKED');
  const failed = model.orchestratorRecover(blocked, 'resume', 'Access restored');
  assert.equal(failed.state, 'failed');
  assert.throws(() => model.orchestratorRecover(failed, 'resume', 'Retry'), /not applicable/);
  const rotated = model.orchestratorRecover(start({ steps: 1 }), 'rotate', 'No response');
  assert.equal(rotated.state, 'failed');
  assert.throws(
    () => model.orchestratorRecover(start(), 'reject_release', 'Not published'),
    /not applicable/,
  );
});

test('prompt bounds artifact context and retains full results in the report', () => {
  const p = project();
  const task = model.orchestratorStart(model.orchestratorTask(p, 't', 'Original request'));
  task.artifacts = Array.from({ length: 10 }, (_, index) => ({
    step: index + 1,
    agentId: 'agent-' + index,
    status: 'COMPLETE',
    output: 'x'.repeat(16000),
  }));
  const prompt = model.orchestratorPrompt(task);
  const context = JSON.parse(prompt.split('Context (JSON):\n')[1]);
  assert.equal(context.artifacts.length, 10);
  assert.equal(
    context.artifacts.reduce((sum, item) => sum + item.output.length, 0),
    64000,
  );
  assert.equal(context.artifacts.at(-1).truncated, false);
  assert.equal(
    context.artifacts.slice(0, -1).every((item) => item.truncated),
    true,
  );
  assert.equal(context.task, 'Original request');
  const report = JSON.parse(model.orchestratorReport(task, 123));
  assert.equal(report.version, 1);
  assert.equal(report.exportedAt, 123);
  assert.equal(report.task.artifacts[0].output.length, 16000);
  assert.equal(report.task.prompt, 'Original request');
});

test('retains the active role checkpoint after retries, recovery and chat rotation', () => {
  let task = advance(start(), 'COMPLETE', { output: 'Manager criteria' });
  task = advance(task, 'COMPLETE', { output: 'Planner decisions' });
  task = advance(task, 'IN_PROGRESS', { output: 'Developer checkpoint: completed migration' });
  task = advance(task, 'RETRY', { output: 'Temporary tool error' });
  task = advance(task, 'BLOCKED', { output: 'Access missing' });
  task = model.orchestratorRecover(task, 'resume', 'Access restored');
  task = model.orchestratorRecover(task, 'rotate', 'Chat unavailable');
  task = model.orchestratorReplaceSession(task, 'https://chatgpt.com/g/project/c/new-developer');
  const prompt = model.orchestratorPrompt(task);
  assert.match(prompt, /Manager criteria/);
  assert.match(prompt, /Planner decisions/);
  assert.match(prompt, /Developer checkpoint: completed migration/);
  assert.match(prompt, /Chat unavailable/);
  task = advance(task, 'IN_PROGRESS', { output: 'Developer checkpoint: migration and tests' });
  const updated = model.orchestratorPrompt(task);
  assert.match(updated, /Developer checkpoint: migration and tests/);
  assert.equal(updated.includes('Developer checkpoint: completed migration'), false);
});

test('keeps an agent rotation checkpoint independently of later progress', () => {
  let task = advance(start(), 'IN_PROGRESS', { output: 'Previous work summary' });
  task = advance(task, 'CONTEXT_LIMIT', { output: 'Rotation checkpoint: verify pending tests' });
  task = model.orchestratorReplaceSession(task, 'https://chatgpt.com/g/project/c/new-manager');
  for (let i = 0; i < 5; i++) task = advance(task, 'IN_PROGRESS');
  assert.match(model.orchestratorPrompt(task), /Rotation checkpoint: verify pending tests/);
  task = advance(task, 'COMPLETE', { output: 'Final specification' });
  task = advance(task, 'IN_PROGRESS');
  task = advance(task, 'IN_PROGRESS');
  task = advance(task, 'IN_PROGRESS');
  const prompt = model.orchestratorPrompt(task);
  assert.match(prompt, /Final specification/);
  assert.equal(prompt.includes('Rotation checkpoint: verify pending tests'), false);
});

test('chat navigation reuses only the exact assigned stable conversation', () => {
  const task = start();
  const url = task.config.workflow[0].chatUrl;
  const tabs = [
    { id: 1, url: 'https://chatgpt.com/g/other/c/manager', active: true },
    { id: 2, url: 'https://chatgpt.com/c/manager', active: true },
    { id: 3, url, pendingUrl: 'https://chatgpt.com/c/other' },
    { id: 4, url: url + '/' },
    { id: 5, url, active: true },
  ];
  assert.equal(model.orchestratorFindTab(task, tabs).id, 5);
  assert.equal(model.orchestratorFindTab(task, tabs.slice(0, 4)).id, 4);
  assert.equal(model.orchestratorFindTab(task, tabs.slice(0, 3)), null);
  assert.equal(model.orchestratorFindTab(task, [{ id: 6 }]), null);
});

function semverTask() {
  const p = model.orchestratorProject({ ...project(), semver: true });
  return model.orchestratorStart(model.orchestratorTask(p, 'semver', 'Task'));
}

test('SemVer manager plan computes major, minor and patch targets before development', () => {
  for (const [bump, target] of [
    ['major', 'v3.0.0'],
    ['minor', 'v2.8.0'],
    ['patch', 'v2.7.10'],
  ]) {
    const task = advance(semverTask(), 'COMPLETE', { releasePlan: { baseTag: 'v2.7.9', bump } });
    assert.equal(task.releasePlan.targetTag, target);
    assert.equal(task.artifacts[0].releasePlan.targetTag, target);
    assert.match(model.orchestratorPrompt(task), new RegExp(target.replaceAll('.', '\\.')));
  }
  assert.equal(
    advance(semverTask(), 'COMPLETE', {
      releasePlan: { baseTag: '2.7.9', bump: 'patch', targetTag: '9.9.9' },
    }).releasePlan.targetTag,
    '2.7.10',
  );
});

test('strict SemVer rejects missing or invalid plans and non-manager start', () => {
  assert.throws(() => advance(semverTask(), 'COMPLETE'), /SemVer/);
  for (const baseTag of ['v01.2.3', '1.2.3-beta', '1.2', '9007199254740991.0.0']) {
    assert.throws(
      () => advance(semverTask(), 'COMPLETE', { releasePlan: { baseTag, bump: 'major' } }),
      /SemVer/,
    );
  }
  assert.throws(
    () => model.orchestratorProject({ ...project(), semver: true, start: 'planner' }),
    /manager|connect/,
  );
});

test('planned release tag is required and cannot change during review or recovery', () => {
  let task = advance(semverTask(), 'COMPLETE', {
    releasePlan: { baseTag: '3.1.1', bump: 'minor' },
  });
  task = advance(task, 'COMPLETE');
  task = advance(task, 'COMPLETE', { revision: 'abc' });
  task = advance(task, 'CHANGES_REQUIRED');
  assert.equal(task.releasePlan.targetTag, '3.2.0');
  task = advance(task, 'COMPLETE', { revision: 'def' });
  task = advance(task, 'APPROVED', { revision: 'def' });
  assert.throws(() => advance(task, 'RELEASED', { revision: 'def' }), /release tag/);
  assert.throws(
    () => advance(task, 'RELEASED', { revision: 'def', releaseTag: '4.0.0' }),
    /planned SemVer/,
  );
  task = advance(task, 'RELEASED', { revision: 'def', releaseTag: '3.2.0' });
  assert.equal(task.state, 'completed');
  assert.equal(task.releaseTag, '3.2.0');
  task = model.orchestratorRecover(
    { ...task, state: 'awaiting_verification' },
    'reject_release',
    'Published artifact rejected',
  );
  assert.equal(task.releaseTag, null);
  assert.equal(task.releasePlan.targetTag, '3.2.0');
});

test('rotation suggestions exclude assigned, retired, ambiguous and unrelated conversations', () => {
  let task = advance(start(), 'CONTEXT_LIMIT');
  task = model.orchestratorReplaceSession(task, 'https://chatgpt.com/g/project/c/replacement');
  task = advance(task, 'CONTEXT_LIMIT');
  const other = model.orchestratorProject({
    ...project(),
    id: 'other',
    projectRoute: '/g/other',
    workflow: project().workflow.map((node) => ({
      ...node,
      chatUrl: 'https://chatgpt.com/g/other/c/other-' + node.id,
    })),
  });
  const tabs = [
    { id: 1, url: 'https://chatgpt.com/g/project/c/manager' },
    { id: 2, url: 'https://chatgpt.com/g/project/c/replacement' },
    { id: 3, url: 'https://chatgpt.com/g/project/c/developer' },
    { id: 4, url: 'https://chatgpt.com/g/project/c/other-manager' },
    { id: 5, url: 'https://chatgpt.com/c/unknown' },
    { id: 6, url: 'https://chatgpt.com/g/other/c/new' },
    {
      id: 7,
      url: 'https://chatgpt.com/g/project/c/loading',
      pendingUrl: 'https://chatgpt.com/g/project',
    },
    { id: 8, url: 'https://chatgpt.com/g/project/c/new', title: 'New chat' },
    { id: 9, url: 'https://chatgpt.com/g/project/c/new/' },
  ];
  const candidates = model.orchestratorRotationCandidates(task, [other], tabs);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].url, 'https://chatgpt.com/g/project/c/new');
  assert.equal(candidates[0].title, 'New chat');
  assert.equal(model.orchestratorRotationCandidates(start(), [], tabs).length, 0);
});

test('release prompt requires CI evidence for the exact approved revision and workflows', () => {
  let task = advance(start(), 'COMPLETE');
  task = advance(task, 'COMPLETE');
  task = advance(task, 'COMPLETE', { revision: 'abc' });
  task = advance(task, 'APPROVED', { revision: 'abc' });
  task.config.githubWorkflows = ['verify.yml'];
  assert.equal(model.orchestratorNeedsPreflight(task), true);
  assert.throws(() => model.orchestratorPrompt(task), /preflight/);
  task.preflightVerification = {
    method: 'github',
    revision: 'other',
    checks: [{ file: 'verify.yml', conclusion: 'success' }],
  };
  assert.equal(model.orchestratorNeedsPreflight(task), true);
  task.preflightVerification.revision = 'abc';
  task.preflightVerification.checks[0].conclusion = 'failure';
  assert.equal(model.orchestratorNeedsPreflight(task), true);
  task.preflightVerification.checks[0].conclusion = 'success';
  assert.equal(model.orchestratorNeedsPreflight(task), false);
  assert.match(model.orchestratorPrompt(task), /verify.yml/);
  task.config.githubWorkflows.push('visual.yml');
  assert.equal(model.orchestratorNeedsPreflight(task), true);
});

test('accepts pasted ChatGPT project URLs and canonicalizes project identity', () => {
  const route = '/g/g-p-' + 'a'.repeat(32);
  const full = 'https://chatgpt.com' + route + '-auto-chat/project/?source=sidebar#top';
  const p = project();
  p.projectRoute = full;
  p.workflow = p.workflow.map((node) => ({
    ...node,
    chatUrl: 'https://chatgpt.com' + route + '/c/' + node.id + '?model=auto',
  }));
  const saved = model.orchestratorProject(p);
  assert.equal(saved.projectRoute, route + '-auto-chat');
  assert.equal(saved.workflow[0].chatUrl, 'https://chatgpt.com' + route + '/c/manager');
  assert.equal(model.orchestratorProjectKey(saved.projectRoute), route);
  assert.equal(model.orchestratorProjectRoute(route + '/project'), route);
  assert.equal(model.orchestratorProjectRoute('  ' + full + '  '), route + '-auto-chat');
  const task = advance(
    model.orchestratorStart(model.orchestratorTask(saved, 't', 'Test')),
    'CONTEXT_LIMIT',
  );
  const candidates = model.orchestratorRotationCandidates(
    task,
    [saved],
    [
      { id: 1, url: 'https://chatgpt.com' + route + '/c/new?model=auto' },
      { id: 2, url: 'https://chatgpt.com/g/g-p-' + 'b'.repeat(32) + '/c/new' },
      { id: 3, url: 'https://chatgpt.com/c/unknown' },
    ],
  );
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].url, 'https://chatgpt.com' + route + '/c/new');
  for (const invalid of [
    'https://example.com' + route + '/project',
    'https://chatgpt.com.example.com' + route,
    'https://chatgpt.com' + route + '/c/chat',
    'https://chatgpt.com' + route + '/../project',
    'https://chatgpt.com',
  ])
    assert.throws(() => model.orchestratorProjectRoute(invalid), /ChatGPT/);
  assert.throws(
    () => model.orchestratorChat('https://chatgpt.com/g/g-p-' + 'b'.repeat(32) + '/c/new', route),
    /different project/,
  );
});

test('first SemVer release has an explicit initial tag and no invented baseline', () => {
  const task = advance(semverTask(), 'COMPLETE', {
    releasePlan: { baseTag: null, initialTag: 'v0.1.0', bump: 'minor' },
  });
  assert.equal(task.agentId, 'planner');
  assert.equal(task.releasePlan.baseTag, null);
  assert.equal(task.releasePlan.targetTag, 'v0.1.0');
  for (const initialTag of [undefined, 'v01.0.0', '1.0.0-beta', '1.0']) {
    assert.throws(
      () =>
        advance(semverTask(), 'COMPLETE', {
          releasePlan: { baseTag: null, initialTag, bump: 'minor' },
        }),
      /SemVer/,
    );
  }
});

test('accepts a single JSON code fence and gives actionable parse errors', () => {
  const task = start();
  const raw = result(task, 'COMPLETE');
  assert.equal(model.orchestratorAccept(task, '```json\n' + raw + '\n```').agentId, 'planner');
  assert.throws(() => model.orchestratorAccept(task, '{\\\n&#x20; "version": 1}'), /JSON/);
  assert.throws(() => model.orchestratorAccept(task, 'prose\n' + raw), /JSON/);
});

test('accepts a 24927-character manager result and forwards the complete specification', () => {
  const marker = '\nFinal acceptance criteria: verify release and deployment.';
  const heading = 'Техническое задание\n';
  const output = heading + 'x'.repeat(24927 - marker.length - heading.length) + marker;
  assert.equal(output.length, 24927);
  const task = advance(start(), 'COMPLETE', { output });
  assert.equal(task.agentId, 'planner');
  assert.equal(task.artifacts[0].output, output);
  const planner = JSON.parse(model.orchestratorPrompt(task).split('Context (JSON):\n')[1]);
  assert.equal(planner.artifacts[0].output, output);
  assert.equal(planner.artifacts[0].truncated, false);
  const plan = 'p'.repeat(32000);
  const developerTask = advance(task, 'COMPLETE', { output: plan });
  const developer = JSON.parse(
    model.orchestratorPrompt(developerTask).split('Context (JSON):\n')[1],
  );
  assert.equal(developer.artifacts[0].output, output);
  assert.equal(developer.artifacts[1].output, plan);
  assert.throws(() => advance(start(), 'COMPLETE', { output: 'x'.repeat(32001) }), /32001.*32000/);
  assert.throws(() => model.orchestratorAccept(start(), 'x'.repeat(200001)), /200001.*200000/);
});

test('accepts escaped JSON over the previous envelope limit and bounds the serialized context', () => {
  const output = 'A\u0001'.repeat(16000);
  const initial = start();
  const raw = result(initial, 'COMPLETE', { output });
  assert.ok(raw.length > 40000);
  const task = model.orchestratorAccept(initial, raw);
  assert.equal(task.artifacts[0].output, output);
  const prompt = model.orchestratorPrompt(task);
  const context = JSON.parse(prompt.split('Context (JSON):\n')[1]);
  assert.ok(prompt.length <= 200000);
  assert.equal(context.artifacts[0].truncated, true);
  assert.equal(context.artifacts[0].originalLength, 32000);
  assert.ok(output.startsWith(context.artifacts[0].output));
  assert.equal(JSON.parse(model.orchestratorReport(task)).task.artifacts[0].output, output);
});

test('malformed project inputs and agent envelopes fail closed', () => {
  for (const input of [null, [], { ...project(), limits: { retries: '2' } }]) {
    assert.throws(() => model.orchestratorProject(input));
  }
  const p = project();
  const workflow = p.workflow.map((node) =>
    node.id === 'manager' ? { ...node, transitions: { COMPLETE: 1 } } : node,
  );
  assert.throws(() => model.orchestratorProject({ ...p, workflow }), /transition target/);
  const task = start();
  assert.throws(() => model.orchestratorAccept(task, 'null'), /Stale/);
  assert.throws(() => advance(task, 'RECOVERY'), /not allowed/);
  assert.throws(() => advance({ ...task, agentId: 'missing' }, 'COMPLETE'), /active agent/);
});
