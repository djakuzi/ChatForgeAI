'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');

// Shared by production UI builds and browser fixtures. The caller
// supplies the locked toolchain; this module does not resolve or install packages.
async function buildVuePage({ build, vue, root, entry, name, plugins = [] }) {
  const relative = (file) => path.relative(root, file).split(path.sep).join('/');
  const result = await build({
    root,
    mode: 'production',
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    plugins: [vue(), ...plugins],
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
      __VUE_OPTIONS_API__: false,
      __VUE_PROD_DEVTOOLS__: false,
      __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false,
    },
    build: {
      write: false,
      target: 'es2022',
      minify: 'esbuild',
      sourcemap: false,
      lib: {
        entry: path.resolve(root, entry),
        name: 'ChatForgePage',
        formats: ['iife'],
        fileName: () => name + '.js',
      },
      rollupOptions: {
        output: { inlineDynamicImports: true },
      },
    },
  });
  const outputs = (Array.isArray(result) ? result : [result]).flatMap((item) => item.output);
  assert.equal(outputs.length, 1, 'Expected one self-contained UI bundle');
  const [chunk] = outputs;
  assert.equal(chunk.type, 'chunk');
  assert.equal(chunk.fileName, name + '.js');
  assert.equal(relative(chunk.facadeModuleId), entry);
  assert.deepEqual(chunk.imports, []);
  assert.deepEqual(chunk.dynamicImports, []);
  assert.doesNotMatch(chunk.code, /\bprocess\.env\.NODE_ENV\b/);
  assert.doesNotMatch(chunk.code, /\beval\s*\(|\bnew\s+Function\s*\(/);
  return {
    code: chunk.code,
    inputs: Object.keys(chunk.modules).sort(),
  };
}

module.exports = { buildVuePage };
