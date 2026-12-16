'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const {
  entries,
  runtimeEntries,
  buildPrivacyGraph,
  buildOptionsGraph,
  buildPopupGraph,
  buildDashboardGraph,
  buildOrchestratorGraph,
  verifyModuleGraph,
} = require('../../scripts/module-graph-check.cjs');
const { expectedFiles, verifyCandidate } = require('../../scripts/module-candidate.cjs');

const root = path.resolve(__dirname, '../..');
const baseline = path.join(root, 'dist');
const output = path.join(root, 'artifacts/vite-probe');
const extension = path.join(output, 'package');

async function main() {
  process.env.NODE_ENV = 'production';
  const { build, version } = await import('vite');
  const baselineBytes = verifyCandidate(baseline);
  const original = new Map(
    [...expectedFiles].map((file) => [file, fs.readFileSync(path.join(baseline, file))]),
  );
  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });
  fs.cpSync(baseline, extension, { recursive: true });
  const relative = (file) => path.relative(root, file).split(path.sep).join('/');
  const graph = { inputs: {}, outputs: {} };

  for (const [name, entry] of Object.entries(runtimeEntries)) {
    const result = await build({
      root,
      configFile: false,
      publicDir: false,
      logLevel: 'warn',
      plugins: [
        {
          name: 'chatforge-probe-graph',
          generateBundle() {
            for (const id of this.getModuleIds()) {
              const info = this.getModuleInfo(id);
              assert.ok(info && !info.isExternal, 'External module: ' + id);
              const imports = [...info.importedIds, ...info.dynamicallyImportedIds].map(
                (dependency) => ({
                  path: relative(dependency),
                  external: this.getModuleInfo(dependency)?.isExternal === true,
                }),
              );
              graph.inputs[relative(id)] = { imports };
            }
          },
        },
      ],
      build: {
        write: false,
        target: 'es2022',
        minify: 'esbuild',
        sourcemap: false,
        lib: {
          entry: path.join(root, entry),
          name: 'ChatForgeProbe',
          formats: ['iife'],
          fileName: () => name + '.js',
        },
        rollupOptions: {
          output: { inlineDynamicImports: true },
        },
      },
    });
    const outputs = (Array.isArray(result) ? result : [result]).flatMap((item) => item.output);
    assert.equal(outputs.length, 1, 'Expected one output: ' + name);
    const [chunk] = outputs;
    assert.equal(chunk.type, 'chunk');
    assert.equal(chunk.fileName, name + '.js');
    assert.equal(relative(chunk.facadeModuleId), entry);
    assert.deepEqual(chunk.imports, []);
    assert.deepEqual(chunk.dynamicImports, []);
    graph.outputs[chunk.fileName] = {
      entryPoint: entry,
      imports: [],
      inputs: Object.fromEntries(
        Object.entries(chunk.modules).map(([id, module]) => [
          relative(id),
          { bytesInOutput: module.renderedLength },
        ]),
      ),
    };
    fs.writeFileSync(path.join(extension, chunk.fileName), chunk.code);
    execFileSync(process.execPath, ['--check', path.join(extension, chunk.fileName)]);
  }

  for (const [name, buildUi] of [
    ['privacy', buildPrivacyGraph],
    ['options', buildOptionsGraph],
    ['popup', buildPopupGraph],
    ['dashboard', buildDashboardGraph],
    ['orchestrator', buildOrchestratorGraph],
  ]) {
    const ui = await buildUi(extension);
    Object.assign(graph.inputs, ui.inputs);
    Object.assign(graph.outputs, ui.outputs);
    assert.deepEqual(
      fs.readFileSync(path.join(extension, name + '.js')),
      original.get(name + '.js'),
    );
  }
  assert.equal(Object.keys(graph.outputs).length, Object.keys(entries).length);
  verifyModuleGraph(graph);
  const bytes = verifyCandidate(extension);
  for (const [file, content] of original) {
    assert.deepEqual(fs.readFileSync(path.join(baseline, file)), content, file);
    if (!file.endsWith('.js'))
      assert.deepEqual(fs.readFileSync(path.join(extension, file)), content, file);
  }
  const report = {
    vite: version,
    baselineBytes,
    probeBytes: bytes,
    deltaBytes: bytes - baselineBytes,
    entries: Object.keys(graph.outputs).length,
    runtimeInputs: Object.keys(graph.inputs).length,
    productionUnchanged: true,
  };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('VITE_PROBE ' + JSON.stringify(report));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
