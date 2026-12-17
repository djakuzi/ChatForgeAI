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
  prepareVisualPackage,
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

test('visual comparison builds module baseline fixtures from the baseline checkout', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'module-visual-baseline-test-'));
  try {
    const checkout = path.join(temp, 'checkout');
    const root = path.join(temp, 'checkout-alias');
    fs.mkdirSync(checkout);
    fs.symlinkSync(checkout, root, 'dir');
    const source = path.join(root, 'dist');
    const workspace = path.join(temp, 'visual');
    fs.mkdirSync(source, { recursive: true });
    fs.mkdirSync(path.join(root, 'scripts'));
    fs.writeFileSync(path.join(source, 'popup.html'), 'baseline popup');
    fs.writeFileSync(
      path.join(root, 'scripts/module-browser-fixture.cjs'),
      [
        "const assert = require('node:assert/strict');",
        "const fs = require('node:fs');",
        "const path = require('node:path');",
        'exports.prepareModuleVisualFixture = async (source, target, temp) => {',
        "  const expected = fs.realpathSync(path.join(__dirname, '../dist'));",
        '  assert.equal(fs.realpathSync(source), expected);',
        "  assert.equal(target, path.join(temp, 'after'));",
        "  fs.writeFileSync(path.join(target, 'fixture-visual-data.js'), 'baseline data');",
        '};',
      ].join('\n'),
    );
    const result = await prepareVisualPackage(source, 'before', workspace);
    assert.equal(result.moduleBuild, true);
    assert.equal(result.root, root);
    assert.equal(result.target, path.join(workspace, 'baseline', 'after'));
    assert.equal(
      fs.readFileSync(path.join(result.target, 'fixture-visual-data.js'), 'utf8'),
      'baseline data',
    );
    assert.equal(fs.readFileSync(path.join(result.target, 'popup.html'), 'utf8'), 'baseline popup');
    assert.deepEqual(fs.readdirSync(source), ['popup.html']);
    assert.ok(!fs.existsSync(path.join(workspace, 'after')));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('legacy visual baseline keeps its own classic scripts without a module builder', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-visual-baseline-test-'));
  try {
    const source = path.join(temp, 'checkout', 'dist');
    const workspace = path.join(temp, 'visual');
    fs.mkdirSync(source, { recursive: true });
    fs.writeFileSync(path.join(source, 'settings.js'), 'legacy');
    const result = await prepareVisualPackage(source, 'before', workspace);
    assert.equal(result.moduleBuild, false);
    assert.equal(result.target, path.join(workspace, 'before'));
    assert.equal(fs.readFileSync(path.join(result.target, 'settings.js'), 'utf8'), 'legacy');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
