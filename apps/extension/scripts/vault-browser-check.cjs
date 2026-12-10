'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');

// Standalone MV3 fixture: no production changes, real IndexedDB and a persistent Chrome profile.
async function main() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-continue-vault-'));
  const extension = path.join(temp, 'extension');
  fs.mkdirSync(extension);
  for (const name of ['vault-crypto', 'vault-keys', 'secure-storage']) {
    fs.copyFileSync(
      path.join(__dirname, '../src/platform/chrome', name + '.js'),
      path.join(extension, name + '.js'),
    );
  }
  fs.writeFileSync(
    path.join(extension, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'Auto Continue Vault Test',
      version: '1.0.0',
      background: { service_worker: 'worker.js' },
    }),
  );
  fs.writeFileSync(
    path.join(extension, 'test.html'),
    '<!doctype html><meta charset="utf-8"><title>Vault test</title>' +
      '<script src="vault-crypto.js"></script><script src="vault-keys.js"></script>' +
      '<script src="secure-storage.js"></script>',
  );
  fs.writeFileSync(
    path.join(extension, 'worker.js'),
    `importScripts('vault-crypto.js', 'vault-keys.js', 'secure-storage.js');
    chrome.runtime.onInstalled.addListener(() => {});
    let allowed = true;
    const storage = createSecureStorage(createVaultKeyRepository(createVaultCrypto()), () => allowed);
    async function inspect(name, storeName) {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, 'readonly');
          const store = tx.objectStore(storeName);
          const values = store.getAll();
          const keys = store.getAllKeys();
          tx.oncomplete = () => resolve({ keys: keys.result, values: values.result });
          tx.onabort = () => reject(tx.error);
        });
      } finally { db.close(); }
    }
    async function execute(message) {
      switch (message.action) {
        case 'init': return storage.initialize({ allowCreate: message.create });
        case 'get': return storage.get('tasks', message.id);
        case 'set': return storage.set('tasks', message.id, message.value);
        case 'consent': allowed = message.value; return;
        case 'inspect-data': return inspect('auto-continue-vault-data', 'vault');
        case 'inspect-keys': {
          const { values } = await inspect('auto-continue-vault-keys', 'keys');
          const pair = values.find(value => value.dataKey);
          const rejected = [];
          for (const key of [pair.dataKey, pair.indexKey]) {
            for (const format of ['raw', 'jwk']) {
              try { await crypto.subtle.exportKey(format, key); rejected.push(false); }
              catch { rejected.push(true); }
            }
          }
          return { count: values.length, rejected };
        }
        case 'lose-keys': return new Promise((resolve, reject) => {
          const request = indexedDB.deleteDatabase('auto-continue-vault-keys');
          request.onsuccess = () => resolve();
          request.onerror = () => reject(request.error);
          request.onblocked = () => reject(Error('Key deletion blocked'));
        });
        default: throw Error('Unknown fixture command');
      }
    }
    chrome.runtime.onMessage.addListener((message, sender, reply) => {
      if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('test.html')) return;
      execute(message).then(value => reply({ok: true, value}), error => reply({ok: false, error: error.message}));
      return true;
    });`,
  );
  let browser;
  let extensionId;
  async function launch() {
    browser = await puppeteer.launch({
      headless: false,
      userDataDir: path.join(temp, 'profile'),
      pipe: true,
      enableExtensions: [extension],
      args: ['--no-sandbox'],
    });
    if (!extensionId) {
      const target = await browser.waitForTarget(
        (item) => item.type() === 'service_worker' && item.url().endsWith('/worker.js'),
        { timeout: 30000 },
      );
      extensionId = new URL(target.url()).hostname;
    }
    const page = await browser.newPage();
    await page.goto('chrome-extension://' + extensionId + '/test.html');
    return page;
  }
  const send = async (page, message) => {
    const reply = await page.evaluate(
      (request) => globalThis.chrome.runtime.sendMessage(request),
      message,
    );
    if (!reply?.ok) throw Error(reply?.error || 'No vault fixture reply');
    return reply.value;
  };
  try {
    let page = await launch();
    await assert.rejects(send(page, { action: 'init', create: false }), /not initialized/);
    // Run across an extension page and its service worker, not merely one JS instance.
    await Promise.all([
      page.evaluate(async () => {
        const storage = globalThis.createSecureStorage(
          globalThis.createVaultKeyRepository(globalThis.createVaultCrypto()),
          () => true,
        );
        await storage.initialize({ allowCreate: true });
        await storage.set('tasks', 'page-record', 'page value');
      }),
      ...Array.from({ length: 8 }, () => send(page, { action: 'init', create: true })),
    ]);
    assert.equal(await send(page, { action: 'get', id: 'page-record' }), 'page value');
    const id = 'private-chat-identifier';
    const value = 'Приватный тестовый результат';
    await send(page, { action: 'set', id, value });
    assert.deepEqual(await send(page, { action: 'inspect-keys' }), {
      count: 2,
      rejected: [true, true, true, true],
    });
    const before = await send(page, { action: 'inspect-data' });
    assert.ok(!JSON.stringify(before).includes(id));
    assert.ok(!JSON.stringify(before).includes(value));
    await send(page, { action: 'consent', value: false });
    await assert.rejects(send(page, { action: 'get', id }), /not authorized/);
    await browser.close();
    browser = undefined;

    page = await launch();
    await send(page, { action: 'init', create: false });
    assert.equal(await send(page, { action: 'get', id }), value);
    assert.deepEqual(await send(page, { action: 'inspect-data' }), before);
    await send(page, { action: 'lose-keys' });
    await assert.rejects(send(page, { action: 'init', create: true }), /Vault keys missing/);
    assert.deepEqual(await send(page, { action: 'inspect-data' }), before);
    console.log('VAULT_BROWSER restart=true concurrency=true keyLoss=blocked plaintext=false');
  } finally {
    if (browser) await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
