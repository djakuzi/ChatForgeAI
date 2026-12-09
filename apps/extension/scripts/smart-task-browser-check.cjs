/* global chrome, document */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');

module.exports = async function checkSmartTask(dist) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-continue-smart-'));
  const extension = path.join(temp, 'extension');
  let browser;
  try {
    fs.cpSync(dist, extension, { recursive: true });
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
      args: ['--no-sandbox'],
    });
    const workerTarget = await browser.waitForTarget(
      (target) => target.type() === 'service_worker' && target.url().endsWith('/background.js'),
      { timeout: 30000 },
    );
    const worker = await workerTarget.worker();
    const chatUrl = 'https://chatgpt.com/c/smart-browser';
    const chat = await browser.newPage();
    await chat.setRequestInterception(true);
    chat.on('request', (request) => {
      if (request.url() === chatUrl && request.isNavigationRequest())
        return request.respond({
          status: 200,
          contentType: 'text/html',
          body: `<!doctype html>
            <section data-chatgpt-conversation-selection-target="smart-browser">
              <article data-turn-key="initial" data-talvt-turn-state="complete">
                <div data-final-response><div data-response-body><p>Initial task</p></div></div>
              </article>
            </section>
            <div data-map-composer-conversation="smart-browser">
              <form data-chatgpt-composer>
                <div data-composer-markdown contenteditable="true" style="min-height:80px"></div>
                <button type="submit">Send</button>
              </form>
            </div>`,
        });
      return request.abort();
    });
    async function prepare(uncertain = false) {
      await chat.goto(chatUrl);
      await chat.evaluate((uncertain) => {
        const thread = document.querySelector('section');
        const editor = document.querySelector('[data-composer-markdown]');
        document.body.dataset.submits = '0';
        document.querySelector('form').addEventListener('submit', (event) => {
          event.preventDefault();
          const count = Number(document.body.dataset.submits) + 1;
          document.body.dataset.submits = String(count);
          document.body.dataset.lastPrompt = editor.textContent;
          if (count === 2) document.body.dataset.secondPrompt = editor.textContent;
          editor.textContent = '';
          if (uncertain) return;
          const turn = document.createElement('article');
          turn.dataset.turnKey = 'turn-' + count;
          turn.dataset.talvtTurnState = 'in_progress';
          turn.innerHTML = '<div data-final-response><div data-response-body></div></div>';
          thread.append(turn);
          setTimeout(() => {
            const response = turn.querySelector('[data-response-body]');
            response.innerHTML =
              count === 1
                ? '<p>Working on changes</p>'
                : count === 2
                  ? '<blockquote><p>DONE</p></blockquote>'
                  : '<p>Finished</p><p>DONE</p>';
            turn.dataset.talvtTurnState = 'complete';
          }, 100);
        });
      }, uncertain);
      await chat.bringToFront();
      return worker.evaluate(async (url) => {
        const [tab] = await chrome.tabs.query({ url });
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['settings.js', 'content.js'],
        });
        return tab.id;
      }, chatUrl);
    }
    const start = (id) =>
      worker.evaluate(
        (tabId) =>
          chrome.tabs.sendMessage(tabId, {
            type: 'START',
            expectedRoute: '/c/smart-browser',
            settings: { automationMode: 'smart', delay: 0, smartCompletedMarker: 'DONE' },
          }),
        id,
      );
    const status = (id) =>
      worker.evaluate((tabId) => chrome.tabs.sendMessage(tabId, { type: 'STATUS' }), id);
    const journal = () =>
      worker.evaluate(async () => (await chrome.storage.local.get('smartAttempts')).smartAttempts);
    const waitFor = async (predicate) => {
      for (let i = 0; i < 100; i++) {
        const result = await predicate();
        if (result) return result;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw Error('Smart Task browser fixture timed out');
    };

    let id = await prepare();
    await start(id);
    const complete = await waitFor(async () => {
      const current = await status(id);
      return current.mode === 'stopped' ? current : null;
    });
    assert.match(complete.reason, /DONE/);
    assert.equal(complete.iterations, 3);
    assert.equal(await chat.evaluate(() => Number(document.body.dataset.submits)), 3);
    assert.equal(await chat.evaluate(() => document.body.dataset.secondPrompt), 'Дальше');
    assert.match(
      await chat.evaluate(() => document.body.dataset.lastPrompt),
      /Уточни фактическое состояние/,
    );
    assert.equal((await journal())['chat:smart-browser'].state, 'confirmed');

    // The local fixture's initial turn is intentionally different from the last recorded turn.
    id = await prepare(true);
    await start(id);
    await chat.waitForFunction(() => document.body.dataset.submits === '1');
    assert.equal((await journal())['chat:smart-browser'].state, 'reserved');
    id = await prepare();
    const stopped = await start(id);
    assert.equal(stopped.mode, 'stopped');
    assert.equal(stopped.attemptUncertain, true);
    assert.equal(await chat.evaluate(() => Number(document.body.dataset.submits)), 0);

    const popup = await browser.newPage();
    const extensionUrl = new URL(workerTarget.url());
    const origin = extensionUrl.protocol + '//' + extensionUrl.host;
    await popup.goto(origin + '/popup.html');
    const attemptId = (await journal())['chat:smart-browser'].attemptId;
    const review = await popup.evaluate(
      (tabId, expectedAttemptId) =>
        chrome.tabs.sendMessage(tabId, {
          type: 'SMART_REVIEW_ATTEMPT',
          expectedRoute: '/c/smart-browser',
          acknowledged: true,
          expectedAttemptId,
        }),
      id,
      attemptId,
    );
    assert.equal(review.ok, true, JSON.stringify(review));
    assert.equal((await journal())['chat:smart-browser'].state, 'reviewed');
    await popup.close();
    await chat.bringToFront();
    await start(id);
    const replay = await waitFor(async () => {
      const current = await status(id);
      return current.mode === 'stopped' ? current : null;
    });
    assert.match(replay.reason, /повторная отправка/i);
    assert.equal(await chat.evaluate(() => Number(document.body.dataset.submits)), 0);
    console.log(
      'SMART_TASK_BROWSER ' + JSON.stringify({ completed: complete.iterations, replay: false }),
    );
  } finally {
    if (browser) await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
};
