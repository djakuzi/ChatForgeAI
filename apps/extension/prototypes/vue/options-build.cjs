'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { expectedFiles, verifyCandidate } = require('../../scripts/module-candidate.cjs');
const { verifySize } = require('../../scripts/size-budget.cjs');
const { buildVuePage } = require('../../scripts/vue-page-bundler.cjs');

const root = path.resolve(__dirname, '../..');
const baseline = path.join(root, 'dist');
const output = path.join(root, 'artifacts/vue-options-probe');
const extension = path.join(output, 'package');

async function main() {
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
    entry: 'prototypes/vue/options/index.ts',
    name: 'options',
  });
  const inputs = page.inputs.map((file) => path.relative(root, file).split(path.sep).join('/'));
  for (const file of [
    'prototypes/vue/options/OptionsApp.vue',
    'prototypes/vue/options/OptionsAppearance.vue',
    'prototypes/vue/options/appearance-store.ts',
    'prototypes/vue/options/OptionsNavigation.vue',
    'prototypes/vue/options/navigation-store.ts',
    'prototypes/vue/options/OptionsPreview.vue',
    'prototypes/vue/options/OptionsPrompts.vue',
    'prototypes/vue/options/draft-store.ts',
    'prototypes/vue/options/OptionsSmartTask.vue',
    'prototypes/vue/options/OptionsNumberField.vue',
    'prototypes/vue/options/OptionsRecovery.vue',
    'prototypes/vue/options/OptionsMarkers.vue',
    'prototypes/vue/options/OptionsContinuation.vue',
    'prototypes/vue/options/OptionsLimits.vue',
    'prototypes/vue/options/OptionsStop.vue',
    'prototypes/vue/options/OptionsDiagnostics.vue',
    'src/app/options/options-controller.ts',
    'src/app/options/options-presenter.ts',
    'src/app/options/settings-form.ts',
  ])
    assert.ok(
      inputs.some((input) => input.split('?')[0] === file),
      'Missing input: ' + file,
    );
  for (const input of inputs)
    assert.doesNotMatch(
      input,
      /^src\/(?:app\/setup\/(?:worker|content)\/|core\/platform\/storage\/vault\/|core\/integrations\/chatgpt\/)/,
    );

  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });
  fs.cpSync(baseline, extension, { recursive: true });
  fs.writeFileSync(path.join(extension, 'options.js'), page.code);
  const bytes = verifySize(extension, expectedFiles);
  for (const [file, content] of original) {
    assert.deepEqual(fs.readFileSync(path.join(baseline, file)), content, file);
    if (file !== 'options.js')
      assert.deepEqual(fs.readFileSync(path.join(extension, file)), content, file);
  }
  assert.notDeepEqual(
    original.get('options.js'),
    fs.readFileSync(path.join(extension, 'options.js')),
  );
  const report = { baselineBytes, probeBytes: bytes, deltaBytes: bytes - baselineBytes, inputs };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('VUE_OPTIONS_PROBE ' + JSON.stringify(report));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
