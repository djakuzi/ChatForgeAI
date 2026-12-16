'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

test('release model exposes independent public module functions', () => {
  const context = loadTestModule('src/app/domain/orchestrator/release-model.ts');
  assert.equal(typeof context.orchestratorGitHubRepo, 'function');
  assert.equal(typeof context.orchestratorWorkflows, 'function');
  assert.equal(typeof context.orchestratorReleaseTag, 'function');
  assert.equal(typeof context.orchestratorIsReleaseBump, 'function');
  assert.equal(
    context.orchestratorReleasePlan({ baseTag: 'v1.2.3', bump: 'minor' }).targetTag,
    'v1.3.0',
  );
  assert.throws(() => context.orchestratorWorkflows(['../verify.yml'], 'owner/repo'), /filename/);
  assert.equal(Object.hasOwn(context, 'require'), false);
});
