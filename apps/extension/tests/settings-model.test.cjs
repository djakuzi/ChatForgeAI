'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');

test('settings exports and policy share the same classic settings module', () => {
  const context = vm.createContext({});
  const settings = readRuntimeSource('src/app/domain/settings/settings.ts');
  const policy = readRuntimeSource('src/app/domain/automation/policy.ts');
  vm.runInContext(settings, context);
  vm.runInContext(policy, context);
  assert.ok(Object.isFrozen(context.DEFAULTS));
  assert.equal(context.validateSettings(context.DEFAULTS), null);
  const reason = context.continuationStopReason('TASK_COMPLETED', context.DEFAULTS, 20);
  assert.match(reason, /стоп-слово/);
  assert.doesNotThrow(() => vm.runInContext(settings + '\n' + policy, context));
  assert.equal(vm.runInContext('typeof require', context), 'undefined');
});
