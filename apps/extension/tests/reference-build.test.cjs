'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { buildReference } = require('../prototypes/vue/reference-build.cjs');

test('reference builder rejects unknown pages before copying the package', () => {
  assert.throws(() => buildReference('toString'), /Unknown reference page/);
  assert.throws(() => buildReference('../dist'), /Unknown reference page/);
});

test('reference builder preserves the five package layouts and Popup parity evidence', () => {
  const artifacts = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-reference-'));
  const cases = [
    ['privacy', 'vue-probe'],
    ['options', 'vue-options-probe'],
    ['popup', 'vue-popup-probe'],
    ['dashboard', 'vue-dashboard-controller-probe'],
    ['orchestrator', 'vue-orchestrator-controller-probe'],
  ];
  try {
    for (const [page, directory] of cases) {
      const output = path.join(artifacts, directory);
      fs.mkdirSync(output, { recursive: true });
      const evidence = path.join(output, 'existing-parity.json');
      fs.writeFileSync(evidence, 'parity');
      const report = buildReference(page, artifacts);
      assert.equal(report.productionCopy, true);
      assert.equal(report.probeBytes, report.baselineBytes);
      const popup = page === 'popup';
      const vanilla = popup ? 'vanilla-package' : 'vanilla';
      const reportFile = popup ? 'controller-build.json' : 'report.json';
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(output, reportFile), 'utf8')), report);
      assert.ok(fs.existsSync(path.join(output, 'package', page + '.js')));
      assert.ok(fs.existsSync(path.join(output, vanilla, page + '.html')));
      assert.equal(fs.existsSync(evidence), popup);
    }
  } finally {
    fs.rmSync(artifacts, { recursive: true, force: true });
  }
});
