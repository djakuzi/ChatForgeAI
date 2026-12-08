/* global document, chrome, openOrchestratorStore, orchestratorDefaultWorkflow */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');

module.exports = async function checkDraftTransport(dist) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-continue-transport-'));
  const extension = path.join(temp, 'extension');
  let browser;
  try {
    fs.cpSync(dist, extension, { recursive: true });
    const manifestPath = path.join(extension, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    // Simulate previously granted optional access in this isolated test install only.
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
    const target = await browser.waitForTarget(
      (item) => item.type() === 'service_worker' && item.url().endsWith('/background.js'),
      { timeout: 30000 },
    );
    const worker = await target.worker();
    const extensionUrl = new URL(target.url());
    const origin = extensionUrl.protocol + '//' + extensionUrl.host;
    const chatUrl = 'https://chatgpt.com/c/draft-e2e-manager';
    const chat = await browser.newPage();
    await chat.setRequestInterception(true);
    chat.on('request', (request) => {
      if (request.url() === chatUrl && request.isNavigationRequest())
        return request.respond({
          status: 200,
          contentType: 'text/html',
          body: `<!doctype html>
            <section data-chatgpt-conversation-selection-target="draft-e2e-manager">
              <article data-turn-key="one" data-talvt-turn-state="complete">Completed</article>
            </section>
            <div data-map-composer-conversation="draft-e2e-manager">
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
    const ui = await browser.newPage();
    await ui.goto(origin + '/orchestrator.html');
    await ui.waitForFunction(() => !document.querySelector('#new-project').disabled);
    await ui.evaluate(async () => {
      const store = await openOrchestratorStore();
      try {
        const project = await store.saveProject({
          id: 'draft-e2e',
          name: 'Draft transport fixture',
          projectRoute: '/g/draft-e2e',
          context: 'Fixture context',
          confirmedMembership: true,
          workflow: orchestratorDefaultWorkflow().map((node) => ({
            ...node,
            chatUrl: 'https://chatgpt.com/c/draft-e2e-' + node.id,
          })),
        });
        await store.enqueue(project.id, 'draft-e2e-task', 'Prepare a multiline test prompt');
      } finally {
        store.close();
      }
    });
    await ui.reload();
    await ui.waitForFunction(() => !document.querySelector('#handoff-form').hidden);
    const prompt = await ui.$eval('#prepared-prompt', (field) => field.value);
    assert.ok(prompt.includes('Prepare a multiline test prompt'));
    await ui.click('#prepare-draft');
    await ui.waitForFunction(
      () => document.querySelector('#notice').textContent.includes('Черновик подготовлен'),
      { polling: 100, timeout: 10000 },
    );
    const inserted = await chat.$eval('[data-composer-markdown]', (editor) => editor.innerText);
    assert.equal(inserted, prompt);
    await chat.$eval('[data-composer-markdown]', (editor) => {
      editor.textContent = 'Existing user draft';
    });
    await ui.bringToFront();
    await ui.click('#prepare-draft');
    await ui.waitForFunction(
      () => document.querySelector('#notice').textContent.startsWith('Ошибка:'),
      { polling: 100, timeout: 10000 },
    );
    const preserved = await chat.$eval('[data-composer-markdown]', (editor) => editor.innerText);
    assert.equal(preserved, 'Existing user draft');
    const submits = await chat.evaluate(() => Number(document.body.dataset.submits));
    assert.equal(submits, 0);
    const state = await ui.evaluate(async () => {
      const store = await openOrchestratorStore();
      try {
        const task = await store.task('draft-e2e-task');
        return { state: task.state, step: task.step, artifacts: task.artifacts.length };
      } finally {
        store.close();
      }
    });
    assert.deepEqual(state, { state: 'running', step: 1, artifacts: 0 });
    const locks = await worker.evaluate(
      async () => (await chrome.storage.session.get('locks')).locks,
    );
    assert.deepEqual(locks, {});
    console.log(
      'ORCHESTRATOR_DRAFT_TRANSPORT ' +
        JSON.stringify({ inserted: inserted === prompt, preserved, submits, state, locks }),
    );
  } finally {
    if (browser) await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
};
