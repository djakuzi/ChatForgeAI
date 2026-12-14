'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { expectedFiles, verifyCandidate } = require('../../scripts/module-candidate.cjs');
const { verifySize } = require('../../scripts/size-budget.cjs');
const { buildVuePage } = require('../../scripts/vue-page-bundler.cjs');

const root = path.resolve(__dirname, '../..');
const baseline = path.join(root, 'dist');
const output = path.join(root, 'artifacts/vue-popup-probe');
const extension = path.join(output, 'package');

async function main() {
  process.env.NODE_ENV = 'production';
  const baselineBytes = verifyCandidate(baseline);
  const original = new Map(
    [...expectedFiles].map((file) => [file, fs.readFileSync(path.join(baseline, file))]),
  );
  const { build } = await import('vite');
  const { default: vue } = await import('@vitejs/plugin-vue');
  const page = await buildVuePage({
    build,
    vue,
    root,
    entry: 'prototypes/vue/popup/controller-entry.ts',
    name: 'popup',
  });
  const inputs = page.inputs.map((file) => file.split(path.sep).join('/'));
  for (const name of ['src/app/popup/popup-controller.ts', 'prototypes/vue/popup/PopupApp.vue'])
    assert.ok(
      inputs.some((file) => file.endsWith('/' + name)),
      name,
    );
  for (const file of inputs)
    assert.doesNotMatch(
      file,
      /\/src\/(?:app\/setup\/worker\/|core\/platform\/storage\/vault\/|core\/integrations\/chatgpt\/)/,
    );
  assert.ok(!inputs.some((file) => file.endsWith('/popup/fixture.ts')));
  fs.rmSync(extension, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });
  fs.cpSync(baseline, extension, { recursive: true });
  fs.writeFileSync(path.join(extension, 'popup.js'), page.code);
  const bytes = verifySize(extension, expectedFiles);
  for (const [file, content] of original) {
    assert.deepEqual(fs.readFileSync(path.join(baseline, file)), content, file);
    if (file !== 'popup.js')
      assert.deepEqual(fs.readFileSync(path.join(extension, file)), content, file);
  }
  assert.notDeepEqual(original.get('popup.js'), fs.readFileSync(path.join(extension, 'popup.js')));
  const report = { baselineBytes, probeBytes: bytes, deltaBytes: bytes - baselineBytes, inputs };
  fs.writeFileSync(
    path.join(output, 'controller-build.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log('VUE_POPUP_CONTROLLER_BUILD ' + JSON.stringify(report));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
