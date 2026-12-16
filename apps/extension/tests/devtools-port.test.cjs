'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { readDevToolsPort } = require('../scripts/devtools-port.cjs');

test('DevTools port is unavailable until Chrome writes a complete valid port line', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-devtools-port-'));
  const file = path.join(folder, 'DevToolsActivePort');
  try {
    assert.equal(readDevToolsPort(file), null);
    for (const text of ['', '425', '\n', '0\n', '65536\n', 'invalid\n']) {
      fs.writeFileSync(file, text);
      assert.equal(readDevToolsPort(file), null);
    }
    fs.writeFileSync(file, '42573\n/devtools/browser/example');
    assert.equal(readDevToolsPort(file), 42573);
    fs.writeFileSync(file, '65535\r\n/devtools/browser/example');
    assert.equal(readDevToolsPort(file), 65535);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
