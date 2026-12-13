'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { minify } = require('uglify-js');
const { bundles, views, workerImports } = require('./bundle-sources.cjs');
const { readRuntimeSource } = require('./runtime-source.cjs');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'artifacts/classic-baseline');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const readBundle = (file) => bundles[file].map(readRuntimeSource).join('\n');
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
write('content.js', readBundle('content.js'));
write(
  'background.js',
  [
    "'use strict';",
    `importScripts(${workerImports.map((file) => "'" + file + "'").join(', ')});`,
    readBundle('background.js'),
  ].join('\n'),
);
write('privacy-page.js', readBundle('privacy-page.js'));
for (const view of views) {
  let html = read(`src/app/${view}/${view}.html`).replace('shared.js', 'settings.js');
  if (view !== 'privacy') {
    const script = `<script src="${view}.js"></script>`;
    if (!html.includes(script)) throw Error('Missing page entrypoint: ' + view);
    html = html.replace(script, '<script src="privacy-page.js"></script>\n    ' + script);
  }
  write(`${view}.html`, html);
  write(`${view}.js`, readBundle(`${view}.js`));
}
write('privacy.css', read('src/app/privacy/privacy.css'));
for (const file of [
  'session-model.js',
  'orchestrator-model.js',
  'orchestrator-store.js',
  'theme.js',
  'view.js',
  'settings.js',
])
  write(file, readBundle(file));
write(
  'ui.css',
  ['tokens', 'base', 'controls', 'popup', 'options', 'dashboard', 'orchestrator']
    .map((name) => read(`src/app/styles/${name}.css`))
    .join('\n'),
);
for (const name of fs.readdirSync(path.join(root, 'assets')))
  if (name.endsWith('.png'))
    write(`icons/${name}`, fs.readFileSync(path.join(root, 'assets', name)));
console.log('CLASSIC_BASELINE ' + out);
