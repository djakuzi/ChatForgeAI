'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const {
  validatePageScripts,
  expectedFiles,
  verifyCandidate,
} = require('../scripts/module-candidate.cjs');

test('module pages contain only their entry and are copied unchanged', () => {
  for (const page of ['popup', 'options', 'dashboard', 'orchestrator', 'privacy']) {
    const source = fs.readFileSync(
      path.resolve(__dirname, '../src/app', page, page + '.html'),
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
  const html = fs.readFileSync(path.resolve(__dirname, '../src/app/options/options.html'), 'utf8');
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
