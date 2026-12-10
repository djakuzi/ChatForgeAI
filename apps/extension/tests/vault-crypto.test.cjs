'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const { webcrypto } = require('node:crypto');
const { TextEncoder, TextDecoder } = require('node:util');
const context = vm.createContext({ crypto: webcrypto, TextEncoder, TextDecoder, btoa, atob });
vm.runInContext(
  fs.readFileSync(path.join(__dirname, '../src/platform/chrome/vault-crypto.js'), 'utf8'),
  context,
);
const vault = vm.runInContext('createVaultCrypto()', context);
const phrase = 'synthetic long passphrase for testing only';
const fixture = vault.create(phrase);

test('vault round-trip with Unicode and persisted header', async () => {
  const { header, session } = await fixture;
  const input = { prompt: 'Конфиденциальный тестовый текст', values: [1, null, true] };
  const record = await session.seal('tasks', 'task1', input);
  assert.ok(!JSON.stringify(record).includes(input.prompt));
  assert.ok(!JSON.stringify(header).includes(phrase));
  assert.deepEqual(Object.keys(session).sort(), ['index', 'open', 'seal']);
  const restored = await vault.unlock(phrase, JSON.parse(JSON.stringify(header)));
  assert.equal(
    JSON.stringify(await restored.open('tasks', 'task1', record)),
    JSON.stringify(input),
  );
  assert.equal(await restored.index('chat', 'id1'), await session.index('chat', 'id1'));
});

test('vault rejects wrong password and unsupported header', async () => {
  const { header } = await fixture;
  await assert.rejects(vault.unlock('wrong passphrase', header));
  await assert.rejects(
    vault.unlock(phrase, { ...header, iterations: 1 }),
    /Unsupported vault header/,
  );
  await assert.rejects(vault.unlock(phrase, { ...header, version: 2 }), /Unsupported vault header/);
});

test('vault binds records to namespace and identity', async () => {
  const { session } = await fixture;
  const record = await session.seal('tasks', 'one', 'value');
  await assert.rejects(session.open('projects', 'one', record));
  await assert.rejects(session.open('tasks', 'two', record));
  await assert.rejects(session.open('tasks', 'one', { ...record, version: 2 }));
  await assert.rejects(session.seal('', 'one', 'value'), /Invalid vault label/);
  await assert.rejects(session.seal('tasks', 'one', undefined), /Invalid vault value/);
});

function tamper(value) {
  const bytes = Buffer.from(value, 'base64');
  bytes[0] ^= 1;
  return bytes.toString('base64');
}
test('vault detects tampering of ciphertext, nonce and header', async () => {
  const { header, session } = await fixture;
  const record = await session.seal('tasks', 'one', 'value');
  for (const field of ['ciphertext', 'iv']) {
    await assert.rejects(session.open('tasks', 'one', { ...record, [field]: tamper(record[field]) }));
  }
  for (const field of ['wrapped', 'vaultId', 'salt', 'iv']) {
    await assert.rejects(vault.unlock(phrase, { ...header, [field]: tamper(header[field]) }));
  }
});

test('vault uses fresh nonces and separated lookup namespaces', async () => {
  const { session } = await fixture;
  const records = await Promise.all(
    Array.from({ length: 64 }, () => session.seal('tasks', 'one', 'same')),
  );
  assert.equal(new Set(records.map((record) => record.iv)).size, records.length);
  assert.equal(new Set(records.map((record) => record.ciphertext)).size, records.length);
  assert.notEqual(await session.index('chat', 'one'), await session.index('project', 'one'));
  assert.notEqual(await session.index('chat', 'one'), await session.index('chat', 'two'));
});

test('vaults have independent keys and cannot open each other’s records', async () => {
  const { session } = await fixture;
  const other = await vault.create(phrase);
  const record = await session.seal('tasks', 'one', 'value');
  await assert.rejects(other.session.open('tasks', 'one', record));
  assert.notEqual(await session.index('chat', 'one'), await other.session.index('chat', 'one'));
});
