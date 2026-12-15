'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const {
  pageDirectories,
  validatePageScripts,
  expectedFiles,
  verifyCandidate,
} = require('../scripts/module-candidate.cjs');

test('module pages contain only their entry and are copied unchanged', () => {
  for (const page of ['popup', 'options', 'dashboard', 'orchestrator', 'privacy']) {
    const source = fs.readFileSync(
      path.resolve(__dirname, '..', pageDirectories[page], page + '.html'),
      'utf8',
    );
    const result = validatePageScripts(source, page);
    assert.deepEqual(
      [...result.matchAll(/<script src="([^"]+)"(?: defer)?><\/script>/g)].map((match) => match[1]),
      [page + '.js'],
    );
    assert.equal(result, source);
    if (page === 'privacy') assert.ok(result.includes('<script src="privacy.js" defer></script>'));
  }
});

test('candidate rejects unknown, duplicate, inline or missing script entries', () => {
  const entry = '<script src="popup.js"></script>';
  for (const html of [
    '',
    entry + entry,
    entry + '<script src="https://example.invalid/a.js"></script>',
    entry + '<script>unexpected()</script>',
    entry + '<script src="settings.js"></script>',
    entry + '<script src="theme.js"></script>',
    '<script src="popup.js" async></script>',
  ])
    assert.throws(() => validatePageScripts(html, 'popup'));
});

test('candidate contains only seven script files and the existing assets', () => {
  assert.equal(expectedFiles.size, 19);
  assert.equal([...expectedFiles].filter((file) => file.endsWith('.js')).length, 7);
  assert.ok(!expectedFiles.has('settings.js'));
  assert.ok(!expectedFiles.has('orchestrator-store.js'));
});

test('production dist uses the same verified module package contract', () => {
  const dist = path.resolve(__dirname, '../dist');
  assert.ok(verifyCandidate(dist) > 0);
  assert.equal(fs.existsSync(path.join(dist, 'settings.js')), false);
});

test('Options production HTML contains only Vue mount targets, not legacy fields', () => {
  const html = fs.readFileSync(
    path.resolve(__dirname, '..', pageDirectories.options, 'options.html'),
    'utf8',
  );
  const reference = fs.readFileSync(
    path.resolve(__dirname, 'browser/options-vanilla.html'),
    'utf8',
  );
  assert.match(html, /<form id="settings" novalidate><\/form>/);
  assert.match(html, /<div class="settings-nav" aria-label="[^"]+"><\/div>/);
  assert.doesNotMatch(html, /id="smartGuidance"|href="#smart-title"/);
  assert.match(html, /data-notice-center/);
  assert.match(reference, /id="smartGuidance"/);
  assert.match(reference, /href="#smart-title"/);
});

test('Popup production HTML delegates its UI fragments to Vue', () => {
  const html = fs.readFileSync(
    path.resolve(__dirname, '..', pageDirectories.popup, 'popup.html'),
    'utf8',
  );
  const reference = fs.readFileSync(path.resolve(__dirname, 'browser/popup-vanilla.html'), 'utf8');
  assert.match(html, /<section class="run-panel" aria-labelledby="phase"><\/section>/);
  assert.match(html, /<dl class="parameter-list" id="parameter-summary"><\/dl>/);
  for (const section of ['main', 'markers', 'prompts', 'limits', 'protection', 'profiles']) {
    const opening = '<section id="quick-' + section + '" class="quick-section"';
    assert.ok(
      html.includes(opening + '></section>') || html.includes(opening + ' hidden></section>'),
    );
  }
  assert.doesNotMatch(html, /id="phase"|id="quick-message"|id="quick-preset-name"/);
  assert.match(html, /id="quick-settings"/);
  assert.match(html, /id="quick-scope"/);
  assert.match(reference, /id="phase"/);
  assert.match(reference, /id="quick-message"/);
  assert.match(reference, /id="quick-preset-name"/);
});

test('Orchestrator production HTML uses Vue mount targets and keeps the frozen native reference', () => {
  const html = fs.readFileSync(
    path.resolve(__dirname, '../src/app/view/orchestrator/orchestrator.html'),
    'utf8',
  );
  const reference = fs.readFileSync(
    path.resolve(__dirname, 'browser/orchestrator-vanilla.html'),
    'utf8',
  );
  assert.match(html, /<section id="project-editor"[^>]*><\/section>/);
  assert.match(html, /<section id="task-detail"[^>]*><\/section>/);
  assert.doesNotMatch(html, /id="project-form"|id="handoff-form"|id="artifact-select"/);
  assert.match(reference, /id="project-form"/);
  assert.match(reference, /id="handoff-form"/);
  assert.match(reference, /id="artifact-select"/);
});

test('shared styles preserve the original UI stylesheet cascade', () => {
  const sources = [
    'shared/styles/tokens.css',
    'shared/styles/base.css',
    'shared/styles/controls.css',
    'view/popup/popup.css',
    'view/options/options.css',
    'view/dashboard/dashboard.css',
    'view/orchestrator/orchestrator.css',
  ];
  const expected = sources
    .map((file) => fs.readFileSync(path.resolve(__dirname, '../src/app', file), 'utf8'))
    .join('\n')
    .replace(/^[ \t]*\/\*[^\r\n]*?\*\/[ \t]*$/gm, '');
  assert.equal(fs.readFileSync(path.resolve(__dirname, '../dist/ui.css'), 'utf8'), expected);
});
