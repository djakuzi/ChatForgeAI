'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bundles, views, workerImports } = require('../scripts/bundle-sources.cjs');
const leaseRuntimeSources = require('../scripts/lease-runtime-sources.cjs');
const { moduleBindings } = require('../scripts/runtime-source.cjs');

const root = path.resolve(__dirname, '..');
function scripts(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return scripts(file);
    return entry.isFile() && file.endsWith('.js')
      ? [path.relative(root, file).split(path.sep).join('/')]
      : [];
  });
}

test('every registered runtime source belongs to a bundle without local duplicates', () => {
  const sources = new Set();
  for (const [bundle, files] of Object.entries(bundles)) {
    assert.ok(files.length, bundle);
    assert.equal(new Set(files).size, files.length, bundle);
    for (const file of files) {
      assert.ok(fs.existsSync(path.join(root, file)), file);
      sources.add(file);
    }
  }
  assert.deepEqual(
    [...sources].sort(),
    [...scripts(path.join(root, 'src')), ...Object.keys(moduleBindings)].sort(),
  );
});

test('worker retains shared scripts, bootstrap and the contiguous lease runtime', () => {
  assert.deepEqual(workerImports, [
    'settings.js',
    'session-model.js',
    'orchestrator-model.js',
    'orchestrator-store.js',
  ]);
  assert.ok(workerImports.every((file) => bundles[file]));
  const worker = bundles['background.js'];
  const start = worker.indexOf(leaseRuntimeSources[0]);
  assert.ok(start > 0);
  assert.deepEqual(worker.slice(start, start + leaseRuntimeSources.length), leaseRuntimeSources);
  assert.equal(worker[start - 1], 'src/app/setup/worker/privacy-bootstrap.ts');
  assert.equal(worker.at(-1), 'src/app/domain/sessions/runtime/manager.ts');
});

test('content and page controllers execute after their shared dependencies', () => {
  assert.equal(bundles['content.js'].at(-1), 'src/app/domain/automation/runtime/controller.ts');
  for (const view of views) {
    assert.equal(bundles[view + '.js'].at(-1), `src/app/${view}/${view}.js`);
  }
});

test('Vault implementations are bundled only in the trusted worker', () => {
  const sources = Object.keys(moduleBindings).filter((file) => file.includes('/storage/vault/'));
  assert.equal(sources.length, 3);
  for (const [bundle, files] of Object.entries(bundles)) {
    assert.deepEqual(
      files.filter((file) => sources.includes(file)),
      bundle === 'background.js' ? sources : [],
    );
  }
});

test('ChatGPT DOM implementations are bundled only in content', () => {
  const sources = Object.keys(moduleBindings).filter((file) =>
    file.includes('/integrations/chatgpt/'),
  );
  assert.equal(sources.length, 3);
  for (const [bundle, files] of Object.entries(bundles)) {
    assert.deepEqual(
      files.filter((file) => sources.includes(file)),
      bundle === 'content.js' ? sources : [],
    );
  }
});

test('content controller is a side-effect entry without a classic export', () => {
  const entry = 'src/app/domain/automation/runtime/controller.ts';
  assert.deepEqual(moduleBindings[entry], []);
  assert.equal(bundles['content.js'].at(-1), entry);
  for (const [bundle, files] of Object.entries(bundles)) {
    if (bundle !== 'content.js') assert.ok(!files.includes(entry));
  }
});

test('session manager is a worker-only side-effect entry without a classic export', () => {
  const entry = 'src/app/domain/sessions/runtime/manager.ts';
  assert.deepEqual(moduleBindings[entry], []);
  assert.equal(bundles['background.js'].at(-1), entry);
  for (const [bundle, files] of Object.entries(bundles)) {
    if (bundle !== 'background.js') assert.ok(!files.includes(entry));
  }
});

test('lease context and RPC are worker-only and share the same runtime source list', () => {
  const context = 'src/app/domain/sessions/runtime/lease-context.ts';
  const rpc = 'src/app/domain/sessions/runtime/lease-rpc.ts';
  assert.deepEqual(moduleBindings[rpc], []);
  assert.ok(leaseRuntimeSources.indexOf(context) < leaseRuntimeSources.indexOf(rpc));
  for (const [bundle, files] of Object.entries(bundles)) {
    assert.equal(files.includes(context), bundle === 'background.js');
    assert.equal(files.includes(rpc), bundle === 'background.js');
  }
});

test('Smart Journal RPC runs only in the worker after lease context and stop state', () => {
  const journal = 'src/app/domain/automation/smart/journal-rpc.ts';
  const context = 'src/app/domain/sessions/runtime/lease-context.ts';
  const stop = 'src/app/domain/privacy/runtime/stop-state.ts';
  assert.ok(leaseRuntimeSources.indexOf(context) < leaseRuntimeSources.indexOf(journal));
  assert.ok(leaseRuntimeSources.indexOf(stop) < leaseRuntimeSources.indexOf(journal));
  for (const [bundle, files] of Object.entries(bundles)) {
    assert.equal(files.includes(journal), bundle === 'background.js');
  }
});

test('privacy shutdown shares one worker-only stop barrier with lease and journal', () => {
  const stop = 'src/app/domain/privacy/runtime/stop-state.ts';
  const shutdown = 'src/app/domain/privacy/runtime/shutdown.ts';
  assert.ok(leaseRuntimeSources.indexOf(stop) < leaseRuntimeSources.indexOf(shutdown));
  assert.equal(moduleBindings[stop], 'privacyStopState');
  for (const [bundle, files] of Object.entries(bundles)) {
    assert.equal(files.includes(stop), bundle === 'background.js');
    assert.equal(files.includes(shutdown), bundle === 'background.js');
  }
});

