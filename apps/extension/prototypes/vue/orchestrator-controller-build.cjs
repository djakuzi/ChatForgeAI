'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { expectedFiles, verifyCandidate } = require('../../scripts/module-candidate.cjs');
const { verifySize } = require('../../scripts/size-budget.cjs');
const { buildBrowserEntries } = require('../../scripts/module-bundler.cjs');

const root = path.resolve(__dirname, '../..');
const baseline = path.join(root, 'dist');
const output = path.join(root, 'artifacts/vue-orchestrator-controller-probe');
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
  const vanillaHtml = fs.readFileSync(path.join(root, 'tests/browser/orchestrator-vanilla.html'));
  fs.writeFileSync(path.join(vanilla, 'orchestrator.html'), vanillaHtml);
  buildBrowserEntries(
    { orchestrator: 'prototypes/vue/orchestrator/controller-vanilla-entry.ts' },
    vanilla,
  );
  const probeBytes = verifyCandidate(extension);
  const vanillaBytes = verifySize(vanilla, expectedFiles);
  for (const [file, content] of original) {
    assert.deepEqual(fs.readFileSync(path.join(baseline, file)), content, file);
    assert.deepEqual(fs.readFileSync(path.join(extension, file)), content, file);
    if (file === 'orchestrator.html')
      assert.deepEqual(fs.readFileSync(path.join(vanilla, file)), vanillaHtml, file);
    else if (file !== 'orchestrator.js')
      assert.deepEqual(fs.readFileSync(path.join(vanilla, file)), content, file);
  }
  assert.notDeepEqual(vanillaHtml, original.get('orchestrator.html'));
  assert.notDeepEqual(
    fs.readFileSync(path.join(vanilla, 'orchestrator.js')),
    original.get('orchestrator.js'),
  );
  const report = {
    baselineBytes,
    probeBytes,
    vanillaBytes,
    deltaBytes: probeBytes - vanillaBytes,
    productionCopy: true,
  };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  console.log('VUE_ORCHESTRATOR_CONTROLLER_BUILD ' + JSON.stringify(report));
}

main();
