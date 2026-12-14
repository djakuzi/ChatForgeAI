'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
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

const root = path.resolve(__dirname, '..');

// During the staged UI migration these sources are covered by the separate
// installed Vue probe. They must not be included in the old runtime graph.
const previewSources = Object.freeze([
  'src/app/privacy/ui/PrivacyPage.vue',
  'src/app/privacy/ui/consent-store.ts',
  'src/app/privacy/ui/index.ts',
]);

function applicationSources(directory = path.join(root, 'src')) {
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) return applicationSources(file);
      if (!entry.isFile()) return [];
      assert.ok(!/\.[cm]?js$/.test(entry.name), 'Unexpected JavaScript source: ' + file);
      // Type contracts are checked by tsc, not emitted into browser bundles.
      if (
        !/\.(?:ts|vue)$/.test(entry.name) ||
        /(?:^type\.ts$|\.type\.ts$|\.d\.ts$)/.test(entry.name)
      )
        return [];
      return [path.relative(root, file).split(path.sep).join('/')];
    })
    .sort();
}

function runtimeSources() {
  return applicationSources().filter((file) => !previewSources.includes(file));
}

function verifyPrivacyPreviewInputs(inputs) {
  const sources = [
    ...new Set(inputs.filter((file) => file.startsWith('src/')).map((file) => file.split('?')[0])),
  ].sort();
  assert.deepEqual(
    sources,
    [...previewSources, 'src/app/privacy/consent-presenter.ts'].sort(),
    'Unexpected Privacy preview application sources',
  );
  for (const file of previewSources)
    assert.ok(applicationSources().includes(file), 'Missing preview source: ' + file);
  for (const file of inputs) {
    if (file.startsWith('src/')) continue;
    assert.match(
      file,
      /^node_modules\/(?:@vue\/(?:reactivity|runtime-core|runtime-dom|shared)\/|pinia\/)/,
      'Unexpected Privacy preview dependency: ' + file,
    );
  }
}

const isolatedSources = Object.freeze({
  'src/app/domain/automation/runtime/controller.ts': 'content',
  'src/app/setup/worker/privacy-bootstrap.ts': 'background',
  'src/app/domain/sessions/runtime/manager.ts': 'background',
  'src/app/domain/sessions/runtime/lease-context.ts': 'background',
  'src/app/domain/sessions/runtime/lease-rpc.ts': 'background',
  'src/app/domain/automation/smart/journal-rpc.ts': 'background',
  'src/app/domain/privacy/runtime/stop-state.ts': 'background',
  'src/app/domain/privacy/runtime/shutdown.ts': 'background',
  'src/app/popup/view.ts': 'popup',
  'src/app/orchestrator/migration-runner.ts': 'orchestrator',
  ...Object.fromEntries(Object.entries(entries).map(([name, file]) => [file, name])),
});

function verifyModuleGraph(meta) {
  const inputs = new Set(Object.keys(meta.inputs));
  for (const file of previewSources)
    assert.ok(!inputs.has(file), 'Preview module in production graph: ' + file);
  const missing = runtimeSources().filter((file) => !inputs.has(file));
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
    for (const [file, owner] of Object.entries(isolatedSources)) {
      assert.equal(
        Object.hasOwn(output.inputs, file),
        name === owner,
        'Unexpected runtime ownership: ' + file + ' in ' + name,
      );
    }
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

module.exports = {
  entries,
  runtimeSources,
  verifyModuleGraph,
  verifyPrivacyPreviewInputs,
  buildModuleGraph,
};
