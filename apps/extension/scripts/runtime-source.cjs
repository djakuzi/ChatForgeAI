'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
// Transitional explicit bindings. Only self-contained TS modules with type-only imports
// can use this adapter. Full module graphs will use a dedicated bundling stage.
const moduleBindings = Object.freeze({
  'src/core/platform/tool/locking/index.ts': 'ToolLocking',
  'src/core/platform/tool/storage/index.ts': 'ToolStorage',
  'src/core/platform/tool/messaging/index.ts': 'ToolMessaging',
  'src/core/platform/tool/tabs/index.ts': 'ToolTabs',
  'src/core/platform/tool/scripting/index.ts': 'ToolScripting',
  'src/core/platform/tool/permissions/index.ts': 'ToolPermissions',
  'src/core/platform/tool/alarms/index.ts': 'ToolAlarms',
  'src/core/platform/tool/clipboard/index.ts': 'ToolClipboard',
  'src/core/platform/storage/vault/vault-crypto.ts': 'createVaultCrypto',
  'src/core/platform/storage/vault/vault-keys.ts': 'createVaultKeyRepository',
  'src/core/platform/storage/vault/secure-storage.ts': 'createSecureStorage',
  'src/core/integrations/github/client.ts': 'createGitHubRepositoryClient',
  'src/core/integrations/chatgpt/adapter.ts': 'createChatGptAdapter',
  'src/core/integrations/chatgpt/composer.ts': 'createChatGptComposer',
  'src/core/integrations/chatgpt/observer.ts': 'observeChatGptPage',
  'src/app/domain/automation/turn.ts': 'sameTurn',
  'src/app/domain/orchestrator/release-model.ts': Object.freeze([
    'orchestratorGitHubRepo',
    'orchestratorWorkflows',
    'orchestratorReleaseTag',
    'orchestratorIsReleaseBump',
    'orchestratorReleasePlan',
  ]),
});
const compiled = new Map();

function compileModule(file, binding) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-ts-'));
  try {
    const input = path.join(root, file);
    const args = [
      'exec',
      '--yes',
      '--package=typescript@5.8.3',
      '--',
      'tsc',
      '--target',
      'ES2022',
      '--module',
      'commonjs',
      '--strict',
      '--noEmitOnError',
      '--outDir',
      directory,
      '--lib',
      'ES2022,ES2023.Array,DOM,DOM.Iterable',
      '--rootDir',
      root,
      input,
    ];
    // npm supplies its CLI path when invoked through a package script.
    const npm = process.env.npm_execpath;
    execFileSync(npm ? process.execPath : 'npm', npm ? [npm, ...args] : args, {
      cwd: root,
      stdio: 'inherit',
    });
    const output = fs.readFileSync(path.join(directory, file.replace(/\.ts$/, '.js')), 'utf8');
    // No browser module loader or ambient CommonJS globals. Reject value imports.
    if (/\brequire\s*\(/.test(output)) throw Error('Unsupported runtime import: ' + file);
    // Preserve classic function globals (including globalThis access and reinjection).
    // Only the original lexical Tool constants stay const.
    const names = Array.isArray(binding) ? binding : [binding];
    const declaration =
      names.length === 1 && names[0].startsWith('Tool') && names[0] !== 'ToolMessaging'
        ? 'const '
        : 'var ';
    const target = names.length === 1 ? names[0] : '{ ' + names.join(', ') + ' }';
    const result = names.length === 1 ? 'exports.' + names[0] : 'exports';
    return [
      declaration + target + ' = (() => {',
      'const exports = {};',
      output,
      'return ' + result + ';',
      '})();',
    ].join('\n');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

function readRuntimeSource(file) {
  if (Object.hasOwn(moduleBindings, file)) {
    if (!compiled.has(file)) compiled.set(file, compileModule(file, moduleBindings[file]));
    return compiled.get(file);
  }
  if (!file.endsWith('.js')) throw Error('Unregistered runtime source: ' + file);
  return fs.readFileSync(path.join(root, file), 'utf8');
}

module.exports = { readRuntimeSource, moduleBindings };
