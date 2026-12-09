'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
function write(file, content) {
  const dest = path.join(out, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, content);
}
fs.rmSync(out, { recursive: true, force: true });
write('manifest.json', read('manifest.json'));
write(
  'content.js',
  [
    'src/core/settings/settings.js',
    'src/integrations/chatgpt/adapter.js',
    'src/integrations/chatgpt/composer.js',
    'src/integrations/chatgpt/observer.js',
    'src/core/automation/turn.js',
    'src/core/automation/policy.js',
    'src/core/automation/smart/prompts.js',
    'src/core/automation/smart/protocol.js',
    'src/core/automation/smart/state-machine.js',
    'src/core/automation/controller.js',
  ]
    .map(read)
    .join('\n'),
);
write(
  'background.js',
  [
    "'use strict';",
    "importScripts('settings.js', 'session-model.js');",
    read('src/platform/chrome/background.js'),
    read('src/platform/chrome/sessions.js'),
  ].join('\n'),
);
for (const view of ['popup', 'options', 'dashboard', 'orchestrator']) {
  write(`${view}.html`, read(`src/app/${view}/${view}.html`).replace('shared.js', 'settings.js'));
  write(`${view}.js`, read(`src/app/${view}/${view}.js`));
}
write('session-model.js', read('src/core/sessions/model.js'));
write('orchestrator-model.js', read('src/core/orchestrator/model.js'));
write(
  'orchestrator-store.js',
  ['src/integrations/github/release.js', 'src/platform/chrome/orchestrator.js']
    .map(read)
    .join('\n'),
);
write('theme.js', read('src/app/theme.js'));
write('view.js', read('src/app/popup/view.js'));
write(
  'settings.js',
  ['src/core/settings/settings.js', 'src/core/automation/smart/prompts.js'].map(read).join('\n'),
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
