'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { expectedFiles, verifyCandidate } = require('../../scripts/module-candidate.cjs');
const { verifySize } = require('../../scripts/size-budget.cjs');
const { buildBrowserEntries } = require('../../scripts/module-bundler.cjs');

const root = path.resolve(__dirname, '../..');
const references = {
  privacy: { directory: 'vue-probe', log: 'VUE_PROBE' },
  options: { directory: 'vue-options-probe', log: 'VUE_OPTIONS_PROBE' },
  popup: {
    directory: 'vue-popup-probe',
    log: 'VUE_POPUP_CONTROLLER_BUILD',
    preserveEvidence: true,
  },
  dashboard: {
    directory: 'vue-dashboard-controller-probe',
    entry: 'prototypes/vue/dashboard/controller-entry.ts',
    log: 'VUE_DASHBOARD_CONTROLLER_BUILD',
  },
  orchestrator: {
    directory: 'vue-orchestrator-controller-probe',
    entry: 'prototypes/vue/orchestrator/controller-vanilla-entry.ts',
    log: 'VUE_ORCHESTRATOR_CONTROLLER_BUILD',
  },
};

function buildReference(page, artifacts = path.join(root, 'artifacts')) {
  assert.ok(Object.hasOwn(references, page), 'Unknown reference page: ' + page);
  const reference = references[page];
  const baseline = path.join(root, 'dist');
  const output = path.join(artifacts, reference.directory);
  const extension = path.join(output, 'package');
  const vanilla = path.join(output, reference.preserveEvidence ? 'vanilla-package' : 'vanilla');
  const reportFile = reference.preserveEvidence ? 'controller-build.json' : 'report.json';
  const baselineBytes = verifyCandidate(baseline);
  const original = new Map(
    [...expectedFiles].map((file) => [file, fs.readFileSync(path.join(baseline, file))]),
  );
  // Popup parity runs first and shares this evidence directory.
  if (!reference.preserveEvidence) fs.rmSync(output, { recursive: true, force: true });
  for (const target of [extension, vanilla]) {
    fs.rmSync(target, { recursive: true, force: true });
    fs.cpSync(baseline, target, { recursive: true });
  }
  const htmlFile = page + '.html';
  const scriptFile = page + '.js';
  const vanillaHtml = fs.readFileSync(path.join(root, 'tests/browser', page + '-vanilla.html'));
  fs.writeFileSync(path.join(vanilla, htmlFile), vanillaHtml);
  const entry = reference.entry ?? 'tests/browser/' + page + '-vanilla.ts';
  buildBrowserEntries({ [page]: entry }, vanilla);
  const probeBytes = verifyCandidate(extension);
  const vanillaBytes = verifySize(vanilla, expectedFiles);
  for (const [file, content] of original) {
    assert.deepEqual(fs.readFileSync(path.join(baseline, file)), content, file);
    assert.deepEqual(fs.readFileSync(path.join(extension, file)), content, file);
    if (file === htmlFile)
      assert.deepEqual(fs.readFileSync(path.join(vanilla, file)), vanillaHtml, file);
    else if (file !== scriptFile)
      assert.deepEqual(fs.readFileSync(path.join(vanilla, file)), content, file);
  }
  assert.notDeepEqual(fs.readFileSync(path.join(vanilla, scriptFile)), original.get(scriptFile));
  assert.notDeepEqual(vanillaHtml, original.get(htmlFile));
  const report = {
    baselineBytes,
    probeBytes,
    vanillaBytes,
    deltaBytes: probeBytes - vanillaBytes,
    productionCopy: true,
  };
  fs.writeFileSync(path.join(output, reportFile), JSON.stringify(report, null, 2) + '\n');
  console.log(reference.log + ' ' + JSON.stringify(report));
  return report;
}

if (require.main === module) buildReference(process.argv[2]);

module.exports = { buildReference };
