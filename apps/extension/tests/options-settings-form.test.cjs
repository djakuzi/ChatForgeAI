'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { DEFAULTS, validateSettings } = loadTestModule('src/app/domain/settings/settings.ts');
const { optionsFieldValues, readOptionsSettings, optionsSmartPreview } = loadTestModule(
  'src/app/view/options/settings-form.ts',
);

const plain = (value) => JSON.parse(JSON.stringify(value));
function fields(settings = DEFAULTS) {
  return Object.fromEntries(
    optionsFieldValues(settings).map(([name, value]) => [
      name,
      { value: String(value), checked: value === true },
    ]),
  );
}

test('Options defaults round-trip through all visible fields', () => {
  const values = fields();
  assert.equal(Object.keys(values).length, Object.keys(DEFAULTS).length - 1);
  assert.deepEqual(plain(readOptionsSettings(values, [])), plain(DEFAULTS));
  assert.equal(Object.hasOwn(values, 'smartDisabledMarkers'), false);
});

test('Options preserves disabled markers, boolean flags and seconds conversion', () => {
  const settings = {
    ...DEFAULTS,
    smartDisabledMarkers: ['TASK_WAITING'],
    delay: 1250,
    uiTimeout: 45000,
    theme: 'dark',
    debug: false,
    smartRecoveryBackoff: false,
  };
  const values = fields(settings);
  assert.equal(values.delay.value, '1.25');
  assert.equal(values.uiTimeout.value, '45');
  const actual = readOptionsSettings(values, settings.smartDisabledMarkers);
  assert.deepEqual(plain(actual), settings);
  assert.equal(validateSettings(actual), null);
});

test('Options conversion preserves invalid input for existing domain validation', () => {
  const values = fields();
  values.automationMode.value = 'smart';
  values.smartWaitInitial.value = '999';
  const actual = readOptionsSettings(values, []);
  assert.equal(actual.smartWaitInitial, 999);
  assert.equal(optionsSmartPreview(actual), validateSettings(actual));
  assert.ok(validateSettings(actual));
});

test('Options preview respects start toggle, guidance and marker configuration', () => {
  assert.equal(
    optionsSmartPreview({ ...DEFAULTS, smartStartEnabled: false }),
    'Стартовые инструкции не будут отправлены.',
  );
  const settings = {
    ...DEFAULTS,
    smartGuidance: 'Проверить сборку',
    smartCompletedMarker: 'DONE',
  };
  const preview = optionsSmartPreview(settings);
  assert.match(preview, /Проверить сборку/);
  assert.match(preview, /DONE/);
  assert.equal(validateSettings(settings), null);
});

test('Options uses the default theme for an unrecognized stored theme', () => {
  const values = fields({ ...DEFAULTS, theme: 'unknown' });
  assert.equal(values.theme.value, DEFAULTS.theme);
});
