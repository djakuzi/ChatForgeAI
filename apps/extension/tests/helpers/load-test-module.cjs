'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const { buildSync } = require('esbuild');

const root = path.resolve(__dirname, '../..');
const compiled = new Map();

// Execute real TypeScript imports in an isolated test realm with explicit platform ports.
// The CommonJS envelope is test-only; no browser-side loader or globals are generated.
function loadTestRealm(file, globals = {}) {
  if (!compiled.has(file)) {
    const result = buildSync({
      absWorkingDir: root,
      entryPoints: [file],
      bundle: true,
      platform: 'browser',
      format: 'cjs',
      target: 'es2022',
      define: { __CHATFORGE_MODULE_BUILD__: 'true' },
      write: false,
      metafile: true,
      logLevel: 'silent',
    });
    assert.equal(result.outputFiles.length, 1);
    assert.deepEqual(Object.values(result.metafile.outputs)[0].imports, []);
    compiled.set(file, result.outputFiles[0].text);
  }
  const module = { exports: {} };
  const context = vm.createContext({ ...globals, module, exports: module.exports });
  vm.runInContext(compiled.get(file), context, { filename: file });
  return { exports: module.exports, context };
}

function loadTestModule(file, globals = {}) {
  return loadTestRealm(file, globals).exports;
}

module.exports = { loadTestModule, loadTestRealm };
