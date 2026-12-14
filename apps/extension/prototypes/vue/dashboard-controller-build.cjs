'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { expectedFiles, verifyCandidate } = require('../../scripts/module-candidate.cjs');
const { verifySize } = require('../../scripts/size-budget.cjs');
const { buildVuePage } = require('../../scripts/vue-page-bundler.cjs');
const { dashboardPreviewSources } = require('../../scripts/module-graph-check.cjs');

const root = path.resolve(__dirname, '../..');
const baseline = path.join(root, 'dist');
const output = path.join(root, 'artifacts/vue-dashboard-controller-probe');
const extension = path.join(output, 'package');

async function main() {
  process.env.NODE_ENV = 'production';
  const baselineBytes = verifyCandidate(baseline);
  const original = new Map(
    [...expectedFiles].map((file) => [file, fs.readFileSync(path.join(baseline, file))]),
  );
  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });
  fs.cpSync(baseline, extension, { recursive: true });
  const { build } = await import('vite');
  const { default: vue } = await import('@vitejs/plugin-vue');
  const page = await buildVuePage({
    build,
    vue,
    root,
    entry: 'prototypes/vue/dashboard/controller-entry.ts',
    name: 'dashboard',
  });
  const inputs = page.inputs.map(
    (file) => path.relative(root, file).split(path.sep).join('/').split('?')[0],
  );
  assert.ok(inputs.includes('src/app/dashboard/dashboard-controller.ts'));
  for (const file of dashboardPreviewSources) assert.ok(inputs.includes(file), file);
  for (const file of inputs)
    assert.doesNotMatch(
      file,
      /^src\/(?:app\/setup\/worker\/|core\/platform\/storage\/vault\/|core\/integrations\/chatgpt\/)/,
    );
  fs.writeFileSync(path.join(extension, 'dashboard.js'), page.code);
  const bytes = verifySize(extension, expectedFiles);
  for (const [file, content] of original) {
    assert.deepEqual(fs.readFileSync(path.join(baseline, file)), content, file);
    if (file !== 'dashboard.js')
      assert.deepEqual(fs.readFileSync(path.join(extension, file)), content, file);
  }
  assert.notDeepEqual(
    fs.readFileSync(path.join(extension, 'dashboard.js')),
    original.get('dashboard.js'),
  );
  const report = { baselineBytes, probeBytes: bytes, deltaBytes: bytes - baselineBytes };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('VUE_DASHBOARD_CONTROLLER_BUILD ' + JSON.stringify(report));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
