'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { DEFAULTS } = loadTestModule('src/app/domain/settings/settings.ts');
const {
  dashboardEditorDraft,
  dashboardEditorSettings,
  dashboardEditorPreview,
  dashboardProfileError,
} = loadTestModule('src/app/view/dashboard/dashboard-editor-model.ts');

test('dashboard editor round trip preserves disabled markers, prompts and units', () => {
  const original = {
    ...DEFAULTS,
    delay: 2500,
    smartDisabledMarkers: ['TASK_WAITING'],
    smartGuidance: 'Context',
    smartContinuePrompt: 'Continue',
  };
  const draft = dashboardEditorDraft(DEFAULTS, original);
  assert.equal(draft.delay, '2.5');
  assert.equal(draft.smartFields.smartContinuePrompt, 'Continue');
  // Compare data in the host realm; the module runs in an isolated VM.
  assert.deepEqual(structuredClone(dashboardEditorSettings(DEFAULTS, draft)), original);
});

test('dashboard editor keeps raw draft conversions and global theme', () => {
  const draft = dashboardEditorDraft(DEFAULTS, DEFAULTS);
  draft.delay = '2.5555';
  draft.maxIterations = '';
  draft.smartWaitChecks = 'invalid';
  const settings = dashboardEditorSettings(DEFAULTS, draft);
  assert.equal(settings.delay, 2556);
  assert.equal(settings.maxIterations, 0);
  assert.equal(Number.isNaN(settings.smartWaitChecks), true);
  assert.equal(settings.theme, DEFAULTS.theme);
  assert.ok(dashboardProfileError(settings, false, false));
  assert.equal(dashboardProfileError(settings, true, false), false);
  assert.equal(dashboardProfileError(settings, false, true), false);
});

test('dashboard editor preview validates before honoring disabled start instructions', () => {
  const settings = { ...DEFAULTS, smartStartEnabled: false };
  assert.equal(dashboardEditorPreview(settings), 'Стартовые инструкции не будут отправлены.');
  const invalid = { ...settings, automationMode: 'invalid' };
  assert.equal(dashboardEditorPreview(invalid), 'Некорректный режим автоматизации');
});
