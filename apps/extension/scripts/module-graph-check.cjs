'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { buildBrowserEntries } = require('./module-bundler.cjs');
const { buildVuePage } = require('./vue-page-bundler.cjs');

const entries = Object.freeze({
  background: 'src/entrypoints/background.ts',
  content: 'src/entrypoints/content.ts',
  popup: 'src/entrypoints/popup.ts',
  options: 'src/entrypoints/options.ts',
  dashboard: 'src/entrypoints/dashboard.ts',
  orchestrator: 'src/entrypoints/orchestrator.ts',
  privacy: 'src/entrypoints/privacy.ts',
});

const root = path.resolve(__dirname, '..');

const privacySources = Object.freeze([
  'src/app/view/privacy/ui/PrivacyPage.vue',
  'src/app/view/privacy/ui/consent-store.ts',
  'src/app/view/privacy/ui/index.ts',
]);

const optionsSources = Object.freeze([
  'src/app/view/options/ui/OptionsApp.vue',
  'src/app/view/options/ui/OptionsAppearance.vue',
  'src/app/view/options/ui/OptionsContinuation.vue',
  'src/app/view/options/ui/OptionsDiagnostics.vue',
  'src/app/view/options/ui/OptionsLimits.vue',
  'src/app/view/options/ui/OptionsMarkers.vue',
  'src/app/view/options/ui/OptionsNavigation.vue',
  'src/app/view/options/ui/OptionsNumberField.vue',
  'src/app/view/options/ui/OptionsPreview.vue',
  'src/app/view/options/ui/OptionsPrompts.vue',
  'src/app/view/options/ui/OptionsRecovery.vue',
  'src/app/view/options/ui/OptionsSmartTask.vue',
  'src/app/view/options/ui/OptionsStop.vue',
  'src/app/view/options/ui/appearance-store.ts',
  'src/app/view/options/ui/draft-store.ts',
  'src/app/view/options/ui/index.ts',
  'src/app/view/options/ui/navigation-store.ts',
]);

const optionsSharedSources = Object.freeze([
  'src/app/domain/automation/smart/prompts.ts',
  'src/app/domain/privacy/api/privacy-client.ts',
  'src/app/domain/settings/settings.ts',
  'src/app/view/options/options-controller.ts',
  'src/app/view/options/options-presenter.ts',
  'src/app/view/options/options-validation.ts',
  'src/app/view/options/settings-form.ts',
  'src/app/shared/page-gate.ts',
  'src/app/shared/theme.ts',
  'src/core/platform/tool/messaging/index.ts',
]);

const popupSources = Object.freeze([
  'src/app/view/popup/ui/PopupApp.vue',
  'src/app/view/popup/ui/PopupChecks.vue',
  'src/app/view/popup/ui/PopupEditorLimits.vue',
  'src/app/view/popup/ui/PopupEditorMain.vue',
  'src/app/view/popup/ui/PopupEditorMarkers.vue',
  'src/app/view/popup/ui/PopupEditorProfiles.vue',
  'src/app/view/popup/ui/PopupEditorPrompts.vue',
  'src/app/view/popup/ui/PopupEditorProtection.vue',
  'src/app/view/popup/ui/PopupJournal.vue',
  'src/app/view/popup/ui/PopupParameters.vue',
  'src/app/view/popup/ui/PopupStatusPanel.vue',
  'src/app/view/popup/ui/lists-store.ts',
  'src/app/view/popup/ui/mount-ui.ts',
  'src/app/view/popup/ui/parameters-store.ts',
  'src/app/view/popup/ui/status-store.ts',
]);

