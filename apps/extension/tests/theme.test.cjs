const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

test('legacy settings default to system and reject unknown themes', () => {
  const { DEFAULTS, validateSettings } = loadTestModule('src/app/domain/settings/settings.ts');
  assert.equal(DEFAULTS.theme, 'system');
  assert.equal(validateSettings({ message: 'Дальше' }), null);
  for (const theme of ['light', 'dark', 'system']) {
    assert.equal(validateSettings({ theme }), null);
  }
  assert.notEqual(validateSettings({ theme: 'invalid' }), null);
});

test('theme changes only the document attribute and defaults safely', () => {
  const document = { documentElement: { dataset: {} } };
  const { applyTheme } = loadTestModule('src/app/shared/theme.ts', { document });
  for (const theme of ['light', 'dark', 'system', undefined, 'invalid']) {
    applyTheme(theme);
    assert.equal(
      document.documentElement.dataset.theme,
      theme === 'light' || theme === 'dark' ? theme : 'system',
    );
  }
});
