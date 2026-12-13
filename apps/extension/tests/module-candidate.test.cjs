'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const {
  rewritePageScripts,
  expectedFiles,
  verifyCandidate,
} = require('../scripts/module-candidate.cjs');

test('candidate keeps original page markup except obsolete shared script tags', () => {
  for (const page of ['popup', 'options', 'dashboard', 'orchestrator', 'privacy']) {
    const source = fs.readFileSync(
      path.resolve(__dirname, '../src/app', page, page + '.html'),
      'utf8',
    );
    const result = rewritePageScripts(source, page);
    assert.deepEqual(
      [...result.matchAll(/<script src="([^"]+)"(?: defer)?><\/script>/g)].map((match) => match[1]),
      [page + '.js'],
    );
    const removeScripts = (html) => html.replace(/<script src="[^"]+"(?: defer)?><\/script>/g, '');
    assert.equal(removeScripts(source), removeScripts(result));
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
    '<script src="popup.js" async></script>',
  ])
    assert.throws(() => rewritePageScripts(html, 'popup'));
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
