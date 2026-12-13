'use strict';

const path = require('node:path');
const { buildSync } = require('esbuild');

const root = path.resolve(__dirname, '..');

// Production candidates and disposable browser fixtures share the same build settings.
// npm ci installs the exact bundler and its platform binary from the committed lockfile.
function buildBrowserEntries(entries, directory) {
  return buildSync({
    absWorkingDir: root,
    entryPoints: entries,
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    minify: true,
    define: { __CHATFORGE_MODULE_BUILD__: 'true' },
    logLevel: 'warning',
    outdir: path.resolve(directory),
    metafile: true,
  }).metafile;
}

module.exports = { buildBrowserEntries };
