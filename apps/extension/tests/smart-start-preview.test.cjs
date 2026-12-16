'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { DEFAULTS, validateSettings } = loadTestModule('src/app/domain/settings/settings.ts');
const { smartTaskStartPrompt } = loadTestModule('src/app/domain/automation/smart/prompts.ts');
const { smartStartPreview } = loadTestModule('src/app/shared/smart-start-preview.ts');
const { optionsSmartPreview } = loadTestModule('src/app/view/options/settings-form.ts');
const { dashboardEditorPreview } = loadTestModule(
  'src/app/view/dashboard/dashboard-editor-model.ts',
);

test('Options and Dashboard preserve identical start preview and validation precedence', () => {
  const enabled = { ...DEFAULTS, smartStartEnabled: true, smartGuidance: 'Review' };
  const disabled = { ...enabled, smartStartEnabled: false };
  const invalid = { ...disabled, automationMode: 'invalid' };
  const scenarios = [
    [enabled, smartTaskStartPrompt(enabled.smartGuidance, enabled)],
    [disabled, 'Стартовые инструкции не будут отправлены.'],
    [invalid, validateSettings(invalid)],
  ];
  for (const [settings, expected] of scenarios) {
    for (const preview of [smartStartPreview, optionsSmartPreview, dashboardEditorPreview]) {
      assert.equal(preview(settings), expected);
    }
  }
});
