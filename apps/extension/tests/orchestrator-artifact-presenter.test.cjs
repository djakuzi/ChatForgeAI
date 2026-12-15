'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { orchestratorArtifact, orchestratorArtifactList } = loadTestModule(
  'src/app/view/orchestrator/artifact-presenter.ts',
);

const artifacts = [
  { step: 1, agentId: 'manager', status: 'COMPLETE', output: 'Plan', source: 'agent' },
  { step: 2, agentId: 'developer', status: 'RECOVERY', output: 'Recovery', source: 'operator' },
];

test('Orchestrator artifact list selects the latest only on task or step changes', () => {
  const changed = orchestratorArtifactList(artifacts, '0', true);
  assert.equal(changed.value, '1');
  assert.equal(changed.hidden, false);
  assert.deepEqual(structuredClone(changed.options), [
    { value: '0', label: '1 · manager · COMPLETE' },
    { value: '1', label: '2 · developer · RECOVERY · оператор' },
  ]);
  assert.equal(orchestratorArtifactList(artifacts, '0', false).value, '0');
  assert.equal(orchestratorArtifactList(artifacts, '9', false).value, '9');
});

test('Orchestrator artifact projection preserves output and copy state', () => {
  assert.deepEqual(structuredClone(orchestratorArtifact(artifacts, '1')), {
    output: 'Recovery',
    copyDisabled: false,
  });
  assert.deepEqual(structuredClone(orchestratorArtifact(artifacts, '')), {
    output: 'Plan',
    copyDisabled: false,
  });
  assert.deepEqual(structuredClone(orchestratorArtifact(artifacts, '9')), {
    output: '',
    copyDisabled: true,
  });
  assert.deepEqual(structuredClone(orchestratorArtifact([{ ...artifacts[0], output: '' }], '0')), {
    output: '',
    copyDisabled: false,
  });
});

test('Orchestrator empty artifacts hide the list and disable copy', () => {
  assert.deepEqual(structuredClone(orchestratorArtifactList([], '', true)), {
    hidden: true,
    value: '-1',
    options: [],
  });
  assert.deepEqual(structuredClone(orchestratorArtifact(undefined, '')), {
    output: '',
    copyDisabled: true,
  });
  assert.deepEqual(structuredClone(orchestratorArtifact([], '0')), {
    output: '',
    copyDisabled: true,
  });
});
