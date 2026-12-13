'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');

test('release model exports multiple independent classic compatibility bindings', () => {
  const context = vm.createContext({});
  const source = readRuntimeSource('src/app/domain/orchestrator/release-model.ts');
  vm.runInContext(source, context);
  assert.equal(typeof context.orchestratorGitHubRepo, 'function');
  assert.equal(typeof context.orchestratorWorkflows, 'function');
  assert.equal(typeof context.orchestratorReleaseTag, 'function');
  assert.equal(typeof context.orchestratorIsReleaseBump, 'function');
  assert.equal(
    context.orchestratorReleasePlan({ baseTag: 'v1.2.3', bump: 'minor' }).targetTag,
    'v1.3.0',
  );
  assert.throws(() => context.orchestratorWorkflows(['../verify.yml'], 'owner/repo'), /filename/);
  assert.equal(vm.runInContext('typeof exports', context), 'undefined');
});
