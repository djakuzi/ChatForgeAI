'use strict';

const { minify } = require('uglify-js');
const { bundles } = require('../../scripts/bundle-sources.cjs');
const { readRuntimeSource } = require('../../scripts/runtime-source.cjs');

// The legacy VM suite replaces observer globals. Keep its classic test bundle
// in memory, separate from the self-contained production entrypoints.
function readClassicTestBundle(name) {
  const result = minify(bundles[name].map(readRuntimeSource).join('\n'), {
    module: false,
    toplevel: false,
    compress: { passes: 2 },
    mangle: { toplevel: false, properties: false },
    output: { comments: /^!/ },
  });
  if (result.error) throw result.error;
  return result.code + '\n';
}

module.exports = { readClassicTestBundle };
