'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { readPopupEditor, popupEditorError } = loadTestModule('src/app/view/popup/editor-model.ts');
const { DEFAULTS, SMART_TASK_MARKER_FIELDS } = loadTestModule(
  'src/app/domain/settings/settings.ts',
);

function fields(overrides = {}) {
  return {
    message: 'Continue',
    stopWord: 'DONE',
    delaySeconds: 2.5,
    maxIterations: 42,
    maxRunMinutes: 5,
    clearDraftBeforeSend: true,
    contextRecoveryEnabled: true,
    contextRecoveryChecks: 3,
    ...overrides,
  };
}

test('Classic draft preserves inactive Smart settings and converts seconds', () => {
  const base = { ...DEFAULTS, automationMode: 'classic', smartGuidance: 'Preserved' };
  const draft = readPopupEditor(base, fields());
  assert.equal(draft.delay, 2500);
  assert.equal(draft.maxIterations, 42);
  assert.equal(draft.smartGuidance, 'Preserved');
  assert.equal(base.message, DEFAULTS.message);
  assert.equal(popupEditorError(draft), null);
});

test('Smart draft preserves disabled markers, templates and protection flags', () => {
  const base = { ...DEFAULTS, automationMode: 'smart' };
  const markers = Object.fromEntries(
    Object.entries(SMART_TASK_MARKER_FIELDS).map(([id, key]) => [
      id,
      { value: base[key], enabled: id !== 'TASK_COMPLETED' },
    ]),
  );
  const draft = readPopupEditor(
    base,
    fields({
      smart: {
        markers,
        prompts: { smartContinuePrompt: 'Continue carefully' },
        strategy: 'contextual',
        missing: 'pause',
        guidance: 'Fixture',
        recovery: false,
        startup: false,
        confirmationReaction: 'other_work',
        inputReaction: 'pause',
      },
    }),
  );
  assert.equal(draft.smartDisabledMarkers.join(','), 'TASK_COMPLETED');
  assert.equal(draft.smartContinuePrompt, 'Continue carefully');
  assert.equal(draft.smartMissingStatus, 'pause');
  assert.equal(draft.smartRecoveryEnabled, false);
  assert.equal(draft.smartStartEnabled, false);
  assert.equal(draft.smartConfirmationReaction, 'other_work');
  assert.equal(base.smartGuidance, DEFAULTS.smartGuidance);
});

test('invalid numeric field remains invalid instead of falling back to defaults', () => {
  const draft = readPopupEditor(
    { ...DEFAULTS, automationMode: 'classic' },
    fields({ delaySeconds: NaN }),
  );
  assert.equal(Number.isNaN(draft.delay), true);
  assert.equal(popupEditorError(draft).section, 'limits');
  assert.equal(popupEditorError(draft).selector, '#quick-delay');
});

test('domain validation maps marker and template failures to the editor section', () => {
  const base = { ...DEFAULTS, automationMode: 'smart' };
  const duplicate = popupEditorError({
    ...base,
    smartContinueMarker: base.smartCompletedMarker,
  });
  assert.equal(duplicate.section, 'markers');
  assert.match(duplicate.selector, /^#quick-marker-/);
  const template = popupEditorError({ ...base, smartContinuePrompt: '' });
  assert.equal(template.section, 'prompts');
  assert.equal(template.prompt, 'smartContinuePrompt');
});

test('both popup modes preserve the context recovery settings', () => {
  for (const automationMode of ['classic', 'smart']) {
    const draft = readPopupEditor(
      { ...DEFAULTS, automationMode },
      fields({ contextRecoveryEnabled: false, contextRecoveryChecks: 2 }),
    );
    assert.equal(draft.contextRecoveryEnabled, false);
    assert.equal(draft.contextRecoveryChecks, 2);
    assert.equal(popupEditorError(draft), null);
  }
  const invalid = readPopupEditor(DEFAULTS, fields({ contextRecoveryChecks: 0 }));
  assert.equal(popupEditorError(invalid).selector, '#quick-context-checks');
});

test('popup preserves disabled draft replacement', () => {
  const draft = readPopupEditor(DEFAULTS, fields({ clearDraftBeforeSend: false }));
  assert.equal(draft.clearDraftBeforeSend, false);
  assert.equal(popupEditorError(draft), null);
});
