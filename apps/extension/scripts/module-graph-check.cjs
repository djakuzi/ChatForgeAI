'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { bundles } = require('./bundle-sources.cjs');

const root = path.resolve(__dirname, '..');
const entries = Object.freeze({
  background: 'src/app/setup/worker/index.ts',
  content: 'src/app/setup/content/index.ts',
  popup: 'src/app/popup/popup.ts',
  options: 'src/app/options/options.ts',
  dashboard: 'src/app/dashboard/dashboard.ts',
  orchestrator: 'src/app/orchestrator/orchestrator.ts',
  privacy: 'src/app/privacy/privacy.ts',
});

function verifyModuleGraph(meta) {
  const inputs = new Set(Object.keys(meta.inputs));
  const missing = [...new Set(Object.values(bundles).flat())].filter((file) => !inputs.has(file));
  assert.deepEqual(missing, [], 'Runtime sources missing from module graph');
  for (const [file, input] of Object.entries(meta.inputs)) {
    assert.ok(file.startsWith('src/') && file.endsWith('.ts'), 'Unexpected input: ' + file);
    assert.ok(
      input.imports.every((item) => !item.external),
      'External runtime dependency: ' + file,
    );
  }
  const outputs = Object.entries(meta.outputs);
  assert.equal(outputs.length, Object.keys(entries).length, 'Unexpected output count');
  for (const [name, entry] of Object.entries(entries)) {
    const matches = outputs.filter(([file]) => path.basename(file) === name + '.js');
    assert.equal(matches.length, 1, 'Expected one output for ' + name);
    const [, output] = matches[0];
    assert.equal(output.entryPoint, entry, 'Wrong composition root for ' + name);
    assert.deepEqual(output.imports, [], 'Entry must be self-contained: ' + name);
  }
}

function buildModuleGraph(directory) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-module-meta-'));
  try {
    const metafile = path.join(temp, 'meta.json');
    // Match the existing pinned TypeScript npm-exec workflow until the bundler is locked.
    const args = [
      'exec',
      '--yes',
      '--package=esbuild@0.25.12',
      '--',
      'esbuild',
      ...Object.entries(entries).map(([name, entry]) => name + '=' + entry),
      '--bundle',
      '--platform=browser',
      '--format=iife',
      '--target=es2022',
      '--minify',
      '--define:__CHATFORGE_MODULE_BUILD__=true',
      '--log-level=warning',
      '--outdir=' + directory,
      '--metafile=' + metafile,
    ];
    const npm = process.env.npm_execpath;
    execFileSync(npm ? process.execPath : 'npm', npm ? [npm, ...args] : args, {
      cwd: root,
      stdio: 'inherit',
    });
    const meta = JSON.parse(fs.readFileSync(metafile, 'utf8'));
    verifyModuleGraph(meta);
    for (const name of Object.keys(entries)) {
      execFileSync(process.execPath, ['--check', path.join(directory, name + '.js')], {
        stdio: 'inherit',
      });
    }
    console.log(
      'MODULE_GRAPH ' +
        JSON.stringify({
          entries: Object.keys(entries).length,
          inputs: Object.keys(meta.inputs).length,
          bytes: Object.values(meta.outputs).reduce((sum, output) => sum + output.bytes, 0),
        }),
    );
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

function checkModuleGraph() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-module-graph-'));
  try {
    buildModuleGraph(directory);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

if (require.main === module) checkModuleGraph();

module.exports = { entries, verifyModuleGraph, buildModuleGraph };
