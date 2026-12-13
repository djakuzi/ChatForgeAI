'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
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

// The visual harness owns a fresh temporary copy, separate from the installed extension.
function prepareModuleVisualFixture(source, target, temp) {
  assert.notEqual(path.resolve(source), path.resolve(target));
  assert.equal(path.resolve(target), path.resolve(temp, 'after'));
  assert.ok(!fs.existsSync(path.join(target, 'settings.js')), 'Expected a module package');
  buildFixtureEntries(visualEntries, target);
}

function buildFixtureEntries(selectedEntries, target) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-browser-fixture-'));
  try {
    const args = [
      'exec',
      '--yes',
      '--package=esbuild@0.25.12',
      '--',
      'esbuild',
      ...Object.entries(selectedEntries).map(([name, entry]) => name + '=' + entry),
      '--bundle',
      '--platform=browser',
      '--format=iife',
      '--target=es2022',
      '--minify',
      '--define:__CHATFORGE_MODULE_BUILD__=true',
      '--log-level=warning',
      '--outdir=' + directory,
    ];
    const npm = process.env.npm_execpath;
    execFileSync(npm ? process.execPath : 'npm', npm ? [npm, ...args] : args, {
      cwd: root,
      stdio: 'inherit',
    });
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
  contentScripts,
};