const popupSharedSources = Object.freeze([
  'src/app/domain/automation/smart/prompts.ts',
  'src/app/domain/chat/runtime/content-script.ts',
  'src/app/domain/privacy/api/privacy-client.ts',
  'src/app/domain/sessions/model.ts',
  'src/app/domain/settings/settings.ts',
  'src/app/view/popup/diagnostics-presenter.ts',
  'src/app/view/popup/editor-model.ts',
  'src/app/view/popup/journal-presenter.ts',
  'src/app/view/popup/parameters-presenter.ts',
  'src/app/view/popup/popup-controller.ts',
  'src/app/view/popup/popup.ts',
  'src/app/view/popup/status-presenter.ts',
  'src/app/view/popup/view.ts',
  'src/app/shared/page-gate.ts',
  'src/app/shared/theme.ts',
  'src/core/platform/tool/clipboard/index.ts',
  'src/core/platform/tool/messaging/index.ts',
  'src/core/platform/tool/scripting/index.ts',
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

const dashboardSources = Object.freeze([
  'src/app/view/dashboard/ui/DashboardCards.vue',
  'src/app/view/dashboard/ui/DashboardEditor.vue',
  'src/app/view/dashboard/ui/DashboardHistory.vue',
  'src/app/view/dashboard/ui/DashboardLog.vue',
  'src/app/view/dashboard/ui/DashboardMetrics.vue',
  'src/app/view/dashboard/ui/DashboardQueue.vue',
  'src/app/view/dashboard/ui/DashboardSummary.vue',
  'src/app/view/dashboard/ui/DashboardToolbar.vue',
  'src/app/view/dashboard/ui/card-store.ts',
  'src/app/view/dashboard/ui/mount-auxiliary.ts',
  'src/app/view/dashboard/ui/mount-cards.ts',
  'src/app/view/dashboard/ui/mount-dashboard.ts',
  'src/app/view/dashboard/ui/mount-editor.ts',
  'src/app/view/dashboard/ui/mount-history.ts',
  'src/app/view/dashboard/ui/mount-summary.ts',
]);

const dashboardSharedSources = Object.freeze([
  'src/app/view/dashboard/dashboard-controller.ts',
  'src/app/view/dashboard/dashboard-editor-controller.ts',
  'src/app/view/dashboard/dashboard-editor-model.ts',
  'src/app/view/dashboard/dashboard-presenter.ts',
  'src/app/view/dashboard/dashboard-queue-controller.ts',
  'src/app/view/dashboard/dashboard-refresh.ts',
  'src/app/view/dashboard/dashboard.ts',
  'src/app/domain/automation/smart/prompts.ts',
  'src/app/domain/privacy/api/privacy-client.ts',
  'src/app/domain/sessions/model.ts',
  'src/app/domain/settings/settings.ts',
  'src/app/shared/page-gate.ts',
  'src/app/shared/theme.ts',
  'src/core/platform/tool/messaging/index.ts',
  'src/core/platform/tool/permissions/index.ts',
]);

const orchestratorSources = Object.freeze([
  'src/app/view/orchestrator/ui/OrchestratorArtifactOptions.vue',
  'src/app/view/orchestrator/ui/OrchestratorProjectEditor.vue',
  'src/app/view/orchestrator/ui/OrchestratorTaskDetail.vue',
  'src/app/view/orchestrator/ui/OrchestratorTaskList.vue',
  'src/app/view/orchestrator/ui/mount-ui.ts',
]);

const orchestratorPageSources = Object.freeze([
  'src/app/view/orchestrator/artifact-presenter.ts',
  'src/app/view/orchestrator/migration-runner.ts',
  'src/app/view/orchestrator/orchestrator-controller.ts',
  'src/app/view/orchestrator/orchestrator-dom.ts',
  'src/app/view/orchestrator/orchestrator.ts',
  'src/app/view/orchestrator/project-editor-controller.ts',
  'src/app/view/orchestrator/project-editor-model.ts',
  'src/app/view/orchestrator/task-detail-presenter.ts',
  'src/app/view/orchestrator/task-list-presenter.ts',
  'src/app/view/orchestrator/task-view.ts',
]);

const orchestratorSharedSources = Object.freeze([
  'src/app/domain/chat/runtime/content-script.ts',
  'src/app/domain/orchestrator/api/github-verification.ts',
  'src/app/domain/orchestrator/model.ts',
  'src/app/domain/orchestrator/release-model.ts',
  'src/app/domain/orchestrator/repository/business-api.ts',
  'src/app/domain/orchestrator/repository/orchestrator.ts',
  'src/app/domain/privacy/api/privacy-client.ts',
  'src/app/shared/page-gate.ts',
  'src/app/shared/theme.ts',
  'src/core/integrations/github/client.ts',
  'src/core/integrations/github/index.ts',
  'src/core/platform/tool/clipboard/index.ts',
  'src/core/platform/tool/messaging/index.ts',
  'src/core/platform/tool/permissions/index.ts',
  'src/core/platform/tool/scripting/index.ts',
]);

function verifyOrchestratorUiInputs(inputs) {
  const sources = new Set(
    inputs.filter((file) => file.startsWith('src/')).map((file) => file.split('?')[0]),
  );
  const required = [...orchestratorSources, ...orchestratorPageSources, entries.orchestrator];
  const allowed = new Set([...required, ...orchestratorSharedSources]);
  for (const file of required)
    assert.ok(sources.has(file), 'Missing Orchestrator UI source: ' + file);
  for (const file of sources)
    assert.ok(allowed.has(file), 'Unexpected Orchestrator UI application source: ' + file);
  for (const file of inputs) {
    if (file.startsWith('src/') || file === '\0plugin-vue:export-helper') continue;
    assert.match(
      file,
      /^node_modules\/@vue\/(?:reactivity|runtime-core|runtime-dom|shared)\//,
      'Unexpected Orchestrator UI dependency: ' + file,
    );
  }
}

function runtimeSources() {
  return applicationSources();
}

function verifyPrivacyUiInputs(inputs) {
  const sources = [
    ...new Set(inputs.filter((file) => file.startsWith('src/')).map((file) => file.split('?')[0])),
  ].sort();
  assert.deepEqual(
    sources,
    [...privacySources, 'src/app/view/privacy/consent-presenter.ts', entries.privacy].sort(),
    'Unexpected Privacy UI application sources',
  );
  for (const file of privacySources)
    assert.ok(applicationSources().includes(file), 'Missing UI source: ' + file);
  for (const file of inputs) {
    if (file.startsWith('src/')) continue;
    assert.match(
      file,
      /^node_modules\/(?:@vue\/(?:reactivity|runtime-core|runtime-dom|shared)\/|pinia\/)/,
      'Unexpected Privacy UI dependency: ' + file,
    );
  }
}

function verifyOptionsUiInputs(inputs) {
  const sources = [
    ...new Set(inputs.filter((file) => file.startsWith('src/')).map((file) => file.split('?')[0])),
  ].sort();
  assert.deepEqual(
    sources,
    [...optionsSources, ...optionsSharedSources, entries.options].sort(),
    'Unexpected Options UI application sources',
  );
  for (const file of inputs) {
    if (file.startsWith('src/') || file === '\0plugin-vue:export-helper') continue;
    assert.match(
      file,
      /^node_modules\/(?:@vue\/(?:reactivity|runtime-core|runtime-dom|shared)\/|pinia\/)/,
      'Unexpected Options UI dependency: ' + file,
    );
  }
}

function verifyPopupUiInputs(inputs) {
  const sources = [
    ...new Set(inputs.filter((file) => file.startsWith('src/')).map((file) => file.split('?')[0])),
  ].sort();
  assert.deepEqual(
    sources,
    [...popupSources, ...popupSharedSources, entries.popup].sort(),
    'Unexpected Popup UI application sources',
  );
  for (const file of inputs) {
    if (file.startsWith('src/') || file === '\0plugin-vue:export-helper') continue;
    assert.match(
      file,
      /^node_modules\/(?:@vue\/(?:reactivity|runtime-core|runtime-dom|shared)\/|pinia\/)/,
      'Unexpected Popup UI dependency: ' + file,
    );
  }
}

function verifyDashboardUiInputs(inputs) {
  const sources = [
    ...new Set(inputs.filter((file) => file.startsWith('src/')).map((file) => file.split('?')[0])),
  ].sort();
  assert.deepEqual(
    sources,
    [...dashboardSources, ...dashboardSharedSources, entries.dashboard].sort(),
    'Unexpected Dashboard UI application sources',
  );
  for (const file of inputs) {
    if (file.startsWith('src/') || file === '\0plugin-vue:export-helper') continue;
    assert.match(
      file,
      /^node_modules\/(?:@vue\/(?:reactivity|runtime-core|runtime-dom|shared)\/|pinia\/)/,
      'Unexpected Dashboard UI dependency: ' + file,
    );
  }
}

const isolatedSources = Object.freeze({
  'src/app/domain/automation/runtime/controller.ts': 'content',
  'src/app/setup/worker/privacy-bootstrap.ts': 'background',
  'src/app/setup/worker/index.ts': 'background',
  'src/app/setup/content/index.ts': 'content',
  'src/app/domain/sessions/runtime/manager.ts': 'background',
  'src/app/domain/sessions/runtime/lease-context.ts': 'background',
  'src/app/domain/sessions/runtime/lease-rpc.ts': 'background',
  'src/app/domain/automation/smart/journal-rpc.ts': 'background',
  'src/app/domain/privacy/runtime/stop-state.ts': 'background',
  'src/app/domain/privacy/runtime/shutdown.ts': 'background',
  'src/app/view/popup/view.ts': 'popup',
  'src/app/view/popup/popup.ts': 'popup',
  'src/app/view/dashboard/dashboard.ts': 'dashboard',
  'src/app/view/orchestrator/orchestrator.ts': 'orchestrator',
  'src/app/view/dashboard/dashboard-controller.ts': 'dashboard',
  'src/app/view/privacy/consent-presenter.ts': 'privacy',
  ...Object.fromEntries(privacySources.map((file) => [file, 'privacy'])),
  ...Object.fromEntries(optionsSources.map((file) => [file, 'options'])),
  ...Object.fromEntries(popupSources.map((file) => [file, 'popup'])),
  ...Object.fromEntries(dashboardSources.map((file) => [file, 'dashboard'])),
  ...Object.fromEntries(orchestratorSources.map((file) => [file, 'orchestrator'])),
  'src/app/view/orchestrator/artifact-presenter.ts': 'orchestrator',
  'src/app/view/orchestrator/migration-runner.ts': 'orchestrator',
  'src/app/view/orchestrator/orchestrator-controller.ts': 'orchestrator',
  'src/app/view/orchestrator/orchestrator-dom.ts': 'orchestrator',
  'src/app/view/orchestrator/project-editor-controller.ts': 'orchestrator',
  'src/app/view/orchestrator/project-editor-model.ts': 'orchestrator',
  'src/app/view/orchestrator/task-detail-presenter.ts': 'orchestrator',
  'src/app/view/orchestrator/task-list-presenter.ts': 'orchestrator',
  'src/app/view/orchestrator/task-view.ts': 'orchestrator',
  ...Object.fromEntries(Object.entries(entries).map(([name, file]) => [file, name])),
});

// Import-only roots can have no emitted bytes after esbuild or Rollup tree shaking.
// Keep their ownership in the source graph; all executable modules still require
// the original emitted-output ownership checks.
const forwardingSources = new Set([
  entries.background,
  entries.content,
  'src/app/setup/worker/index.ts',
  'src/app/setup/content/index.ts',
]);

function reachableSources(inputs, entry) {
  const reachable = new Set();
  const pending = [entry];
  while (pending.length) {
    const file = pending.pop();
    if (reachable.has(file) || !Object.hasOwn(inputs, file)) continue;
    reachable.add(file);
    for (const dependency of inputs[file].imports) {
      if (!dependency.external) pending.push(dependency.path);
    }
  }
  return reachable;
}

// The same source can occur in several independently compiled browser contexts.
// Preserve every observed import edge rather than letting a later page erase it.
function mergeModuleInputs(target, incoming) {
  for (const [file, input] of Object.entries(incoming)) {
    const previous = target[file];
    if (!previous) {
      target[file] = input;
      continue;
    }
    const imports = new Map(
      [...previous.imports, ...input.imports].map((item) => [
        JSON.stringify([item.path, item.external === true]),
        item,
      ]),
    );
    target[file] = { ...previous, ...input, imports: [...imports.values()] };
  }
}

function viewPage(file) {
  return /^src\/app\/view\/([^/]+)\//.exec(file)?.[1];
}

function verifyModuleGraph(meta) {
  const inputs = new Set(Object.keys(meta.inputs));
  const missing = runtimeSources().filter((file) => !inputs.has(file));
  assert.deepEqual(missing, [], 'Runtime sources missing from module graph');
  for (const [file, input] of Object.entries(meta.inputs)) {
    assert.ok(file.startsWith('src/') && /\.(?:ts|vue)$/.test(file), 'Unexpected input: ' + file);
    assert.ok(
      input.imports.every((item) => !item.external),
      'External runtime dependency: ' + file,
    );
    if (file.startsWith('src/app/')) {
      assert.ok(
        input.imports.every((item) => !item.path.startsWith('src/entrypoints/')),
        'App must not depend on entrypoints: ' + file,
      );
      for (const item of input.imports) {
        const page = viewPage(item.path);
        if (page) {
          assert.equal(viewPage(file), page, 'Page dependency outside its view: ' + file);
        }
      }
    }
    if (file.startsWith('src/core/')) {
      assert.ok(
        input.imports.every((item) => !/^src\/(?:app|entrypoints)\//.test(item.path)),
        'Core must not depend on App: ' + file,
      );
      assert.ok(
        input.imports.every((item) => !/^node_modules\/(?:vue\/|@vue\/|pinia\/)/.test(item.path)),
        'Core must not depend on UI libraries: ' + file,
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
    const reachable = reachableSources(meta.inputs, entry);
    for (const [file, owner] of Object.entries(isolatedSources)) {
      if (forwardingSources.has(file)) {
        assert.equal(
          reachable.has(file),
          name === owner,
          'Unexpected source ownership: ' + file + ' in ' + name,
        );
        if (name === owner) continue;
      }
      assert.equal(
        Object.hasOwn(output.inputs, file),
        name === owner,
        'Unexpected runtime ownership: ' + file + ' in ' + name,
      );
    }
    if (name === 'privacy') verifyPrivacyUiInputs(Object.keys(output.inputs));
    for (const file of Object.keys(output.inputs)) {
      if (file.startsWith('node_modules/'))
        assert.ok(
          ['privacy', 'options', 'popup', 'dashboard', 'orchestrator'].includes(name),
          'UI dependency outside Privacy, Options, Popup, Dashboard and Orchestrator: ' + file,
        );
      if (file.startsWith('src/core/platform/storage/vault/'))
        assert.equal(name, 'background', 'Vault must remain worker-only: ' + file);
      if (file.startsWith('src/core/integrations/chatgpt/'))
        assert.equal(name, 'content', 'ChatGPT DOM must remain content-only: ' + file);
    }
    if (name === 'options') verifyOptionsUiInputs(Object.keys(output.inputs));
    if (name === 'popup') verifyPopupUiInputs(Object.keys(output.inputs));
    if (name === 'dashboard') verifyDashboardUiInputs(Object.keys(output.inputs));
    if (name === 'orchestrator') verifyOrchestratorUiInputs(Object.keys(output.inputs));
  }
}

const {
  privacy: privacyEntry,
  options: optionsEntry,
  popup: popupEntry,
  dashboard: dashboardEntry,
  orchestrator: orchestratorEntry,
  ...runtimeEntries
} = entries;

async function buildUiGraph(directory, name, entry, verifyInputs) {
  // Vue's compiler can select its development implementation at module import time.
  // Set the build environment before importing either Vite or its Vue plugin.
  process.env.NODE_ENV = 'production';
  const { build } = await import('vite');
  const { default: vue } = await import('@vitejs/plugin-vue');
  const relative = (file) =>
    file.startsWith('\0') ? file : path.relative(root, file).split(path.sep).join('/');
  const normalize = (file) => relative(file).split('?')[0];
  const inputs = {};
  const page = await buildVuePage({
    build,
    vue,
    root,
    entry,
    name,
    plugins: [
      {
        name: 'chatforge-' + name + '-graph',
        generateBundle() {
          for (const id of this.getModuleIds()) {
            const info = this.getModuleInfo(id);
            assert.ok(info && !info.isExternal, 'External UI module: ' + id);
            const file = normalize(id);
            if (!file.startsWith('src/')) continue;
            const imports = [...info.importedIds, ...info.dynamicallyImportedIds].map(
              (dependency) => ({
                path: normalize(dependency),
                external: this.getModuleInfo(dependency)?.isExternal === true,
              }),
            );
            inputs[file] ??= { imports: [] };
            inputs[file].imports.push(...imports);
          }
        },
      },
    ],
  });
  const emitted = page.inputs.map(relative);
  verifyInputs(emitted);
  const outputInputs = Object.fromEntries(page.inputs.map((file) => [normalize(file), {}]));
  for (const file of Object.keys(outputInputs)) {
    if (file.startsWith('src/')) assert.ok(inputs[file], 'Missing UI graph input: ' + file);
  }
  fs.mkdirSync(directory, { recursive: true });
  const output = path.join(directory, name + '.js');
  fs.writeFileSync(output, page.code);
  return {
    inputs,
    outputs: {
      [relative(output)]: {
        entryPoint: entry,
        imports: [],
        inputs: outputInputs,
        bytes: Buffer.byteLength(page.code),
      },
    },
  };
}

function buildPrivacyGraph(directory) {
  return buildUiGraph(directory, 'privacy', privacyEntry, verifyPrivacyUiInputs);
}

function buildOptionsGraph(directory) {
  return buildUiGraph(directory, 'options', optionsEntry, verifyOptionsUiInputs);
}

function buildPopupGraph(directory) {
  return buildUiGraph(directory, 'popup', popupEntry, verifyPopupUiInputs);
}

function buildDashboardGraph(directory) {
  return buildUiGraph(directory, 'dashboard', dashboardEntry, verifyDashboardUiInputs);
}

function buildOrchestratorGraph(directory) {
  return buildUiGraph(directory, 'orchestrator', orchestratorEntry, verifyOrchestratorUiInputs);
}

async function buildModuleGraph(directory) {
  const meta = buildBrowserEntries(runtimeEntries, directory);
  for (const build of [
    buildPrivacyGraph,
    buildOptionsGraph,
    buildPopupGraph,
    buildDashboardGraph,
    buildOrchestratorGraph,
  ]) {
    const ui = await build(directory);
    mergeModuleInputs(meta.inputs, ui.inputs);
    Object.assign(meta.outputs, ui.outputs);
  }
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
  return meta;
}

async function checkModuleGraph() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-module-graph-'));
  try {
    await buildModuleGraph(directory);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

if (require.main === module)
  checkModuleGraph().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });

module.exports = {
  entries,
  runtimeSources,
  mergeModuleInputs,
  dashboardSources,
  verifyModuleGraph,
  verifyPrivacyUiInputs,
  verifyOptionsUiInputs,
  verifyPopupUiInputs,
  verifyDashboardUiInputs,
  verifyOrchestratorUiInputs,
  runtimeEntries,
  buildPrivacyGraph,
  buildOptionsGraph,
  buildPopupGraph,
  buildDashboardGraph,
  buildOrchestratorGraph,
  buildModuleGraph,
};
