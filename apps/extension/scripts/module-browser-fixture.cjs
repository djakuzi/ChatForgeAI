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
function prepareModuleBrowserFixture(source, target, temp) {
  assert.notEqual(path.resolve(source), path.resolve(target));
  assert.equal(path.resolve(target), path.resolve(temp, 'draft-regression-extension'));
  assert.ok(!fs.existsSync(path.join(target, 'settings.js')), 'Expected a module package');
  buildFixtureEntries(entries, target);
}

// The installed Vue probe uses its own test-only composition root and diagnostics.
async function prepareVueOrchestratorFixture(source, target, temp) {
  prepareModuleBrowserFixture(source, target, temp);
  process.env.NODE_ENV = 'production';
  const { build } = await import('vite');
  const { default: vue } = await import('@vitejs/plugin-vue');
  const page = await buildVuePage({
    build,
    vue,
    root: path.resolve(__dirname, '..'),
    entry: 'prototypes/vue/orchestrator/controller-fixture.ts',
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
  prepareVueOrchestratorFixture,
  contentScripts,
};
