'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, before } = require('node:test');
const {
  entries,
  runtimeSources,
  mergeModuleInputs,
  verifyModuleGraph,
  verifyPrivacyUiInputs,
  verifyOptionsUiInputs,
  verifyPopupUiInputs,
  verifyOrchestratorUiInputs,
  buildModuleGraph,
} = require('../scripts/module-graph-check.cjs');

let graph;
before(async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-graph-test-'));
  try {
    graph = await buildModuleGraph(directory);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

function metadata() {
  return structuredClone(graph);
}

function output(meta, name) {
  return Object.entries(meta.outputs).find(([file]) => path.basename(file) === name + '.js')[1];
}

test('module graph covers runtime sources and isolated entries', () => {
  verifyModuleGraph(metadata());
  assert.deepEqual(runtimeSources(), Object.keys(graph.inputs).sort());
  for (const entry of Object.values(entries))
    assert.ok(fs.existsSync(path.resolve(__dirname, '..', entry)), entry);
});

test('module graph rejects missing modules, external imports and split runtime outputs', () => {
  const missing = metadata();
  delete missing.inputs['src/core/integrations/chatgpt/adapter.ts'];
  assert.throws(() => verifyModuleGraph(missing), /Runtime sources missing/);

  const external = metadata();
  external.inputs[entries.content].imports.push({ external: true, path: 'remote' });
  assert.throws(() => verifyModuleGraph(external), /External runtime dependency/);

  const split = metadata();
  output(split, 'content').imports.push({ path: './chunk.js' });
  assert.throws(() => verifyModuleGraph(split), /self-contained/);
});

test('module graph enforces Core direction and trusted runtime boundaries', () => {
  const valid = metadata();
  const vault = 'src/core/platform/storage/vault/vault-crypto.ts';
  const chatgpt = 'src/core/integrations/chatgpt/adapter.ts';
  output(valid, 'background').inputs[vault] = { bytesInOutput: 1 };
  output(valid, 'content').inputs[chatgpt] = { bytesInOutput: 1 };
  assert.doesNotThrow(() => verifyModuleGraph(valid));

  const reversed = metadata();
  reversed.inputs[chatgpt].imports.push({ path: entries.popup, external: false });
  assert.throws(() => verifyModuleGraph(reversed), /Core must not depend on App/);

  const exposedVault = metadata();
  output(exposedVault, 'popup').inputs[vault] = { bytesInOutput: 1 };
  assert.throws(() => verifyModuleGraph(exposedVault), /Vault must remain worker-only/);

  const exposedDom = metadata();
  output(exposedDom, 'background').inputs[chatgpt] = { bytesInOutput: 1 };
  assert.throws(() => verifyModuleGraph(exposedDom), /ChatGPT DOM must remain content-only/);
});

test('shared source graph preserves import edges across independently built contexts', () => {
  const edge = (path, external = false) => ({ path, external });
  const first = edge('src/core/a.ts');
  const second = edge('src/core/b.ts');
  const external = edge('src/core/a.ts', true);
  const target = { shared: { imports: [first] } };
  mergeModuleInputs(target, { shared: { imports: [first, second, external] } });
  assert.deepEqual(target.shared.imports, [first, second, external]);
  mergeModuleInputs(target, { shared: { imports: [second] }, other: { imports: [] } });
  assert.deepEqual(target.shared.imports, [first, second, external]);
  assert.deepEqual(target.other.imports, []);
});

test('page-local modules cannot be imported from other pages or non-view App layers', () => {
  const page = 'src/app/view/popup/view.ts';
  for (const file of [
    'src/app/domain/settings/settings.ts',
    'src/app/shared/theme.ts',
    'src/app/setup/worker/index.ts',
    'src/app/view/dashboard/dashboard-controller.ts',
  ]) {
    const exposed = metadata();
    exposed.inputs[file].imports.push({ path: page, external: false });
    assert.throws(() => verifyModuleGraph(exposed), /Page dependency outside its view/);
  }
});

test('Core cannot depend on Vue or Pinia even when the import emits no bytes', () => {
  for (const path of [
    'node_modules/@vue/shared/dist/shared.esm-bundler.js',
    'node_modules/pinia/dist/pinia.js',
  ]) {
    const exposed = metadata();
    exposed.inputs['src/core/platform/tool/locking/index.ts'].imports.push({
      path,
      external: false,
    });
    assert.throws(() => verifyModuleGraph(exposed), /Core must not depend on UI libraries/);
  }
});

test('worker entry preserves bootstrap, lease registration, shutdown and manager order', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../src/app/setup/worker/index.ts'),
    'utf8',
  );
  assert.deepEqual(
    [...source.matchAll(/^import '([^']+)';$/gm)].map((match) => match[1]),
    [
      './privacy-bootstrap',
      '../../domain/automation/smart/journal-rpc',
      '../../domain/sessions/runtime/lease-rpc',
      '../../domain/privacy/runtime/shutdown',
      '../../domain/sessions/runtime/manager',
    ],
  );
});

