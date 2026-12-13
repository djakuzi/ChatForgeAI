'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { entries, buildModuleGraph } = require('./module-graph-check.cjs');
const { verifyReleasePrivacy } = require('./release-privacy-check.cjs');
const { verifySize, verifyZip } = require('./size-budget.cjs');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts/module-candidate');
const pages = ['popup', 'options', 'dashboard', 'orchestrator', 'privacy'];
const sharedScripts = new Set([
  'shared.js',
  'settings.js',
  'session-model.js',
  'orchestrator-model.js',
  'orchestrator-store.js',
  'theme.js',
  'view.js',
  'privacy-page.js',
]);
const expectedFiles = new Set([
  'manifest.json',
  ...Object.keys(entries).map((name) => name + '.js'),
  ...pages.map((name) => name + '.html'),
  'privacy.css',
  'ui.css',
  ...[16, 32, 48, 128].map((size) => 'icons/icon-' + size + '.png'),
]);

function rewritePageScripts(html, view) {
  assert.ok(pages.includes(view), 'Unknown extension page');
  const scripts = [...html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/gi)];
  const names = scripts.map((match) => {
    const parsed = /^<script src="([^"]+)"(?: defer)?><\/script>$/.exec(match[0]);
    assert.ok(parsed, 'Unexpected script markup in ' + view);
    return parsed[1];
  });
  assert.equal(names.filter((name) => name === view + '.js').length, 1, 'Missing page entry');
  assert.equal(new Set(names).size, names.length, 'Duplicate page scripts');
  for (const name of names)
    assert.ok(name === view + '.js' || sharedScripts.has(name), 'Unexpected script: ' + name);
  return html.replace(/<script src="([^"]+)"(?: defer)?><\/script>/g, (tag, name) =>
    name === view + '.js' ? tag : '',
  );
}

function verifyCandidate(directory) {
  const manifest = fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8');
  assert.deepEqual(
    JSON.parse(manifest),
    JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'))),
  );
  for (const view of pages) {
    const html = fs.readFileSync(path.join(directory, view + '.html'), 'utf8');
    assert.deepEqual(
      [...html.matchAll(/<script src="([^"]+)"(?: defer)?><\/script>/g)].map((match) => match[1]),
      [view + '.js'],
    );
    for (const match of html.matchAll(/(?:src|href)="([^"#]+)"/g))
      assert.ok(
        fs.existsSync(path.join(directory, match[1])),
        'Missing page resource: ' + match[1],
      );
  }
  for (const name of ['background', 'popup', 'orchestrator']) {
    const js = fs.readFileSync(path.join(directory, name + '.js'), 'utf8');
    assert.doesNotMatch(js, /settings\.js/, 'Legacy injection dependency in ' + name);
  }
  verifyReleasePrivacy(
    fs.readFileSync(path.join(root, 'src/app/setup/worker/privacy-bootstrap.ts'), 'utf8'),
    fs.readFileSync(path.join(directory, 'background.js'), 'utf8'),
    fs.readFileSync(path.join(root, '../../docs/project/legal/privacy-policy.md'), 'utf8'),
  );
  return verifySize(directory, expectedFiles);
}

function buildCandidate(destination = output) {
  const parent = path.dirname(destination);
  fs.mkdirSync(parent, { recursive: true });
  const directory = fs.mkdtempSync(path.join(parent, 'module-candidate-'));
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  const write = (file, content) => fs.writeFileSync(path.join(directory, file), content);
  try {
    buildModuleGraph(directory);
    write('manifest.json', read('manifest.json'));
    for (const view of pages) {
      write(
        view + '.html',
        rewritePageScripts(read('src/app/' + view + '/' + view + '.html'), view),
      );
    }
    write('privacy.css', read('src/app/privacy/privacy.css'));
    write(
      'ui.css',
      ['tokens', 'base', 'controls', 'popup', 'options', 'dashboard', 'orchestrator']
        .map((name) => read('src/app/styles/' + name + '.css'))
        .join('\n')
        .replace(/^[ \t]*\/\*[^\r\n]*?\*\/[ \t]*$/gm, ''),
    );
    fs.mkdirSync(path.join(directory, 'icons'));
    for (const size of [16, 32, 48, 128]) {
      const file = 'icon-' + size + '.png';
      fs.copyFileSync(path.join(root, 'assets', file), path.join(directory, 'icons', file));
    }
    verifyCandidate(directory);
    fs.rmSync(destination, { recursive: true, force: true });
    fs.renameSync(directory, destination);
    console.log('MODULE_PACKAGE ' + destination);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

if (require.main === module) {
  if (process.argv[2]) {
    verifyCandidate(output);
    verifyZip(process.argv[2]);
  } else {
    buildCandidate();
  }
}

module.exports = { rewritePageScripts, expectedFiles, verifyCandidate, buildCandidate };
