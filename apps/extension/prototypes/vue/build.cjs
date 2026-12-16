'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { expectedFiles, verifyCandidate } = require('../../scripts/module-candidate.cjs');
const { verifySize } = require('../../scripts/size-budget.cjs');
const { buildBrowserEntries } = require('../../scripts/module-bundler.cjs');

const root = path.resolve(__dirname, '../..');
const baseline = path.join(root, 'dist');
const output = path.join(root, 'artifacts/vue-probe');
const extension = path.join(output, 'package');
const vanilla = path.join(output, 'vanilla');

function main() {
  const baselineBytes = verifyCandidate(baseline);
  const original = new Map(
    [...expectedFiles].map((file) => [file, fs.readFileSync(path.join(baseline, file))]),
  );
  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });
  fs.cpSync(baseline, extension, { recursive: true });
  // Compare the actual production Vue page against the frozen Vanilla fixture.
  fs.cpSync(baseline, vanilla, { recursive: true });
  buildBrowserEntries({ privacy: 'tests/browser/privacy-vanilla.ts' }, vanilla);
  fs.copyFileSync(
    path.join(root, 'tests/browser/privacy-vanilla.html'),
    path.join(vanilla, 'privacy.html'),
  );
  const bytes = verifySize(extension, expectedFiles);
  const vanillaBytes = verifySize(vanilla, expectedFiles);
  for (const [file, content] of original) {
    assert.deepEqual(fs.readFileSync(path.join(baseline, file)), content, file);
    assert.deepEqual(fs.readFileSync(path.join(extension, file)), content, file);
    if (!['privacy.js', 'privacy.html'].includes(file))
      assert.deepEqual(fs.readFileSync(path.join(vanilla, file)), content, file);
  }
  assert.notDeepEqual(
    original.get('privacy.js'),
    fs.readFileSync(path.join(vanilla, 'privacy.js')),
  );
  const report = {
    baselineBytes,
    probeBytes: bytes,
    vanillaBytes,
    deltaBytes: bytes - vanillaBytes,
    productionCopy: true,
  };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('VUE_PROBE ' + JSON.stringify(report));
}

main();