test('entrypoints delegate to a single application composition root', () => {
  for (const [name, entry] of Object.entries(entries)) {
    assert.equal(entry, 'src/entrypoints/' + name + '.ts');
    const imports = graph.inputs[entry].imports;
    assert.equal(imports.length, 1, entry);
    assert.ok(imports[0].path.startsWith('src/app/'), entry);
  }
  const reversed = metadata();
  reversed.inputs['src/app/shared/theme.ts'].imports.push({ path: entries.popup, external: false });
  assert.throws(() => verifyModuleGraph(reversed), /App must not depend on entrypoints/);
});

test('import-only runtime roots retain source ownership without emitted bytes', () => {
  const folded = metadata();
  const worker = 'src/app/setup/worker/index.ts';
  const content = 'src/app/setup/content/index.ts';
  delete output(folded, 'background').inputs[worker];
  delete output(folded, 'background').inputs[entries.background];
  delete output(folded, 'content').inputs[content];
  delete output(folded, 'content').inputs[entries.content];
  assert.doesNotThrow(() => verifyModuleGraph(folded));

  const missingEdge = structuredClone(folded);
  missingEdge.inputs[entries.background].imports = [];
  assert.throws(() => verifyModuleGraph(missingEdge), /Unexpected source ownership/);

  const exposed = structuredClone(folded);
  exposed.inputs[entries.popup].imports.push({ path: worker, external: false });
  assert.throws(() => verifyModuleGraph(exposed), /Unexpected source ownership/);

  const missingRuntime = structuredClone(folded);
  delete output(missingRuntime, 'background').inputs['src/app/setup/worker/privacy-bootstrap.ts'];
  assert.throws(() => verifyModuleGraph(missingRuntime), /Unexpected runtime ownership/);
});

test('module graph rejects privileged runtime code in another entry', () => {
  const exposed = metadata();
  const lease = 'src/app/domain/sessions/runtime/lease-rpc.ts';
  output(exposed, 'popup').inputs[lease] = { bytesInOutput: 1 };
  assert.throws(() => verifyModuleGraph(exposed), /Unexpected runtime ownership/);
});

test('lease, journal and shutdown import the same serialization and stop-state modules', () => {
  const lease = 'src/app/domain/sessions/runtime/lease-context.ts';
  const stop = 'src/app/domain/privacy/runtime/stop-state.ts';
  for (const file of [
    'src/app/domain/sessions/runtime/lease-rpc.ts',
    'src/app/domain/automation/smart/journal-rpc.ts',
    'src/app/domain/privacy/runtime/shutdown.ts',
  ]) {
    const imports = graph.inputs[file].imports.map((item) => item.path);
    assert.ok(imports.includes(lease), file);
    assert.ok(imports.includes(stop), file);
  }
});

test('orchestrator business and repository boundaries use explicit dependency edges', () => {
  const domain = 'src/app/domain/orchestrator/';
  const edges = [
    [domain + 'model.ts', domain + 'release-model.ts'],
    [domain + 'api/github-verification.ts', 'src/core/integrations/github/index.ts'],
    [domain + 'repository/business-api.ts', domain + 'api/github-verification.ts'],
    [domain + 'repository/orchestrator.ts', domain + 'repository/business-api.ts'],
  ];
  for (const [from, to] of edges) {
    assert.ok(
      graph.inputs[from].imports.some((item) => item.path === to),
      from + ' -> ' + to,
    );
  }
});

