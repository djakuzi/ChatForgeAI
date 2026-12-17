'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createRequire } = require('node:module');
const { version } = require('esbuild');
const pkg = require('../package.json');
const lock = require('../package-lock.json');
const { buildBrowserEntries } = require('../scripts/module-bundler.cjs');

test('local bundler version matches the exact manifest and lockfile pin', () => {
  assert.equal(version, '0.25.12');
  assert.equal(pkg.devDependencies.esbuild, version);
  assert.equal(lock.packages[''].devDependencies.esbuild, version);
  assert.equal(lock.packages['node_modules/esbuild'].version, version);
  assert.equal(Object.hasOwn(pkg.devDependencies, 'uglify-js'), false);
  assert.equal(Object.hasOwn(lock.packages[''].devDependencies, 'uglify-js'), false);
  assert.equal(Object.hasOwn(lock.packages, 'node_modules/uglify-js'), false);
});

test('shared browser bundler emits an isolated fixture without external imports', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-bundler-test-'));
  try {
    const meta = buildBrowserEntries({ composer: 'tests/browser/composer.ts' }, directory);
    assert.deepEqual(fs.readdirSync(directory), ['composer.js']);
    const outputs = Object.values(meta.outputs);
    assert.equal(outputs.length, 1);
    assert.equal(outputs[0].entryPoint, 'tests/browser/composer.ts');
    assert.deepEqual(outputs[0].imports, []);
    assert.ok(Object.hasOwn(meta.inputs, 'src/core/integrations/chatgpt/composer.ts'));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('Vue toolchain pins preserve the independent runtime esbuild', () => {
  for (const [name, expected] of [
    ['vue', '3.5.47'],
    ['pinia', '4.0.3'],
    ['vite', '7.3.8'],
    ['@vitejs/plugin-vue', '6.0.7'],
  ]) {
    assert.equal(pkg.dependencies?.[name] ?? pkg.devDependencies[name], expected);
    assert.equal(lock.packages['node_modules/' + name].version, expected);
  }
  assert.equal(lock.packages['node_modules/vite/node_modules/esbuild'].version, '0.28.2');
  const viteRequire = createRequire(require.resolve('vite/package.json'));
  assert.equal(viteRequire('esbuild').version, '0.28.2');
  assert.equal(version, '0.25.12');
});
