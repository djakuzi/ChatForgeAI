'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { prepareDraftRegression } = require('../scripts/privacy-regression-fixture.cjs');

const policy = 'https://djakuzi.github.io/ChatForgeAI/docs/legal/privacy-policy/';

test('disposable privacy fixture is independent of minified local identifiers', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'privacy-fixture-test-'));
  try {
    const source = path.join(temp, 'source');
    fs.mkdirSync(source);
    const background = path.join(source, 'background.js');
    const original =
      'f({version:"1.0",active:!0});g({draftPreview:!1});x(a.runtime,b,"' + policy + '");';
    fs.writeFileSync(background, original);
    const target = prepareDraftRegression(source, temp);
    const fixture = fs.readFileSync(path.join(target, 'background.js'), 'utf8');
    assert.match(fixture, /version:"0\.1",active:!1/);
    assert.match(fixture, /draftPreview:!0/);
    assert.ok(fixture.includes('x(a.runtime,b,null)'));
    assert.equal(fs.readFileSync(background, 'utf8'), original);
    assert.throws(() => prepareDraftRegression(source, temp));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
