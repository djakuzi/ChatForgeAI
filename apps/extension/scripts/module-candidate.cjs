'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { entries, buildModuleGraph } = require('./module-graph-check.cjs');
const { verifyReleasePrivacy } = require('./release-privacy-check.cjs');
const { verifySize, verifyZip } = require('./size-budget.cjs');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts/module-candidate');
const pageDirectories = Object.freeze({
  popup: 'src/app/view/popup',
  options: 'src/app/view/options',
  dashboard: 'src/app/view/dashboard',
  orchestrator: 'src/app/view/orchestrator',
  privacy: 'src/app/view/privacy',
});
const pages = Object.keys(pageDirectories);
const expectedFiles = new Set([
  'manifest.json',
  ...Object.keys(entries).map((name) => name + '.js'),
  ...pages.map((name) => name + '.html'),
  'privacy.css',
  'ui.css',
  ...[16, 32, 48, 128].map((size) => 'icons/icon-' + size + '.png'),
]);

function validatePageScripts(html, view) {
  assert.ok(pages.includes(view), 'Unknown extension page');
  const scripts = [...html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/gi)];
  const names = scripts.map((match) => {
    const parsed = /^<script src="([^"]+)"(?: defer)?><\/script>$/.exec(match[0]);
    assert.ok(parsed, 'Unexpected script markup in ' + view);
    return parsed[1];
  });
  assert.deepEqual(names, [view + '.js'], 'Expected only the page entry: ' + view);
  return html;
}

function verifyCandidate(directory) {
  const manifest = fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8');
  assert.deepEqual(
    JSON.parse(manifest),
    JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'))),
  );
  for (const view of pages) {
    const html = fs.readFileSync(path.join(directory, view + '.html'), 'utf8');
    validatePageScripts(html, view);
    assert.equal(
      html,
      fs.readFileSync(path.join(root, pageDirectories[view], view + '.html'), 'utf8'),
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

async function buildCandidate(destination = output) {
  const parent = path.dirname(destination);
  fs.mkdirSync(parent, { recursive: true });
  const directory = fs.mkdtempSync(path.join(parent, 'module-candidate-'));
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  const write = (file, content) => fs.writeFileSync(path.join(directory, file), content);
  try {
    await buildModuleGraph(directory);
    write('manifest.json', read('manifest.json'));
    for (const view of pages) {
      write(
        view + '.html',
        validatePageScripts(read(pageDirectories[view] + '/' + view + '.html'), view),
      );
    }
    write('privacy.css', read(pageDirectories.privacy + '/privacy.css'));
    write(
      'ui.css',
      [
        'src/app/shared/styles/tokens.css',
        'src/app/shared/styles/base.css',
        'src/app/shared/styles/controls.css',
        'src/app/view/popup/popup.css',
        'src/app/view/options/options.css',
        'src/app/view/dashboard/dashboard.css',
        'src/app/view/orchestrator/orchestrator.css',
      ]
        .map(read)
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
    buildCandidate().catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
  }
}

module.exports = {
  pageDirectories,
  validatePageScripts,
  expectedFiles,
  verifyCandidate,
  buildCandidate,
};
