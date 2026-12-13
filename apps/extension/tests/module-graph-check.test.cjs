'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { bundles } = require('../scripts/bundle-sources.cjs');
const { entries, verifyModuleGraph } = require('../scripts/module-graph-check.cjs');

function metadata() {
  return {
    inputs: Object.fromEntries(
      [...new Set([...Object.values(bundles).flat(), ...Object.values(entries)])].map((file) => [
        file,
        { imports: [] },
      ]),
    ),
    outputs: Object.fromEntries(
      Object.entries(entries).map(([name, entryPoint]) => [
        'output/' + name + '.js',
        { entryPoint, imports: [] },
      ]),
    ),
  };
}

test('module graph covers runtime sources and isolated entries', () => {
  verifyModuleGraph(metadata());
  for (const entry of Object.values(entries))
    assert.ok(fs.existsSync(path.resolve(__dirname, '..', entry)), entry);
});

test('module graph rejects missing modules, external imports and split runtime outputs', () => {
  const missing = metadata();
  delete missing.inputs[bundles['content.js'][0]];
  assert.throws(() => verifyModuleGraph(missing), /Runtime sources missing/);

  const external = metadata();
  external.inputs[entries.content].imports.push({ external: true });
  assert.throws(() => verifyModuleGraph(external), /External runtime dependency/);

  const split = metadata();
  split.outputs['output/content.js'].imports.push({ path: './chunk.js' });
  assert.throws(() => verifyModuleGraph(split), /self-contained/);
});

test('worker entry preserves bootstrap, lease registration, shutdown and manager order', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', entries.background), 'utf8');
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
