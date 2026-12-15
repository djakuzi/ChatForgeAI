'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { expectedFiles, verifyCandidate } = require('../../scripts/module-candidate.cjs');
const { buildBrowserEntries } = require('../../scripts/module-bundler.cjs');
const { buildVuePage } = require('../../scripts/vue-page-bundler.cjs');

const root = path.resolve(__dirname, '../..');
const baseline = path.join(root, 'dist');
const output = path.join(root, 'artifacts/vue-orchestrator-controller-probe');
const extension = path.join(output, 'package');

async function main() {
  const baselineBytes = verifyCandidate(baseline);
  const original = new Map(
    [...expectedFiles].map((file) => [file, fs.readFileSync(path.join(baseline, file))]),
  );
  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });
  fs.cpSync(baseline, extension, { recursive: true });
  const native = buildBrowserEntries(
    { orchestrator: 'src/app/orchestrator/orchestrator.ts' },
    path.join(output, 'native-graph'),
  );
  assert.deepEqual(
    fs.readFileSync(path.join(output, 'native-graph/orchestrator.js')),
    original.get('orchestrator.js'),
  );
  process.env.NODE_ENV = 'production';
  const { build } = await import('vite');
  const { default: vue } = await import('@vitejs/plugin-vue');
  const page = await buildVuePage({
    build,
    vue,
    root,
    entry: 'prototypes/vue/orchestrator/controller-entry.ts',
    name: 'orchestrator',
  });
  const inputs = [
    ...new Set(
      page.inputs.map((file) =>
        file.startsWith('\0')
          ? file
          : path.relative(root, file).split(path.sep).join('/').split('?')[0],
      ),
    ),
  ];
  const expectedUi = [
    'OrchestratorArtifactOptions.vue',
    'OrchestratorProjectEditor.vue',
    'OrchestratorTaskDetail.vue',
    'OrchestratorTaskList.vue',
    'controller-entry.ts',
    'mount-ui.ts',
  ].map((file) => 'prototypes/vue/orchestrator/' + file);
  assert.deepEqual(
    inputs.filter((file) => file.startsWith('prototypes/')).sort(),
    expectedUi.sort(),
  );
  for (const file of inputs) {
    if (expectedUi.includes(file) || file === '\0plugin-vue:export-helper') continue;
    if (file.startsWith('src/')) {
      assert.ok(Object.hasOwn(native.inputs, file), 'Unexpected application source: ' + file);
      assert.doesNotMatch(
        file,
        /^src\/(?:app\/setup\/worker\/|core\/platform\/storage\/vault\/|core\/integrations\/chatgpt\/)/,
      );
    } else {
      assert.match(file, /^node_modules\/@vue\/(?:reactivity|runtime-core|runtime-dom|shared)\//);
    }
  }
  fs.writeFileSync(path.join(extension, 'orchestrator.js'), page.code);
  const probeBytes = verifyCandidate(extension);
  for (const [file, content] of original) {
    assert.deepEqual(fs.readFileSync(path.join(baseline, file)), content, file);
    if (file !== 'orchestrator.js')
      assert.deepEqual(fs.readFileSync(path.join(extension, file)), content, file);
  }
  assert.notDeepEqual(
    fs.readFileSync(path.join(extension, 'orchestrator.js')),
    original.get('orchestrator.js'),
  );
  const report = { baselineBytes, probeBytes, deltaBytes: probeBytes - baselineBytes };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  console.log('VUE_ORCHESTRATOR_CONTROLLER_BUILD ' + JSON.stringify(report));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
