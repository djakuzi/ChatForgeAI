const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');

test('legacy settings default to system and reject unknown themes', () => {
  const c = vm.createContext({});
  vm.runInContext(readRuntimeSource('src/app/domain/settings/settings.ts'), c);
  assert.equal(vm.runInContext('DEFAULTS.theme', c), 'system');
  assert.equal(vm.runInContext("validateSettings({message:'Дальше'})", c), null);
  for (const theme of ['light', 'dark', 'system']) {
    c.theme = theme;
    assert.equal(vm.runInContext('validateSettings({ theme })', c), null);
  }
  assert.notEqual(vm.runInContext("validateSettings({theme:'invalid'})", c), null);
});

test('theme changes only the document attribute and defaults safely', () => {
  const document = { documentElement: { dataset: {} } };
  const c = vm.createContext({ document });
  vm.runInContext(fs.readFileSync('src/app/theme.js', 'utf8'), c);
  for (const theme of ['light', 'dark', 'system', undefined, 'invalid']) {
    c.theme = theme;
    vm.runInContext('applyTheme(theme)', c);
    assert.equal(
      document.documentElement.dataset.theme,
      theme === 'light' || theme === 'dark' ? theme : 'system',
    );
  }
});