test('Privacy UI covers its SFC, store and entry without privileged modules', () => {
  const inputs = [
    'src/app/view/privacy/ui/PrivacyPage.vue',
    'src/app/view/privacy/ui/PrivacyPage.vue?vue&type=script&setup=true&lang.ts',
    'src/app/view/privacy/ui/consent-store.ts',
    'src/app/view/privacy/ui/index.ts',
    entries.privacy,
    'src/app/view/privacy/consent-presenter.ts',
    'node_modules/@vue/runtime-core/dist/runtime-core.esm-bundler.js',
    'node_modules/pinia/dist/pinia.js',
  ];
  assert.doesNotThrow(() => verifyPrivacyUiInputs(inputs));
  assert.throws(() => verifyPrivacyUiInputs(inputs.slice(2)), /Unexpected Privacy UI/);
  assert.throws(
    () => verifyPrivacyUiInputs([...inputs, 'src/core/platform/storage/vault/index.ts']),
    /Unexpected Privacy UI/,
  );
  assert.throws(
    () => verifyPrivacyUiInputs([...inputs, 'node_modules/other/index.js']),
    /Unexpected Privacy UI dependency/,
  );
});

test('Vue UI and its vendor dependencies cannot enter privileged entries', () => {
  const exposed = metadata();
  output(exposed, 'background').inputs['src/app/view/privacy/ui/index.ts'] = {};
  assert.throws(() => verifyModuleGraph(exposed), /Unexpected runtime ownership/);

  const vendor = metadata();
  output(vendor, 'content').inputs['node_modules/pinia/dist/pinia.js'] = {};
  assert.throws(() => verifyModuleGraph(vendor), /UI dependency outside Privacy/);
});

test('Options UI has its own allowlist and cannot import privileged sources', () => {
  const inputs = Object.keys(output(graph, 'options').inputs);
  assert.doesNotThrow(() => verifyOptionsUiInputs(inputs));
  assert.throws(
    () => verifyOptionsUiInputs([...inputs, 'src/core/platform/storage/vault/index.ts']),
    /Unexpected Options UI/,
  );
  assert.throws(
    () => verifyOptionsUiInputs([...inputs, 'node_modules/other/index.js']),
    /Unexpected Options UI dependency/,
  );
  const exposed = metadata();
  output(exposed, 'content').inputs['src/app/view/options/ui/index.ts'] = {};
  assert.throws(() => verifyModuleGraph(exposed), /Unexpected runtime ownership/);
});

test('Popup UI has its own allowlist and cannot import privileged sources', () => {
  const inputs = Object.keys(output(graph, 'popup').inputs);
  assert.doesNotThrow(() => verifyPopupUiInputs(inputs));
  assert.throws(
    () => verifyPopupUiInputs([...inputs, 'src/core/platform/storage/vault/index.ts']),
    /Unexpected Popup UI/,
  );
  assert.throws(
    () => verifyPopupUiInputs([...inputs, 'node_modules/other/index.js']),
    /Unexpected Popup UI dependency/,
  );
  const exposed = metadata();
  output(exposed, 'content').inputs['src/app/view/popup/ui/PopupApp.vue'] = {};
  assert.throws(() => verifyModuleGraph(exposed), /Unexpected runtime ownership/);
});

test('Orchestrator UI has a page-specific allowlist and rejects privileged sources', () => {
  const inputs = Object.keys(output(graph, 'orchestrator').inputs);
  assert.doesNotThrow(() => verifyOrchestratorUiInputs(inputs));
  assert.throws(
    () => verifyOrchestratorUiInputs([...inputs, 'src/core/platform/storage/vault/index.ts']),
    /Unexpected Orchestrator UI/,
  );
  assert.throws(
    () => verifyOrchestratorUiInputs([...inputs, 'node_modules/other/index.js']),
    /Unexpected Orchestrator UI dependency/,
  );
  const exposed = metadata();
  output(exposed, 'content').inputs['src/app/view/orchestrator/ui/OrchestratorTaskList.vue'] = {};
  assert.throws(() => verifyModuleGraph(exposed), /Unexpected runtime ownership/);
});
