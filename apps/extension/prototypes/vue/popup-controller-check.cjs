/* global chrome, document, getComputedStyle, window */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');

const sources = {
  vanilla: path.resolve(__dirname, '../../artifacts/vue-popup-probe/vanilla-package'),
  vue: path.resolve(__dirname, '../../artifacts/vue-popup-probe/package'),
};
const evidence = path.resolve(__dirname, '../../artifacts/vue-popup-probe/controller');

async function check(kind, source) {
  const snapshots = {};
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
    assert.deepEqual(
      await popup.$$eval('[data-v-app]', (nodes) => nodes.map((node) => node.id)),
      kind === 'vue' ? ['popup-vue-root'] : [],
    );
    await popup.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    assert.equal(await manager(privacy), undefined, 'Privacy must not read manager data');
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
    try {
      await popup.waitForFunction(
        () => document.querySelector('#quick-profile-notice')?.textContent === 'Профиль сохранён.',
      );
    } catch (error) {
      console.error(
        'POPUP_PROFILE_FAILURE',
        kind,
        await popup.evaluate(() => ({
          editorError: document.querySelector('#quick-error')?.textContent,
          notice: document.querySelector('#quick-profile-notice')?.textContent,
          mode: document.querySelector('#quick-mode')?.value,
          section: [...document.querySelectorAll('[id^="quick-tab-"]')]
            .filter((node) => node.getAttribute('aria-pressed') === 'true')
            .map((node) => node.id),
          invalid: [...document.querySelectorAll('[aria-invalid="true"]')].map((node) => [
            node.id,
            node.value,
          ]),
          saveDisabled: document.querySelector('#quick-preset-save')?.disabled,
        })),
        errors,
      );
      throw error;
    }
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
    await popup.screenshot({ path: path.join(evidence, kind + '-editor.png') });
    await fill('#quick-delay', '99');
    await click('#quick-tab-profiles');
    await popup.select('#quick-preset', 'Vue fixture');
    await click('#quick-preset-load');
    await popup.waitForFunction(() => !document.querySelector('#quick-discard').hidden);
    await click('#quick-discard-yes');
    await popup.waitForFunction(
      () => document.querySelector('#quick-source').textContent === 'Черновик: Vue fixture',
    );
    await click('#quick-tab-limits');
    assert.equal(await popup.$eval('#quick-delay', (n) => n.value), '2.125');
    await fill('#quick-delay', '99');
    await click('#quick-reset');
    await popup.waitForFunction(() => !document.querySelector('#quick-discard').hidden);
    await click('#quick-discard-yes');
    await popup.waitForFunction(
      () => document.querySelector('#quick-source').textContent === 'Черновик исходных параметров',
    );
    await click('#quick-tab-limits');
    assert.equal(await popup.$eval('#quick-delay', (n) => n.value), '2.125');
    for (const section of ['main', 'markers', 'prompts', 'limits', 'protection', 'profiles']) {
      await click('#quick-tab-' + section);
      await popup.evaluate(async () => {
        document.activeElement?.blur();
        document.querySelector('.quick-scroll').scrollTop = 0;
        await document.fonts.ready;
        await new Promise((resolve) => window.requestAnimationFrame(resolve));
      });
      await popup.waitForFunction(
        () =>
          document
            .getAnimations()
            .every((animation) => !animation.pending && animation.playState !== 'running'),
        { timeout: 5000 },
      );
      snapshots[section] = await popup.evaluate((section) => {
        const root = document.querySelector('#quick-' + section);
        return [root, ...root.querySelectorAll('*')].map((node) => {
          const rect = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return {
            tag: node.tagName,
            attributes: [...node.attributes]
              .map((attribute) => [attribute.name, attribute.value])
              .sort((a, b) => a[0].localeCompare(b[0])),
            text: [...node.childNodes]
              .filter((child) => child.nodeType === 3)
              .map((child) => child.textContent.replace(/\s+/g, ' ').trim())
              .filter(Boolean)
              .join(' '),
            value: node.value ?? null,
            checked: node.checked ?? null,
            disabled: node.disabled ?? null,
            hidden: node.hidden,
            open: node.open ?? null,
            style: [style.display, style.color, style.fontSize],
            rect: [rect.x, rect.y, rect.width, rect.height],
          };
        });
      }, section);
      await popup.screenshot({ path: path.join(evidence, kind + '-' + section + '.png') });
    }

    await click('#quick-tab-profiles');
    await popup.select('#quick-preset', 'Vue fixture');
    await click('#quick-preset-manage summary');
    await fill('#quick-rename', 'Vue renamed fixture');
    await click('#quick-preset-rename');
    await popup.waitForFunction(
      () => document.querySelector('#quick-preset').value === 'Vue renamed fixture',
    );
    const renamed = await manager(popup);
    assert.equal(renamed?.ok, true);
    assert.equal(Object.hasOwn(renamed.data.savedProfiles, 'Vue fixture'), false);
    assert.equal(renamed.data.savedProfiles['Vue renamed fixture'].delay, 2125);
    await click('#quick-preset-delete');
    assert.equal(
      await popup.$eval('#quick-preset-delete', (n) => n.textContent),
      'Подтвердить удаление',
    );
    const beforeDelete = await manager(popup);
    assert.equal(beforeDelete?.ok, true);
    assert.equal(Object.hasOwn(beforeDelete.data.savedProfiles, 'Vue renamed fixture'), true);
    await click('#quick-preset-delete');
    await popup.waitForFunction(
      () => document.querySelector('#quick-profile-notice').textContent === 'Профиль удалён.',
    );
    const deleted = await manager(popup);
    assert.equal(deleted?.ok, true);
    assert.equal(Object.hasOwn(deleted.data.savedProfiles, 'Vue renamed fixture'), false);
    assert.equal(deleted.data.chatProfiles['chat:vue-popup-fixture'].settings.delay, 2125);
    assert.equal(await chat.evaluate(() => document.body.dataset.submits), '0');
    console.log('POPUP_PRESET_LIFECYCLE ' + kind + ' load=true reset=true rename=true delete=true');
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
      'POPUP_CONTROLLER ' +
        kind +
        ' preset=true chatProfile=true discard=true revoked=true sends=0',
    );
    return snapshots;
  } finally {
    if (browser) await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

async function main() {
  const before = await check('vanilla', sources.vanilla);
  const after = await check('vue', sources.vue);
  fs.writeFileSync(
    path.join(evidence, 'editor-snapshots.json'),
    JSON.stringify({ vanilla: before, vue: after }, null, 2) + '\n',
  );
  assert.deepEqual(Object.keys(after), Object.keys(before));
  let maxDelta = 0;
  for (const [section, expected] of Object.entries(before)) {
    const actual = after[section];
    assert.equal(actual.length, expected.length, section);
    for (const [index, node] of expected.entries()) {
      const { rect, ...semantics } = node;
      const { rect: actualRect, ...actualSemantics } = actual[index];
      assert.deepEqual(actualSemantics, semantics, section + ' node ' + index);
      for (const [axis, value] of rect.entries()) {
        const delta = Math.abs(actualRect[axis] - value);
        maxDelta = Math.max(maxDelta, delta);
        assert.ok(delta <= 1, section + ' node ' + index + ' geometry delta: ' + delta);
      }
    }
  }
  const report = { cases: Object.keys(before).length, maxGeometryDeltaPx: maxDelta };
  fs.writeFileSync(
    path.join(evidence, 'editor-report.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log('VUE_POPUP_EDITOR_PARITY ' + JSON.stringify(report));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
