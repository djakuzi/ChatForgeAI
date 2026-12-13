'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { minify } = require('uglify-js');
const leaseRuntimeSources = require('./lease-runtime-sources.cjs');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const chatInjectionSources = [
  'src/core/platform/tool/scripting/adapters/chrome.adapter.js',
  'src/core/platform/tool/scripting/tool.js',
  'src/core/platform/tool/scripting/index.js',
  'src/app/domain/chat/runtime/content-script.js',
];
const permissionSources = [
  'src/core/platform/tool/permissions/adapters/chrome.adapter.js',
  'src/core/platform/tool/permissions/tool.js',
  'src/core/platform/tool/permissions/index.js',
];
const clipboardSources = [
  'src/core/platform/tool/clipboard/adapters/web.adapter.js',
  'src/core/platform/tool/clipboard/tool.js',
  'src/core/platform/tool/clipboard/index.js',
];
function write(file, content) {
  const dest = path.join(out, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (file.endsWith('.js')) {
    // Classic scripts share top-level bindings; never rename or drop them.
    const result = minify(content, {
      module: false,
      toplevel: false,
      compress: { passes: 2 },
      mangle: { toplevel: false, properties: false },
      output: { comments: /^!/ },
    });
    if (result.error) throw Error(file + ': ' + result.error.message);
    content = result.code + '\n';
  }
  if (file.endsWith('.css')) {
    // Drop standalone source comments; preserve tokens, strings and declaration whitespace.
    content = content.replace(/^[ \t]*\/\*[^\r\n]*?\*\/[ \t]*$/gm, '');
  }
  fs.writeFileSync(dest, content);
}
fs.rmSync(out, { recursive: true, force: true });
write('manifest.json', read('manifest.json'));
write(
  'content.js',
  [
    'src/core/integrations/chatgpt/adapter.js',
    'src/core/integrations/chatgpt/composer.js',
    'src/core/integrations/chatgpt/observer.js',
    'src/app/domain/automation/turn.js',
    'src/app/domain/automation/policy.js',
    'src/app/domain/automation/smart/protocol.js',
    'src/app/domain/automation/smart/state-machine.js',
    'src/core/platform/tool/messaging/adapters/chrome.adapter.js',
    'src/core/platform/tool/messaging/tool.js',
    'src/core/platform/tool/messaging/index.js',
    'src/app/domain/privacy/api/privacy-client.js',
    'src/app/domain/automation/runtime/log.js',
    'src/app/domain/automation/runtime/reporter.js',
    'src/app/domain/automation/runtime/timers.js',
    'src/app/domain/automation/runtime/effect-admission.js',
    'src/app/domain/automation/runtime/smart-journal.js',
    'src/app/domain/automation/runtime/smart-attempt.js',
    'src/app/domain/automation/runtime/technical-recovery.js',
    'src/app/domain/automation/runtime/smart-continuation.js',
    'src/app/domain/automation/runtime/submission.js',
    'src/app/domain/automation/runtime/navigation.js',
    'src/app/domain/automation/runtime/manual-interaction.js',
    'src/app/domain/automation/runtime/generation-lifecycle.js',
    'src/app/domain/automation/runtime/run-lifecycle.js',
    'src/app/domain/automation/runtime/orchestrator-bridge.js',
    'src/app/domain/automation/runtime/controller-commands.js',
    'src/app/domain/automation/runtime/controller-status.js',
    'src/app/domain/automation/runtime/controller.js',
  ]
    .map(read)
    .join('\n'),
);
write(
  'background.js',
  [
    "'use strict';",
    "importScripts('settings.js', 'session-model.js', 'orchestrator-model.js', 'orchestrator-store.js');",
    read('src/app/domain/privacy/repository/privacy-consent.js'),
    read('src/app/domain/privacy/runtime/privacy-lifecycle.js'),
    read('src/app/domain/privacy/runtime/privacy-admission.js'),
    read('src/app/domain/privacy/api/privacy-bridge.js'),
    read('src/core/platform/storage/vault/vault-crypto.js'),
    read('src/core/platform/storage/vault/vault-keys.js'),
    read('src/core/platform/storage/vault/secure-storage.js'),
    read('src/app/domain/settings/repository/settings-migration.js'),
    read('src/app/domain/settings/api/settings-access.js'),
    read('src/app/domain/sessions/repository/manager-storage.js'),
    read('src/app/domain/automation/smart/repository/smart-journal-storage.js'),
    read('src/app/domain/orchestrator/repository/orchestrator-records.js'),
    read('src/app/domain/orchestrator/migration/orchestrator-legacy-source.js'),
    read('src/app/domain/orchestrator/migration/orchestrator-migration.js'),
    read('src/app/domain/orchestrator/migration/orchestrator-migration-checkpoint.js'),
    read('src/app/domain/orchestrator/migration/orchestrator-migration-coordinator.js'),
    read('src/app/domain/orchestrator/api/orchestrator-access.js'),
    read('src/app/setup/worker/privacy-bootstrap.js'),
    ...leaseRuntimeSources.map(read),
    ...chatInjectionSources.map(read),
    ...permissionSources.map(read),
    read('src/core/platform/tool/alarms/adapters/chrome.adapter.js'),
    read('src/core/platform/tool/alarms/tool.js'),
    read('src/core/platform/tool/alarms/index.js'),
    read('src/app/domain/sessions/summary.js'),
    read('src/app/domain/sessions/runtime/queue-scheduler.js'),
    read('src/app/domain/profile/service.js'),
    read('src/app/domain/sessions/repository/session-state.js'),
    read('src/app/domain/sessions/service.js'),
    read('src/app/domain/chat/runtime/service.js'),
    read('src/app/domain/sessions/runtime/queue-execution.js'),
    read('src/app/domain/sessions/api/manager-commands.js'),
    read('src/app/domain/sessions/runtime/lifecycle.js'),
    read('src/app/domain/sessions/runtime/manager.js'),
  ].join('\n'),
);
write(
  'privacy-page.js',
  [
    'src/core/platform/tool/messaging/adapters/chrome.adapter.js',
    'src/core/platform/tool/messaging/tool.js',
    'src/core/platform/tool/messaging/index.js',
    'src/app/domain/privacy/api/privacy-client.js',
    'src/app/privacy/page-gate.js',
  ]
    .map(read)
    .join('\n'),
);
for (const view of ['popup', 'options', 'dashboard', 'orchestrator', 'privacy']) {
  let html = read(`src/app/${view}/${view}.html`).replace('shared.js', 'settings.js');
  if (view !== 'privacy') {
    const script = `<script src="${view}.js"></script>`;
    if (!html.includes(script)) throw Error('Missing page entrypoint: ' + view);
    html = html.replace(script, '<script src="privacy-page.js"></script>\n    ' + script);
  }
  write(`${view}.html`, html);
  write(
    `${view}.js`,
    (['dashboard', 'orchestrator'].includes(view)
      ? permissionSources.map(read).join('\n') + '\n'
      : '') +
      (['popup', 'orchestrator'].includes(view)
        ? [...chatInjectionSources, ...clipboardSources].map(read).join('\n') + '\n'
        : '') +
      (view === 'orchestrator' ? read('src/app/orchestrator/migration-runner.js') + '\n' : '') +
      read(`src/app/${view}/${view}.js`),
  );
}
write('privacy.css', read('src/app/privacy/privacy.css'));
write('session-model.js', read('src/app/domain/sessions/model.js'));
write(
  'orchestrator-model.js',
  ['src/app/domain/orchestrator/release-model.js', 'src/app/domain/orchestrator/model.js']
    .map(read)
    .join('\n'),
);
write(
  'orchestrator-store.js',
  [
    'src/core/integrations/github/client.js',
    'src/app/domain/orchestrator/api/github-verification.js',
    'src/app/domain/orchestrator/repository/business-api.js',
    'src/app/domain/orchestrator/repository/orchestrator.js',
  ]
    .map(read)
    .join('\n'),
);
write('theme.js', read('src/app/theme.js'));
write('view.js', read('src/app/popup/view.js'));
write(
  'settings.js',
  ['src/app/domain/settings/settings.js', 'src/app/domain/automation/smart/prompts.js']
    .map(read)
    .join('\n'),
);
write(
  'ui.css',
  ['tokens', 'base', 'controls', 'popup', 'options', 'dashboard', 'orchestrator']
    .map((name) => read(`src/app/styles/${name}.css`))
    .join('\n'),
);
for (const name of fs.readdirSync(path.join(root, 'assets')))
  if (name.endsWith('.png'))
    write(`icons/${name}`, fs.readFileSync(path.join(root, 'assets', name)));
console.log('Расширение собрано: apps/extension/dist');
