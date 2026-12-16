'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');

function readConfig(name) {
  const file = path.join(root, name);
  const config = ts.readConfigFile(file, ts.sys.readFile);
  assert.equal(config.error, undefined);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  assert.deepEqual(parsed.errors, []);
  return { raw: config.config, parsed };
}

test('TypeScript contracts include every source and retain strict checking', () => {
  const { parsed } = readConfig('tsconfig.contracts.json');
  const included = new Set(parsed.fileNames);
  const sources = ts.sys.readDirectory(path.join(root, 'src'), ['.ts']);
  assert.ok(sources.length > 0);
  for (const file of sources) assert.ok(included.has(file), 'Missing typecheck source: ' + file);
  assert.equal(parsed.options.strict, true);
  assert.equal(parsed.options.noEmit, true);
  assert.notEqual(parsed.options.allowJs, true);
});

test('Vue configuration covers every view SFC and keeps strict template validation', () => {
  const { raw } = readConfig('tsconfig.vue.json');
  const sources = ts.sys.readDirectory(root, ['.vue'], raw.exclude, raw.include);
  const included = new Set(sources);
  const views = ts.sys.readDirectory(path.join(root, 'src/app/view'), ['.vue']);
  assert.ok(views.length > 0);
  for (const file of views) assert.ok(included.has(file), 'Missing Vue typecheck source: ' + file);
  assert.equal(raw.vueCompilerOptions.strictTemplates, true);
});
