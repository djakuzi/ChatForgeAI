'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

test('settings exports and policy use the real TypeScript module graph', () => {
  const { DEFAULTS, validateSettings } = loadTestModule('src/app/domain/settings/settings.ts');
  const { continuationStopReason } = loadTestModule('src/app/domain/automation/policy.ts');
  assert.ok(Object.isFrozen(DEFAULTS));
  assert.equal(validateSettings(DEFAULTS), null);
  assert.match(continuationStopReason('TASK_COMPLETED', DEFAULTS, 20), /стоп-слово/);
  const other = loadTestModule('src/app/domain/settings/settings.ts');
  assert.notEqual(other.DEFAULTS, DEFAULTS);
  assert.equal(other.validateSettings(other.DEFAULTS), null);
});
