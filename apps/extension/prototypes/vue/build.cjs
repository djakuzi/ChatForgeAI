'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { expectedFiles, verifyCandidate } = require('../../scripts/module-candidate.cjs');
const { verifySize } = require('../../scripts/size-budget.cjs');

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
  const result = await build({
    root: __dirname,
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    plugins: [vue()],
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
      __VUE_OPTIONS_API__: false,
      __VUE_PROD_DEVTOOLS__: false,
      __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false,
    },
    build: {
      write: false,
      target: 'es2022',
      minify: 'esbuild',
      sourcemap: false,
      lib: {
        entry: path.join(__dirname, 'privacy.ts'),
        name: 'ChatForgePrivacyProbe',
        formats: ['iife'],
        fileName: () => 'privacy.js',
      },
      rollupOptions: {
        output: { inlineDynamicImports: true },
      },
    },
  });
  const outputs = (Array.isArray(result) ? result : [result]).flatMap((item) => item.output);
  assert.equal(outputs.length, 1);
  const [chunk] = outputs;
  assert.equal(chunk.type, 'chunk');
  assert.equal(chunk.fileName, 'privacy.js');
  assert.deepEqual(chunk.imports, []);
  assert.deepEqual(chunk.dynamicImports, []);
  assert.doesNotMatch(chunk.code, /\bprocess\.env\.NODE_ENV\b/);
  const source = path.join(root, 'src') + path.sep;
  const presenter = path.join(source, 'app/privacy/consent-presenter.ts');
  const productionInputs = Object.keys(chunk.modules).filter((file) => file.startsWith(source));
  assert.deepEqual(productionInputs, [presenter]);
  fs.writeFileSync(path.join(extension, 'privacy.js'), chunk.code);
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
  const report = { baselineBytes, probeBytes: bytes, deltaBytes: bytes - baselineBytes };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('VUE_PROBE ' + JSON.stringify(report));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
