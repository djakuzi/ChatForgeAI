'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildBrowserEntries } = require('./module-bundler.cjs');
const { buildVuePage } = require('./vue-page-bundler.cjs');

const entries = Object.freeze({
  orchestrator: 'tests/browser/orchestrator.ts',
  'fixture-composer': 'tests/browser/composer.ts',
});

const visualEntries = Object.freeze({
  'fixture-visual-data': 'tests/browser/visual-data.ts',
  'fixture-visual-popup': 'tests/browser/visual-popup.ts',
  'fixture-visual-dashboard': 'tests/browser/visual-dashboard.ts',
});

// The caller supplies the disposable copy created by prepareDraftRegression.
// Never overwrite the candidate or production package with test-only globals.
async function prepareModuleBrowserFixture(source, target, temp) {
  assert.notEqual(path.resolve(source), path.resolve(target));
  assert.equal(path.resolve(target), path.resolve(temp, 'draft-regression-extension'));
  assert.ok(!fs.existsSync(path.join(target, 'settings.js')), 'Expected a module package');
  const { orchestrator: orchestratorEntry, ...plainEntries } = entries;
  buildFixtureEntries(plainEntries, target);
  process.env.NODE_ENV = 'production';
  const { build } = await import('vite');
  const { default: vue } = await import('@vitejs/plugin-vue');
  const page = await buildVuePage({
    build,
    vue,
    root: path.resolve(__dirname, '..'),
    entry: orchestratorEntry,
    name: 'orchestrator',
  });
  fs.writeFileSync(path.join(target, 'orchestrator.js'), page.code);
}

// The visual harness owns a fresh temporary copy, separate from the installed extension.
async function prepareModuleVisualFixture(source, target, temp) {
  assert.notEqual(path.resolve(source), path.resolve(target));
  assert.equal(path.resolve(target), path.resolve(temp, 'after'));
  assert.ok(!fs.existsSync(path.join(target, 'settings.js')), 'Expected a module package');
  const { 'fixture-visual-dashboard': dashboardEntry, ...plainVisualEntries } = visualEntries;
  buildFixtureEntries(plainVisualEntries, target);
  // Dashboard and the test notice helper must share the same Vue/controller bundle.
  process.env.NODE_ENV = 'production';
  const { build } = await import('vite');
  const { default: vue } = await import('@vitejs/plugin-vue');
  const page = await buildVuePage({
    build,
    vue,
    root: path.resolve(__dirname, '..'),
    entry: dashboardEntry,
    name: 'fixture-visual-dashboard',
  });
  fs.writeFileSync(path.join(target, 'fixture-visual-dashboard.js'), page.code);
}

// Select the package layout, not its position in a before/after comparison.
// Module baselines must use their own checked-out sources and locked toolchain.
async function prepareVisualPackage(source, name, temp) {
  assert.ok(name === 'before' || name === 'after');
  const moduleBuild = !fs.existsSync(path.join(source, 'settings.js'));
  const root = name === 'before' ? path.resolve(source, '..') : path.resolve(__dirname, '..');
  // Historical module helpers accept only a disposable "after" directory.
  // Give the baseline its own temporary namespace without modifying its code.
  const fixtureTemp = name === 'before' && moduleBuild ? path.join(temp, 'baseline') : temp;
  const target = path.join(fixtureTemp, moduleBuild ? 'after' : name);
  assert.notEqual(path.resolve(source), path.resolve(target));
  assert.ok(!fs.existsSync(target), 'Expected a fresh visual fixture directory');
  fs.mkdirSync(fixtureTemp, { recursive: true });
  fs.cpSync(source, target, { recursive: true });
  if (moduleBuild) {
    const prepare =
      name === 'before'
        ? require(path.join(root, 'scripts/module-browser-fixture.cjs')).prepareModuleVisualFixture
        : prepareModuleVisualFixture;
    await prepare(source, target, fixtureTemp);
  }
  return { target, moduleBuild, root };
}

function buildFixtureEntries(selectedEntries, target) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-browser-fixture-'));
  try {
    buildBrowserEntries(selectedEntries, directory);
    for (const name of Object.keys(selectedEntries)) {
      const file = name + '.js';
      fs.copyFileSync(path.join(directory, file), path.join(target, file));
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

function contentScripts(directory) {
  return fs.existsSync(path.join(directory, 'settings.js'))
    ? ['settings.js', 'content.js']
    : ['content.js'];
}

module.exports = {
  entries,
  visualEntries,
  prepareModuleBrowserFixture,
  prepareModuleVisualFixture,
  prepareVisualPackage,
  contentScripts,
};