test('privacy bootstrap is a worker-only composition entry without classic exports', () => {
  const entry = 'src/app/setup/worker/privacy-bootstrap.ts';
  assert.deepEqual(moduleBindings[entry], []);
  for (const [bundle, files] of Object.entries(bundles)) {
    assert.equal(files.includes(entry), bundle === 'background.js');
  }
});

test('orchestrator model uses the shared release model before the classic consumers', () => {
  const model = 'src/app/domain/orchestrator/model.ts';
  const release = 'src/app/domain/orchestrator/release-model.ts';
  assert.deepEqual(bundles['orchestrator-model.js'], [release, model]);
  assert.ok(moduleBindings[model].includes('orchestratorAccept'));
  for (const [bundle, files] of Object.entries(bundles)) {
    assert.equal(files.includes(model), bundle === 'orchestrator-model.js');
  }
});

test('GitHub verification consumes the shared client in the orchestrator store bundle', () => {
  const verification = 'src/app/domain/orchestrator/api/github-verification.ts';
  const client = 'src/core/integrations/github/client.ts';
  const store = bundles['orchestrator-store.js'];
  assert.ok(store.includes(client));
  assert.ok(store.indexOf(verification) > store.indexOf(client));
  assert.deepEqual(moduleBindings[verification], [
    'orchestratorVerifyBaseline',
    'orchestratorVerifyPreflight',
    'orchestratorVerifyGitHub',
  ]);
  for (const [bundle, files] of Object.entries(bundles)) {
    assert.equal(files.includes(verification), bundle === 'orchestrator-store.js');
  }
});

test('orchestrator business API precedes storage adapters and follows verification', () => {
  const business = 'src/app/domain/orchestrator/repository/business-api.ts';
  const verification = 'src/app/domain/orchestrator/api/github-verification.ts';
  const repository = 'src/app/domain/orchestrator/repository/orchestrator.ts';
  const store = bundles['orchestrator-store.js'];
  assert.ok(store.indexOf(verification) < store.indexOf(business));
  assert.ok(store.indexOf(business) < store.indexOf(repository));
  assert.deepEqual(moduleBindings[business], [
    'orchestratorTerminal',
    'orchestratorSummary',
    'orchestratorBusinessApi',
  ]);
});

test('orchestrator repository is shared through the store bundle', () => {
  const repository = 'src/app/domain/orchestrator/repository/orchestrator.ts';
  assert.deepEqual(moduleBindings[repository], [
    'openOrchestratorStore',
    'orchestratorStoreApi',
    'protectedOrchestratorStoreApi',
  ]);
  assert.equal(bundles['orchestrator-store.js'].at(-1), repository);
  assert.ok(workerImports.includes('orchestrator-store.js'));
});

test('UI infrastructure stays in the corresponding view bundles', () => {
  assert.deepEqual(bundles['theme.js'], ['src/app/theme.ts']);
  assert.equal(bundles['privacy-page.js'].at(-1), 'src/app/privacy/page-gate.ts');
  assert.ok(bundles['orchestrator.js'].includes('src/app/orchestrator/migration-runner.ts'));
  for (const [bundle, files] of Object.entries(bundles)) {
    if (bundle !== 'orchestrator.js')
      assert.ok(!files.includes('src/app/orchestrator/migration-runner.ts'));
  }
});

test('privacy page and popup view retain their separate entry boundaries', () => {
  const privacy = 'src/app/privacy/privacy.ts';
  const view = 'src/app/popup/view.ts';
  assert.deepEqual(moduleBindings[privacy], []);
  assert.equal(moduleBindings[view], 'createPopupView');
  assert.deepEqual(bundles['privacy.js'], [privacy]);
  assert.deepEqual(bundles['view.js'], [view]);
});

test('popup entry retains its side-effect boundary and shared field error helpers', () => {
  const entry = 'src/app/popup/popup.ts';
  assert.equal(bundles['popup.js'].at(-1), entry);
  assert.deepEqual(moduleBindings[entry], []);
  assert.ok(moduleBindings['src/app/theme.ts'].includes('showFieldError'));
  assert.ok(moduleBindings['src/app/theme.ts'].includes('uiFieldError'));
});

test('options retains an isolated side-effect entry', () => {
  const entry = 'src/app/options/options.ts';
  assert.deepEqual(bundles['options.js'], [entry]);
  assert.deepEqual(moduleBindings[entry], []);
});

test('dashboard retains its permission adapter and isolated entry', () => {
  const entry = 'src/app/dashboard/dashboard.ts';
  assert.deepEqual(bundles['dashboard.js'], ['src/core/platform/tool/permissions/index.ts', entry]);
  assert.deepEqual(moduleBindings[entry], []);
});

test('all runtime sources are TypeScript; orchestrator retains its side-effect entry', () => {
  const entry = 'src/app/orchestrator/orchestrator.ts';
  assert.equal(bundles['orchestrator.js'].at(-1), entry);
  assert.deepEqual(moduleBindings[entry], []);
  assert.deepEqual(scripts(path.join(root, 'src')), []);
  assert.ok(
    Object.values(bundles)
      .flat()
      .every((file) => file.endsWith('.ts')),
  );
});
