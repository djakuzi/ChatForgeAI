'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { expectedFiles, verifyCandidate } = require('../../scripts/module-candidate.cjs');
const { verifySize } = require('../../scripts/size-budget.cjs');
const { buildBrowserEntries } = require('../../scripts/module-bundler.cjs');

const root = path.resolve(__dirname, '../..');
const baseline = path.join(root, 'dist');
const output = path.join(root, 'artifacts/vue-popup-probe');
const extension = path.join(output, 'package');
const vanilla = path.join(output, 'vanilla-package');

function main() {
  const baselineBytes = verifyCandidate(baseline);
  const original = new Map(
    [...expectedFiles].map((file) => [file, fs.readFileSync(path.join(baseline, file))]),
  );
  for (const target of [extension, vanilla]) {
    fs.rmSync(target, { recursive: true, force: true });
    fs.cpSync(baseline, target, { recursive: true });
  }
  buildBrowserEntries({ popup: 'tests/browser/popup-vanilla.ts' }, vanilla);
  fs.copyFileSync(
    path.join(root, 'tests/browser/popup-vanilla.html'),
    path.join(vanilla, 'popup.html'),
  );
  const bytes = verifySize(extension, expectedFiles);
  const vanillaBytes = verifySize(vanilla, expectedFiles);
  for (const [file, content] of original) {
    assert.deepEqual(fs.readFileSync(path.join(baseline, file)), content, file);
    assert.deepEqual(fs.readFileSync(path.join(extension, file)), content, file);
    if (!['popup.js', 'popup.html'].includes(file))
      assert.deepEqual(fs.readFileSync(path.join(vanilla, file)), content, file);
  }
  assert.notDeepEqual(original.get('popup.js'), fs.readFileSync(path.join(vanilla, 'popup.js')));
  const report = {
    baselineBytes,
    probeBytes: bytes,
    vanillaBytes,
    deltaBytes: bytes - vanillaBytes,
    productionCopy: true,
  };
  fs.writeFileSync(
    path.join(output, 'controller-build.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log('VUE_POPUP_CONTROLLER_BUILD ' + JSON.stringify(report));
}

main();
