'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { buildVuePage } = require('../scripts/vue-page-bundler.cjs');

const root = path.resolve(__dirname, '..');

function fixture(overrides = {}) {
  const entry = 'src/app/view/privacy/ui/index.ts';
  const moduleId = path.join(root, entry);
  const chunk = {
    type: 'chunk',
    fileName: 'privacy.js',
    facadeModuleId: moduleId,
    imports: [],
    dynamicImports: [],
    modules: { [moduleId]: { renderedLength: 10 } },
    code: '(() => {})();',
    ...overrides,
  };
  return {
    root,
    entry,
    name: 'privacy',
    vue: () => ({ name: 'fixture' }),
    build: async (config) => {
      assert.equal(config.mode, 'production');
      assert.equal(config.configFile, false);
      assert.equal(config.publicDir, false);
      assert.equal(config.define['process.env.NODE_ENV'], '"production"');
      assert.equal(config.build.write, false);
      assert.equal(config.build.sourcemap, false);
      assert.deepEqual(config.build.lib.formats, ['iife']);
      assert.equal(config.build.lib.entry, moduleId);
      assert.equal(config.build.rollupOptions.output.inlineDynamicImports, true);
      return { output: [chunk] };
    },
  };
}

test('Vue page bundler returns one IIFE and real module IDs', async () => {
  const options = fixture();
  const result = await buildVuePage(options);
  assert.deepEqual(result, {
    code: '(() => {})();',
    inputs: [path.join(root, options.entry)],
  });
});

test('Vue page bundler rejects output with wrong identity, chunks or external imports', async () => {
  for (const overrides of [
    { type: 'asset' },
    { fileName: 'wrong.js' },
    { facadeModuleId: path.join(root, 'other.ts') },
    { imports: ['remote.js'] },
    { dynamicImports: ['chunk.js'] },
  ]) {
    await assert.rejects(() => buildVuePage(fixture(overrides)));
  }
  const options = fixture();
  const build = options.build;
  options.build = async (config) => {
    const { output } = await build(config);
    return { output: [...output, { type: 'asset', fileName: 'unexpected.css' }] };
  };
  await assert.rejects(() => buildVuePage(options), /one self-contained UI bundle/);
});

test('Vue page bundler rejects untransformed environment references and runtime compilation', async () => {
  for (const code of ['process.env.NODE_ENV;', 'eval("fixture");', 'new Function("fixture");']) {
    await assert.rejects(() => buildVuePage(fixture({ code })));
  }
});
