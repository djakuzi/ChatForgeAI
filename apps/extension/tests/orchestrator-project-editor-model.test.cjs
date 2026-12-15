'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const {
  orchestratorAgentSummary,
  orchestratorDraftNodes,
  orchestratorTransitionOptions,
  orchestratorWorkflowFiles,
} = loadTestModule('src/app/view/orchestrator/project-editor-model.ts', { structuredClone });

test('Orchestrator editor clones the workflow and preserves its start role', () => {
  const workflow = orchestratorDraftNodes();
  const existing = { workflow, start: 'developer' };
  const draft = orchestratorDraftNodes(existing);
  assert.equal(draft[0].id, 'developer');
  assert.equal(workflow[0].id, 'manager');
  draft[0].name = 'Changed';
  assert.equal(workflow.find((node) => node.id === 'developer').name, 'Developer');
});

test('Orchestrator editor summaries follow role names and assigned chats', () => {
  const nodes = orchestratorDraftNodes();
  const reviewer = nodes.find((node) => node.id === 'reviewer');
  assert.equal(orchestratorAgentSummary(reviewer, nodes).assigned, false);
  assert.equal(
    orchestratorAgentSummary(reviewer, nodes).transition,
    'Далее: Release · Исправления: Developer',
  );
  nodes.find((node) => node.id === 'developer').name = 'Implementation';
  reviewer.chatUrl = 'https://chatgpt.com/c/review';
  assert.equal(orchestratorAgentSummary(reviewer, nodes).assigned, true);
  assert.match(orchestratorAgentSummary(reviewer, nodes).transition, /Implementation/);
});

test('Orchestrator editor restricts correction targets and normalizes workflow files', () => {
  const nodes = orchestratorDraftNodes();
  assert.deepEqual(structuredClone(orchestratorTransitionOptions('CHANGES_REQUIRED', nodes)), [
    { value: 'developer', label: 'Developer' },
  ]);
  assert.equal(orchestratorTransitionOptions('COMPLETE', nodes).length, nodes.length);
  assert.deepEqual(structuredClone(orchestratorWorkflowFiles(' verify.yml\r\n\n release.yml ')), [
    'verify.yml',
    'release.yml',
  ]);
});
