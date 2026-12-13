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
      '--rootDir',
      path.dirname(input),
      input,
    ];
    // npm supplies its CLI path when invoked through a package script.
    const npm = process.env.npm_execpath;
    execFileSync(npm ? process.execPath : 'npm', npm ? [npm, ...args] : args, {
      cwd: root,
      stdio: 'inherit',
    });
    const output = fs.readFileSync(
      path.join(directory, path.basename(input, '.ts') + '.js'),
      'utf8',
    );
    // No browser module loader or ambient CommonJS globals. Reject value imports.
    if (/\brequire\s*\(/.test(output)) throw Error('Unsupported runtime import: ' + file);
    // Content scripts may be injected again in the same realm. Preserve legacy
    // var/function bindings for the content integration; other bindings stay const.
    const reinjectable = binding === 'ToolMessaging' || file.includes('/integrations/chatgpt/');
    const declaration = reinjectable ? 'var ' : 'const ';
    return [
      declaration + binding + ' = (() => {',
      'const exports = {};',
      output,
      'return exports.' + binding + ';',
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
