'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const {
  entries,
  visualEntries,
  contentScripts,
  prepareModuleBrowserFixture,
  prepareModuleVisualFixture,
} = require('../scripts/module-browser-fixture.cjs');
const { expectedFiles } = require('../scripts/module-candidate.cjs');
const { entries: productionEntries } = require('../scripts/module-graph-check.cjs');

test('test-only entrypoints remain outside the production source graph', () => {
  for (const entry of [...Object.values(entries), ...Object.values(visualEntries)]) {
    assert.ok(entry.startsWith('tests/browser/'));
    assert.ok(fs.existsSync(path.resolve(__dirname, '..', entry)));
    assert.ok(!Object.values(productionEntries).includes(entry));
  }
  assert.ok(!expectedFiles.has('fixture-composer.js'));
  for (const name of Object.keys(visualEntries)) assert.ok(!expectedFiles.has(name + '.js'));
});

test('native fixtures select the content injection layout of the installed copy', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'module-fixture-test-'));
  try {
    assert.deepEqual(contentScripts(temp), ['content.js']);
    fs.writeFileSync(path.join(temp, 'settings.js'), '');
    assert.deepEqual(contentScripts(temp), ['settings.js', 'content.js']);
    await assert.rejects(() => prepareModuleBrowserFixture(temp, temp, temp));
    await assert.rejects(() => prepareModuleBrowserFixture(temp, path.join(temp, 'dist'), temp));
    await assert.rejects(() => prepareModuleVisualFixture(temp, temp, temp));
    await assert.rejects(() => prepareModuleVisualFixture(temp, path.join(temp, 'dist'), temp));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
