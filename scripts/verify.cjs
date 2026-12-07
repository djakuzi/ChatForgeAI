'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const assert = require('node:assert/strict');

const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
assert.equal(manifest.manifest_version, 3);
assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'scripting', 'storage']);
for (const file of [manifest.background.service_worker, manifest.action.default_popup, manifest.options_page]) {
  assert.ok(file && fs.existsSync(file), `Missing extension file: ${file}`);
}
for (const file of fs.readdirSync('src').filter(name => name.endsWith('.html'))) {
  const html = fs.readFileSync(path.join('src', file), 'utf8');
  for (const match of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    assert.ok(fs.existsSync(path.join('src', match[1])), `Missing resource: ${file} → ${match[1]}`);
  }
}
for (const file of fs.readdirSync('src').filter(name => name.endsWith('.js'))) {
  const result = spawnSync(process.execPath, ['--check', path.join('src', file)], {stdio:'inherit'});
  assert.equal(result.status, 0, `Invalid JavaScript: ${file}`);
}
console.log(`Manifest ${manifest.version} and extension files verified.`);
