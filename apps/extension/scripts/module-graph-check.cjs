'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { bundles } = require('./bundle-sources.cjs');
const { buildBrowserEntries } = require('./module-bundler.cjs');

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
    if (file.startsWith('src/core/')) {
      assert.ok(
        input.imports.every((item) => !item.path.startsWith('src/app/')),
        'Core must not depend on App: ' + file,
      );
    }
  }
  const outputs = Object.entries(meta.outputs);
  assert.equal(outputs.length, Object.keys(entries).length, 'Unexpected output count');
  for (const [name, entry] of Object.entries(entries)) {
    const matches = outputs.filter(([file]) => path.basename(file) === name + '.js');
    assert.equal(matches.length, 1, 'Expected one output for ' + name);
    const [, output] = matches[0];
    assert.equal(output.entryPoint, entry, 'Wrong composition root for ' + name);
    assert.deepEqual(output.imports, [], 'Entry must be self-contained: ' + name);
    for (const file of Object.keys(output.inputs)) {
      if (file.startsWith('src/core/platform/storage/vault/'))
        assert.equal(name, 'background', 'Vault must remain worker-only: ' + file);
      if (file.startsWith('src/core/integrations/chatgpt/'))
        assert.equal(name, 'content', 'ChatGPT DOM must remain content-only: ' + file);
    }
  }
}

function buildModuleGraph(directory) {
  const meta = buildBrowserEntries(entries, directory);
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
