'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { expectedFiles, verifyCandidate } = require('../../scripts/module-candidate.cjs');
const { verifySize } = require('../../scripts/size-budget.cjs');
const { buildBrowserEntries } = require('../../scripts/module-bundler.cjs');

const root = path.resolve(__dirname, '../..');
const baseline = path.join(root, 'dist');
const output = path.join(root, 'artifacts/vue-dashboard-controller-probe');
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
  fs.cpSync(baseline, vanilla, { recursive: true });
  const vanillaHtml = fs.readFileSync(path.join(root, 'tests/browser/dashboard-vanilla.html'));
  fs.writeFileSync(path.join(vanilla, 'dashboard.html'), vanillaHtml);
  buildBrowserEntries({ dashboard: 'prototypes/vue/dashboard/controller-entry.ts' }, vanilla);
  const bytes = verifySize(extension, expectedFiles);
  const vanillaBytes = verifySize(vanilla, expectedFiles);
  for (const [file, content] of original) {
    assert.deepEqual(fs.readFileSync(path.join(baseline, file)), content, file);
    assert.deepEqual(fs.readFileSync(path.join(extension, file)), content, file);
    if (file === 'dashboard.html')
      assert.deepEqual(fs.readFileSync(path.join(vanilla, file)), vanillaHtml, file);
    else if (file !== 'dashboard.js')
      assert.deepEqual(fs.readFileSync(path.join(vanilla, file)), content, file);
  }
  assert.notDeepEqual(
    fs.readFileSync(path.join(vanilla, 'dashboard.js')),
    original.get('dashboard.js'),
  );
  assert.notDeepEqual(vanillaHtml, original.get('dashboard.html'));
  const report = {
    baselineBytes,
    probeBytes: bytes,
    vanillaBytes,
    deltaBytes: bytes - vanillaBytes,
    productionCopy: true,
  };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('VUE_DASHBOARD_CONTROLLER_BUILD ' + JSON.stringify(report));
}

main();
