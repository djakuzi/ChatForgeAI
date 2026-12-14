'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { expectedFiles, verifyCandidate } = require('../../scripts/module-candidate.cjs');
const { verifySize } = require('../../scripts/size-budget.cjs');
const { buildVuePage } = require('../../scripts/vue-page-bundler.cjs');

const root = path.resolve(__dirname, '../..');
const baseline = path.join(root, 'dist');
const output = path.join(root, 'artifacts/vue-probe');
const extension = path.join(output, 'package');

async function main() {
  const { build } = await import('vite');
  const { default: vue } = await import('@vitejs/plugin-vue');
  const baselineBytes = verifyCandidate(baseline);
  const original = new Map(
    [...expectedFiles].map((file) => [file, fs.readFileSync(path.join(baseline, file))]),
  );
  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });
  fs.cpSync(baseline, extension, { recursive: true });
  const page = await buildVuePage({
    build,
    vue,
    root: __dirname,
    entry: 'privacy.ts',
    name: 'privacy',
  });
  const source = path.join(root, 'src') + path.sep;
  const presenter = path.join(source, 'app/privacy/consent-presenter.ts');
  const productionInputs = page.inputs.filter((file) => file.startsWith(source));
  assert.deepEqual(productionInputs, [presenter]);
  fs.writeFileSync(path.join(extension, 'privacy.js'), page.code);
  execFileSync(process.execPath, ['--check', path.join(extension, 'privacy.js')]);

  const html = original.get('privacy.html').toString('utf8');
  const main = /<main\b[\s\S]*?<\/main>/g;
  assert.equal([...html.matchAll(main)].length, 1);
  fs.writeFileSync(
    path.join(extension, 'privacy.html'),
    html.replace(main, '<div id="app"></div>'),
  );
  const bytes = verifySize(extension, expectedFiles);
  for (const [file, content] of original) {
    assert.deepEqual(fs.readFileSync(path.join(baseline, file)), content, file);
    if (!['privacy.js', 'privacy.html'].includes(file))
      assert.deepEqual(fs.readFileSync(path.join(extension, file)), content, file);
  }
  const report = {
    baselineBytes,
    probeBytes: bytes,
    deltaBytes: bytes - baselineBytes,
    uiInputs: page.inputs.map((file) => path.relative(root, file).split(path.sep).join('/')),
  };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('VUE_PROBE ' + JSON.stringify(report));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
