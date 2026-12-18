/* global chrome, document */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');

const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'artifacts/vue-dashboard-controller-probe');
const evidence = path.join(output, 'controller');

async function check(kind, source) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-dashboard-'));
  const extension = path.join(temp, 'extension');
  let browser;
  try {
    fs.mkdirSync(evidence, { recursive: true });
    fs.cpSync(source, extension, { recursive: true });
    // Host access is enabled only in the disposable installation.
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

    async function chat(id, title) {
      const page = await browser.newPage();
      const url = 'https://chatgpt.com/c/' + id;
      await page.setRequestInterception(true);
      page.on('request', (request) => {
        if (request.url() === url && request.isNavigationRequest())
          return request.respond({
            status: 200,
            contentType: 'text/html',
            body: `<!doctype html><title>${title}</title>
              <section data-chatgpt-conversation-selection-target="${id}">
                <article data-turn-key="fixture" data-talvt-turn-state="complete">
                  <div data-final-response><div data-response-body><p>Fixture response</p></div></div>
                </article>
              </section>
              <div data-map-composer-conversation="${id}">
                <form data-chatgpt-composer>
                  <div data-composer-markdown contenteditable="true" style="min-height:80px"></div>
                  <button type="submit">Send</button>
                </form>
              </div>`,
          });
        return request.abort();
      });
      await page.goto(url);
      await page.evaluate(() => {
        document.body.dataset.submits = '0';
        document.querySelector('form').addEventListener('submit', (event) => {
          event.preventDefault();
          document.body.dataset.submits = String(Number(document.body.dataset.submits) + 1);
        });
      });
      return page;
    }
    const first = await chat('dashboard-fixture-a', 'Dashboard fixture A');
    const second = await chat('dashboard-fixture-b', 'Dashboard fixture B');
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.goto(origin + '/dashboard.html');
    try {
      await page.waitForFunction(
        () =>
          document.documentElement.dataset.privacyAccess === 'allowed' &&
          document.querySelectorAll('#chat-list .chat-card').length === 2 &&
          document.querySelector('#start-selected').disabled === true &&
          document.querySelector('#permission-panel').hidden,
      );
    } catch (error) {
      console.error(
        'DASHBOARD_INIT_FAILURE',
        kind,
        await page.evaluate(() => ({
          privacy: document.documentElement.dataset.privacyAccess,
          cards: document.querySelectorAll('#chat-list .chat-card').length,
          disabled: document.querySelector('#start-selected')?.disabled,
          permissionHidden: document.querySelector('#permission-panel')?.hidden,
          managerNotice: document.querySelector('#manager-notice')?.textContent,
          runNotice: document.querySelector('#run-notice')?.textContent,
          total: document.querySelector('#metric-total')?.textContent,
        })),
        errors,
      );
      throw error;
    }
    assert.equal(
      await page.$eval('#chat-list', (node) => node.hasAttribute('data-v-app')),
      kind === 'vue',
    );
    assert.equal(
      await page.$eval('.manager-toolbar', (node) => node.hasAttribute('data-v-app')),
      kind === 'vue',
    );
    assert.equal(await page.$eval('#metric-total', (node) => node.textContent), '2');
    assert.equal(
      await page.$eval('#profile-dialog', (node) => node.hasAttribute('data-v-app')),
      kind === 'vue',
    );
    assert.equal(await page.$$eval('#profile-form', (nodes) => nodes.length), 1);
    for (const selector of ['#scheduler-section', '#log-dialog'])
      assert.equal(
        await page.$eval(selector, (node) => node.hasAttribute('data-v-app')),
        kind === 'vue',
      );
    assert.equal(
      await page.$eval('#history-list', (node) => node.hasAttribute('data-v-app')),
      kind === 'vue',
    );
    await page.waitForFunction(
      () =>
        document.querySelector('#history-total')?.textContent === '0' &&
        document.querySelector('#history-list')?.textContent === 'Завершённых запусков пока нет.',
    );
    await page.click('#select-all');
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll('.chat-card input')].every((node) => node.checked) &&
        !document.querySelector('#start-selected').disabled,
    );
    const index = await page.$$eval('.chat-card h3', (nodes) =>
      nodes.findIndex((node) => node.textContent === 'Dashboard fixture A'),
    );
    assert.ok(index >= 0);
    const card = '.chat-card:nth-child(' + (index + 1) + ')';
    await page.click(card + ' input');
    await page.waitForFunction(() => document.querySelector('#select-all').indeterminate);
    await page.focus(card + ' input');
    await second.close();
    await page.waitForFunction(
      () =>
        document.querySelectorAll('.chat-card').length === 1 &&
        document.querySelector('#select-all').checked === false &&
        document.querySelector('#select-all').indeterminate === false &&
        document.querySelector('#start-selected').disabled,
    );
    assert.equal(
      await page.$eval('.chat-card input', (node) => node === document.activeElement),
      true,
    );
    await page.click('.chat-card .chat-footer button:nth-child(3)');
    await page.waitForFunction(() => document.querySelector('#profile-dialog').open);
    await page.click('#inherit');
    await page.select('#chat-mode', 'classic');
    const fill = (selector, value) =>
      page.$eval(
        selector,
        (node, value) => {
          node.value = value;
          node.dispatchEvent(new Event('input', { bubbles: true }));
        },
        value,
      );
    await fill('#chat-name', 'Dashboard saved fixture');
    await fill('#chat-message', 'Fixture continuation');
    await fill('#chat-delay', '3600');
    await fill('#chat-limit', '42');
    await page.click('[data-profile-tab="profiles"]');
    await fill('#preset-name', 'Dashboard preset');
    await page.click('#save-preset');
    try {
      await page.waitForFunction(() =>
        [...document.querySelector('#preset').options].some((o) => o.value === 'Dashboard preset'),
      );
    } catch (error) {
      const observed = await page.evaluate(() => ({
        access: document.documentElement.dataset.privacyAccess,
        error: document.querySelector('#profile-error')?.textContent,
        disabled: document.querySelector('#save-preset')?.matches(':disabled'),
        presets: [...document.querySelector('#preset').options].map((option) => option.value),
      }));
      console.error('DASHBOARD_PRESET_FAILURE', JSON.stringify({ observed, errors }));
      throw error;
    }
    await page.click('#profile-form button[type="submit"]');
    await page.waitForFunction(
      () =>
        !document.querySelector('#profile-dialog').open &&
        document.querySelector('.chat-card h3')?.textContent === 'Dashboard saved fixture',
    );
    const history = () =>
      page.evaluate(
        (revision) =>
          chrome.runtime.sendMessage({
            type: 'MANAGER_DATA',
            action: 'get',
            privacyRevision: revision,
          }),
        revision,
      );
    // Dashboard MANAGER_DATA is intentionally scoped to history, unlike Popup.
    const historyReply = await history();
    assert.equal(historyReply?.ok, true);
    assert.deepEqual(Object.keys(historyReply.data), ['chatHistory']);
    const list = () =>
      page.evaluate(
        (revision) =>
          chrome.runtime.sendMessage({
            type: 'MANAGER',
            action: 'LIST',
            privacyRevision: revision,
          }),
        revision,
      );
    const saved = await list();
    assert.ok(saved && !saved.error, 'Dashboard LIST must succeed');
    assert.equal(saved.presets['Dashboard preset'].delay, 3600000);
    const profile = saved.profiles['chat:dashboard-fixture-a'];
    assert.equal(profile.name, 'Dashboard saved fixture');
    assert.equal(profile.settings.maxIterations, 42);
    assert.equal(profile.settings.delay, 3600000);
    await page.waitForFunction(() =>
      [...document.querySelectorAll('#saved-chats .chat-footer span')].some(
        (node) => node.textContent === 'Dashboard saved fixture',
      ),
    );

    const waitMode = (mode) =>
      page.waitForFunction(
        (mode) => {
          const card = document.querySelector('.chat-card');
          return (
            card?.dataset.mode === mode && card.querySelector('.button-primary').disabled === false
          );
        },
        {},
        mode,
      );
    // Classic waits for a new generation; the intercepted fixture never generates a new turn.
    await page.click('.chat-card .button-primary');
    await waitMode('running');
    await page.click('.chat-card .button-primary');
    await waitMode('paused');
    await page.click('.chat-card .button-primary');
    await waitMode('running');
    await page.click('.chat-card .chat-footer button:nth-child(2)');
    await waitMode('stopped');
    await page.click('.chat-card .chat-footer button:nth-child(4)');
    await page.waitForFunction(
      () =>
        document.querySelector('#log-dialog').open &&
        document.querySelector('#chat-log').textContent !== 'Загрузка…',
    );
    assert.match(await page.$eval('#chat-log', (node) => node.textContent), /Запуск/);
    await page.click('#close-log');
    await fill('#parallel-limit', '3');
    await fill('#start-delay', '2.5');
    await page.click('#scheduler button[type="submit"]');
    await page.waitForFunction(
      async (revision) => {
        const reply = await chrome.runtime.sendMessage({
          type: 'MANAGER',
          action: 'LIST',
          privacyRevision: revision,
        });
        return reply?.config?.limit === 3 && reply.config.stagger === 2500;
      },
      {},
      revision,
    );
    await fill('#parallel-limit', '0');
    await page.$eval('#scheduler', (form) => form.requestSubmit());
    assert.equal(await page.$eval('#parallel-limit', (node) => node.validity.rangeUnderflow), true);
    const queue = await list();
    assert.equal(queue.config.limit, 3);
    assert.equal(queue.config.stagger, 2500);
    await fill('#parallel-limit', '3');
    await page.click('.chat-card .chat-footer button:nth-child(3)');
    await page.waitForFunction(() => document.querySelector('#profile-dialog').open);
    assert.equal(await page.$eval('#chat-delay', (node) => node.value), '3600');
    await fill('#chat-delay', '12');
    await page.select('#preset', 'Dashboard preset');
    assert.equal(await page.$eval('#chat-delay', (node) => node.value), '3600');
    assert.equal(await page.$eval('#chat-limit', (node) => node.value), '42');
    await page.screenshot({ path: path.join(evidence, kind + '-editor.png') });
    assert.equal(await first.evaluate(() => document.body.dataset.submits), '0');
    await privacy.bringToFront();
    await privacy.click('#privacy-revoke');
    await privacy.waitForFunction(
      () => document.querySelector('#privacy-status')?.textContent === 'Согласие отозвано',
    );
    await page.bringToFront();
    await page.waitForSelector('.privacy-block', { visible: true });
    assert.equal(await page.$eval('#profile-dialog', (node) => node.open), false);
    assert.equal(await page.$eval('#profile-dialog', (node) => node.inert), true);
    for (const selector of ['#chat-name', '#chat-message', '#smart-start-preview', '#preset-name'])
      assert.equal(await page.$eval(selector, (node) => node.value), '', selector);
    assert.equal(await page.$eval('#preset', (node) => node.options.length), 0);
    await page.$eval('#profile-fields', (node) =>
      node.dispatchEvent(new Event('input', { bubbles: true })),
    );
    await page.$eval('#reset-smart-prompts', (node) => node.click());
    assert.equal(await page.$eval('#smart-start-preview', (node) => node.value), '');
    assert.equal(await page.$eval('#smartStartTemplate', (node) => node.value), '');
    assert.equal(await page.$eval('main', (node) => node.getClientRects().length), 0);
    await page.waitForFunction(() => document.querySelector('#chat-log').childElementCount === 0);
    if (kind === 'vue') {
      assert.equal(await page.$eval('#chat-list', (node) => node.childElementCount), 0);
      assert.equal(await page.$eval('.manager-toolbar', (node) => node.childElementCount), 0);
      assert.equal(await page.$eval('.manager-metrics', (node) => node.childElementCount), 0);
      for (const selector of [
        '#history-list',
        '#history-summary',
        '#saved-chats',
        '.manager-metrics[aria-label="Статистика сохранённых запусков"]',
      ]) {
        assert.equal(await page.$eval(selector, (node) => node.textContent), '', selector);
        assert.equal(await page.$eval(selector, (node) => node.childElementCount), 0, selector);
      }
    }
    const blocked = await history();
    assert.equal(blocked?.ok, false);
    const blockedList = await list();
    assert.ok(blockedList?.error, 'Revoked Dashboard LIST must be denied');
    assert.deepEqual(errors, [], kind + ' page errors');
    console.log(
      'DASHBOARD_CONTROLLER ' +
        kind +
        ' selection=true focus=true profile=true preset=true lifecycle=true log=true queue=true revoked=true sends=0',
    );
  } finally {
    if (browser) await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

async function main() {
  await check('vanilla', path.join(output, 'vanilla'));
  await check('vue', path.join(output, 'package'));
  fs.writeFileSync(
    path.join(evidence, 'report.json'),
    JSON.stringify({ vanilla: true, vue: true, sends: 0 }, null, 2) + '\n',
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
