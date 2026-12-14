/* global chrome, document */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');

const source = path.resolve(__dirname, '../../artifacts/vue-popup-probe/package');
const evidence = path.resolve(__dirname, '../../artifacts/vue-popup-probe/controller');

async function main() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-vue-popup-'));
  const extension = path.join(temp, 'extension');
  let browser;
  try {
    fs.mkdirSync(evidence, { recursive: true });
    fs.cpSync(source, extension, { recursive: true });
    // The local synthetic ChatGPT document needs host access only in this disposable installation.
    const manifestPath = path.join(extension, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.host_permissions = manifest.optional_host_permissions;
    delete manifest.optional_host_permissions;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    browser = await puppeteer.launch({
      headless: false,
      userDataDir: path.join(temp, 'profile'),
      pipe: true,
      enableExtensions: [extension],
      args: ['--no-sandbox', '--disable-background-networking'],
    });
    const target = await browser.waitForTarget(
      (target) => target.type() === 'service_worker' && target.url().endsWith('/background.js'),
      { timeout: 30000 },
    );
    const worker = await target.worker();
    const origin = target.url().replace(/\/background\.js$/, '');
    const privacy = await browser.newPage();
    await privacy.goto(origin + '/privacy.html');
    await privacy.waitForFunction(
      () => document.querySelector('#privacy-status')?.textContent === 'Необходимо согласие',
    );
    await privacy.click('#privacy-accept');
    await privacy.waitForFunction(
      () => document.querySelector('#privacy-status')?.textContent === 'Согласие сохранено',
    );
    const revision = await privacy.evaluate(async () => {
      const { privacyConsent } = await chrome.storage.local.get('privacyConsent');
      return privacyConsent.revision;
    });
    const manager = (page) =>
      page.evaluate(
        (revision) =>
          chrome.runtime.sendMessage({
            type: 'MANAGER_DATA',
            action: 'get',
            privacyRevision: revision,
          }),
        revision,
      );
    const chat = await browser.newPage();
    const chatUrl = 'https://chatgpt.com/c/vue-popup-fixture';
    await chat.setRequestInterception(true);
    chat.on('request', (request) => {
      if (request.url() === chatUrl && request.isNavigationRequest())
        return request.respond({
          status: 200,
          contentType: 'text/html',
          body: `<!doctype html>
            <section data-chatgpt-conversation-selection-target="vue-popup-fixture">
              <article data-turn-key="fixture" data-talvt-turn-state="complete">
                <div data-final-response><div data-response-body><p>Fixture response</p></div></div>
              </article>
            </section>
            <div data-map-composer-conversation="vue-popup-fixture">
              <form data-chatgpt-composer>
                <div data-composer-markdown contenteditable="true" style="min-height:80px"></div>
                <button type="submit">Send</button>
              </form>
            </div>`,
        });
      return request.abort();
    });
    await chat.goto(chatUrl);
    await chat.evaluate(() => {
      document.body.dataset.submits = '0';
      document.querySelector('form').addEventListener('submit', (event) => {
        event.preventDefault();
        document.body.dataset.submits = String(Number(document.body.dataset.submits) + 1);
      });
    });
    await chat.bringToFront();
    await worker.evaluate(() => chrome.action.openPopup());
    const popupTarget = await browser.waitForTarget(
      (item) => item.url() === origin + '/popup.html',
    );
    const popup = await popupTarget.asPage();
    const errors = [];
    popup.on('pageerror', (error) => errors.push(String(error)));
    await popup.waitForFunction(
      () =>
        document.documentElement.dataset.privacyAccess === 'allowed' &&
        document.querySelector('#edit-settings')?.disabled === false &&
        document.querySelector('#phase')?.textContent !== 'Подключение…' &&
        document.querySelector('#phase')?.textContent !== 'Не удалось подключиться',
    );
    assert.deepEqual(await popup.$$eval('[data-v-app]', (nodes) => nodes.map((node) => node.id)), [
      'popup-vue-root',
    ]);
    const click = async (selector) => {
      await popup.$eval(selector, (node) => node.scrollIntoView({ block: 'center' }));
      await popup.click(selector);
    };
    const fill = (selector, value) =>
      popup.$eval(
        selector,
        (node, value) => {
          node.value = value;
          node.dispatchEvent(new Event('input', { bubbles: true }));
        },
        value,
      );
    const openEditor = async () => {
      await click('#edit-settings');
      await popup.waitForFunction(() => !document.querySelector('#quick-settings').hidden);
    };
    await openEditor();
    await popup.select('#quick-mode', 'smart');
    await click('#quick-tab-markers');
    assert.equal(
      await popup.$$eval('#quick-marker-list input[type="checkbox"]', (n) => n.length),
      7,
    );
    await click('#quick-enabled-TASK_COMPLETED');
    await fill('#quick-marker-TASK_CONTINUE', 'FIXTURE_CONTINUE');
    await click('#quick-tab-prompts');
    await popup.select('#quick-prompt-select', 'smartContinuePrompt');
    await fill('#quick-prompt-text', 'Fixture continuation');
    await popup.select('#quick-prompt-select', 'smartWaitPrompt');
    await popup.select('#quick-prompt-select', 'smartContinuePrompt');
    assert.equal(await popup.$eval('#quick-prompt-text', (n) => n.value), 'Fixture continuation');
    await click('#quick-tab-limits');
    await fill('#quick-delay', '2.125');
    await fill('#quick-limit', '42');
    await click('#quick-tab-profiles');
    await fill('#quick-preset-name', 'Vue fixture');
    await click('#quick-preset-save');
    await popup.waitForFunction(
      () => document.querySelector('#quick-profile-notice')?.textContent === 'Профиль сохранён.',
    );
    const saved = await manager(popup);
    assert.equal(saved?.ok, true, 'Popup must be an authorized MANAGER_DATA sender');
    const preset = saved.data.savedProfiles['Vue fixture'];
    assert.equal(preset.delay, 2125);
    assert.equal(preset.maxIterations, 42);
    assert.equal(preset.smartContinueMarker, 'FIXTURE_CONTINUE');
    assert.equal(preset.smartContinuePrompt, 'Fixture continuation');
    assert.ok(preset.smartDisabledMarkers.includes('TASK_COMPLETED'));
    await popup.select('#quick-scope', 'chat');
    await click('#quick-settings button[type="submit"]');
    await popup.waitForFunction(() => document.querySelector('#quick-settings').hidden);
    const applied = await manager(popup);
    assert.equal(applied?.ok, true);
    assert.equal(applied.data.chatProfiles['chat:vue-popup-fixture'].settings.delay, 2125);
    await openEditor();
    await click('#quick-tab-limits');
    assert.equal(await popup.$eval('#quick-delay', (n) => n.value), '2.125');
    await fill('#quick-delay', '99');
    await click('#quick-cancel');
    await popup.waitForFunction(() => !document.querySelector('#quick-discard').hidden);
    await click('#quick-discard-yes');
    await popup.waitForFunction(() => document.querySelector('#quick-settings').hidden);
    await openEditor();
    await click('#quick-tab-limits');
    assert.equal(await popup.$eval('#quick-delay', (n) => n.value), '2.125');
    await popup.screenshot({ path: path.join(evidence, 'editor.png') });
    assert.equal(await chat.evaluate(() => document.body.dataset.submits), '0');
    assert.deepEqual(errors, []);
    await popup.close();
    await privacy.bringToFront();
    await privacy.click('#privacy-revoke');
    await privacy.waitForFunction(
      () => document.querySelector('#privacy-status')?.textContent === 'Согласие отозвано',
    );
    const blocked = await browser.newPage();
    await blocked.goto(origin + '/popup.html');
    await blocked.waitForSelector('.privacy-block', { visible: true });
    assert.equal(await blocked.$eval('main', (node) => node.getClientRects().length), 0);
    assert.equal((await manager(blocked))?.ok, false);
    console.log(
      'VUE_POPUP_CONTROLLER singleMount=true preset=true chatProfile=true discard=true revoked=true sends=0',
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
