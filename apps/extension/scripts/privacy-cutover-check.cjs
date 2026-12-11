/* global chrome, document */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');

const policyUrl = 'https://privacy-fixture.invalid/policy/';

function replaceUnique(source, pattern, replacement) {
  assert.equal([...source.matchAll(pattern)].length, 1, 'Cutover fixture anchor changed');
  return source.replace(pattern, replacement);
}

async function main() {
  const dist = path.resolve(__dirname, '../dist');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-privacy-cutover-'));
  const extension = path.join(temp, 'extension');
  let browser;
  try {
    fs.cpSync(dist, extension, { recursive: true });
    const background = path.join(extension, 'background.js');
    const original = fs.readFileSync(background, 'utf8');
    // Only the disposable browser fixture receives an active policy and a non-public test URL.
    let strict = replaceUnique(
      original,
      /version:["']0\.1["'],active:(?:!1|false)/g,
      'version:"fixture-cutover-1",active:!0',
    );
    strict = replaceUnique(strict, /draftPreview:(?:!0|true)/g, 'draftPreview:!1');
    strict = replaceUnique(
      strict,
      /registerPrivacyConsentMessages\(chrome\.runtime,([$\w]+),null\)/g,
      (_, lifecycle) =>
        'registerPrivacyConsentMessages(chrome.runtime,' +
        lifecycle +
        ',' +
        JSON.stringify(policyUrl) +
        ')',
    );
    fs.writeFileSync(background, strict);
    browser = await puppeteer.launch({
      headless: false,
      userDataDir: path.join(temp, 'profile'),
      pipe: true,
      enableExtensions: [extension],
      args: ['--no-sandbox', '--disable-background-networking'],
    });
    const worker = await browser.waitForTarget(
      (target) => target.type() === 'service_worker' && target.url().endsWith('/background.js'),
      { timeout: 30000 },
    );
    const origin = worker.url().replace(/\/background\.js$/, '');
    const privacy = await browser.newPage();
    await privacy.goto(origin + '/privacy.html');
    const waitStatus = (expected) =>
      privacy.waitForFunction(
        (text) => document.querySelector('#privacy-status').textContent === text,
        {},
        expected,
      );
    const options = await browser.newPage();
    await options.goto(origin + '/options.html');
    const waitBlocked = () => options.waitForSelector('.privacy-block', { visible: true });
    const getSettings = (privacyRevision) =>
      options.evaluate(
        (revision) =>
          chrome.runtime.sendMessage({
            type: 'GLOBAL_SETTINGS',
            action: 'get',
            privacyRevision: revision,
          }),
        privacyRevision,
      );
    const localState = () =>
      privacy.evaluate(() =>
        chrome.storage.local.get(['privacyConsent', 'settings', 'settingsVaultState']),
      );

    await waitStatus('Необходимо согласие');
    await waitBlocked();
    assert.deepEqual(await localState(), {});
    assert.equal((await getSettings(0)).ok, false);
    assert.equal((await getSettings(1)).ok, false);
    assert.equal(await privacy.$eval('#privacy-policy', (link) => link.href), policyUrl);
    assert.equal(await privacy.$eval('#privacy-accept', (button) => button.disabled), false);
    assert.equal(await privacy.$eval('#privacy-decline', (button) => button.disabled), false);

    // Seed only synthetic legacy data in the isolated profile; no ChatGPT pages are opened.
    await privacy.evaluate(() =>
      chrome.storage.local.set({ settings: { message: 'Cutover legacy fixture' } }),
    );
    await privacy.bringToFront();
    await privacy.click('#privacy-decline');
    await waitStatus('Вы отказались от обработки данных');
    const declined = await localState();
    assert.equal(declined.privacyConsent.decision, 'declined');
    assert.equal(declined.privacyConsent.revision, 1);
    assert.deepEqual(declined.settings, { message: 'Cutover legacy fixture' });
    assert.equal(declined.settingsVaultState, undefined);
    assert.equal((await getSettings(1)).ok, false);

    await privacy.click('#privacy-accept');
    await waitStatus('Согласие сохранено');
    const accepted = await localState();
    assert.equal(accepted.privacyConsent.revision, 2);
    assert.equal(accepted.privacyConsent.policyVersion, 'fixture-cutover-1');
    assert.equal(accepted.privacyConsent.decision, 'accepted');
    await waitBlocked();
    await options.bringToFront();
    await options.reload();
    await options.waitForFunction(
      () => document.querySelector('#message')?.value === 'Cutover legacy fixture',
    );
    const migrated = await getSettings(2);
    assert.equal(migrated.ok, true);
    assert.equal(migrated.settings.message, 'Cutover legacy fixture');
    const protectedState = await localState();
    assert.equal(protectedState.settings, undefined);
    assert.equal(protectedState.settingsVaultState, 'v1:ready');
    assert.equal((await getSettings(0)).ok, false);

    await privacy.bringToFront();
    await privacy.click('#privacy-revoke');
    await waitStatus('Согласие отозвано');
    await waitBlocked();
    assert.equal((await getSettings(2)).ok, false);
    assert.equal((await localState()).privacyConsent.revision, 3);

    await privacy.click('#privacy-accept');
    await waitStatus('Согласие сохранено');
    assert.equal((await localState()).privacyConsent.revision, 4);
    await waitBlocked();
    await options.bringToFront();
    await options.reload();
    await options.waitForFunction(
      () => document.querySelector('#message')?.value === 'Cutover legacy fixture',
    );
    assert.equal((await getSettings(2)).ok, false);
    assert.equal((await getSettings(4)).ok, true);

    // A plaintext record appearing after cutover must not become an alternative source.
    await privacy.evaluate(() =>
      chrome.storage.local.set({ settings: { message: 'Forbidden plaintext fallback' } }),
    );
    assert.equal((await getSettings(4)).ok, false);
    assert.equal((await getSettings(0)).ok, false);
    assert.equal(fs.readFileSync(path.join(dist, 'background.js'), 'utf8'), original);
    console.log(
      'PRIVACY_CUTOVER_UI decline=true accept=true migrated=true revoke=true reaccept=true fallback=blocked',
    );
  } finally {
    if (browser) await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
