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

    // Keep every test page local, including the candidate tabs.
    const replacementUrl = 'https://chatgpt.com/g/draft-e2e/c/new-manager';
    for (const url of [
      replacementUrl,
      'https://chatgpt.com/g/draft-e2e/c/draft-e2e-planner',
      'https://chatgpt.com/g/other-project/c/other-manager',
      'https://chatgpt.com/c/unknown-membership',
    ]) {
      const candidate = await browser.newPage();
      await candidate.setRequestInterception(true);
      candidate.on('request', (request) => {
        if (request.url() === url && request.isNavigationRequest())
          return request.respond({
            status: 200,
            contentType: 'text/html',
            body: '<!doctype html><title>Rotation fixture</title>',
          });
        return request.abort();
      });
      await candidate.goto(url);
    }
    await ui.evaluate(async () => {
      const store = await openOrchestratorStore();
      try {
        await store.enqueue('draft-e2e', 'rotation-queued', 'Queued follow-up');
        const task = await store.task('draft-e2e-task');
        await store.accept(
          task.id,
          JSON.stringify({
            version: 1,
            taskId: task.id,
            step: task.step,
            agentId: task.agentId,
            status: 'CONTEXT_LIMIT',
            output: 'Retain this rotation checkpoint',
          }),
        );
      } finally {
        store.close();
      }
    });
    await ui.bringToFront();
    await ui.click('#refresh');
    await ui.waitForFunction(
      () =>
        !document.querySelector('#rotation-form').hidden &&
        document.querySelector('main').getAttribute('aria-busy') === 'false',
    );
    await ui.click('#find-rotation-chats');
    await ui.waitForFunction(() =>
      document.querySelector('#rotation-hint').textContent.includes('Найдено'),
    );
    const options = await ui.evaluate(() =>
      Array.from(document.querySelectorAll('#rotation-chats option'), (item) => item.value),
    );
    assert.deepEqual(options, [replacementUrl]);
    await ui.click('#rotation-membership');
    await ui.$eval(
      '#replacement-chat',
      (field, url) => {
        field.value = url;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      },
      replacementUrl,
    );
    assert.equal(await ui.$eval('#rotation-membership', (field) => field.checked), false);
    await ui.click('#rotation-membership');
    await ui.click('#rotation-form button[type="submit"]');
    await ui.waitForFunction(
      () =>
        !document.querySelector('#handoff-form').hidden &&
        document.querySelector('main').getAttribute('aria-busy') === 'false',
    );
    const rotated = await ui.evaluate(async () => {
      const store = await openOrchestratorStore();
      try {
        const [project] = await store.projects();
        const task = await store.task('draft-e2e-task');
        const queued = await store.task('rotation-queued');
        return {
          state: task.state,
          queued: queued.state,
          agent: task.agentId,
          previous: task.sessionHistory[0].chatUrl,
          checkpoint: task.artifacts.at(-1).output,
          taskChat: task.config.workflow.find((node) => node.id === 'manager').chatUrl,
          projectChat: project.workflow.find((node) => node.id === 'manager').chatUrl,
          queuedChat: queued.config.workflow.find((node) => node.id === 'manager').chatUrl,
        };
      } finally {
        store.close();
      }
    });
    assert.equal(rotated.state, 'running');
    assert.equal(rotated.queued, 'queued');
    assert.equal(rotated.agent, 'manager');
    assert.equal(rotated.previous, chatUrl);
    assert.equal(rotated.checkpoint, 'Retain this rotation checkpoint');
    assert.equal(rotated.taskChat, replacementUrl);
    assert.equal(rotated.projectChat, replacementUrl);
    assert.equal(rotated.queuedChat, replacementUrl);
    assert.ok(
      (await ui.$eval('#prepared-prompt', (field) => field.value)).includes(rotated.checkpoint),
    );
    console.log('ORCHESTRATOR_ROTATION_UI ' + JSON.stringify({ options, ...rotated }));

    const handoffs = [
      ['manager', 'COMPLETE', 'Manager acceptance criteria'],
      ['planner', 'COMPLETE', 'Planner implementation plan'],
      ['developer', 'COMPLETE', 'Developer first revision', { revision: 'first-revision' }],
      ['reviewer', 'CHANGES_REQUIRED', 'Reviewer requires missing regression test'],
      ['developer', 'COMPLETE', 'Developer corrected revision', { revision: 'fixed-revision' }],
      ['reviewer', 'APPROVED', 'Reviewer approves corrected SHA', { revision: 'fixed-revision' }],
      ['release', 'RELEASED', 'Release agent reports publication', { revision: 'fixed-revision' }],
    ];
    let step = 2;
    let previousOutput = rotated.checkpoint;
    for (const [agentId, status, output, extra] of handoffs) {
      const currentPrompt = await ui.$eval('#prepared-prompt', (field) => field.value);
      assert.ok(currentPrompt.includes(previousOutput), 'Missing previous role handoff');
      assert.ok(currentPrompt.includes('"agentId":"' + agentId + '"'));
      const envelope = JSON.stringify({
        version: 1,
        taskId: 'draft-e2e-task',
        step,
        agentId,
        status,
        output,
        ...extra,
      });
      await ui.$eval(
        '#handoff-result',
        (field, value) => (field.value = value),
        envelope,
      );
      await ui.click('#handoff-form button[type="submit"]');
      step++;
      await ui.waitForFunction(
        (expected) =>
          document.querySelector('#task-state').textContent.endsWith('Шаг ' + expected) &&
          document.querySelector('main').getAttribute('aria-busy') === 'false',
        { timeout: 10000 },
        step,
      );
      previousOutput = output;
    }
    assert.equal(await ui.$eval('#verification-form', (form) => form.hidden), false);
    const beforeVerification = await ui.evaluate(async () => {
      const store = await openOrchestratorStore();
      try {
        const task = await store.task('draft-e2e-task');
        const queued = await store.task('rotation-queued');
        return { state: task.state, queued: queued.state, revision: task.approvedRevision };
      } finally {
        store.close();
      }
    });
    assert.deepEqual(beforeVerification, {
      state: 'awaiting_verification',
      queued: 'queued',
      revision: 'fixed-revision',
    });
    await ui.type('#release-evidence', 'Fixture-only manual release evidence');
    await ui.click('#verify-release');
    await ui.waitForFunction(
      () =>
        document.querySelector('#original-task').textContent === 'Queued follow-up' &&
        document.querySelector('main').getAttribute('aria-busy') === 'false',
      { timeout: 10000 },
    );
    const lifecycle = await ui.evaluate(async () => {
      const store = await openOrchestratorStore();
      try {
        const task = await store.task('draft-e2e-task');
        const queued = await store.task('rotation-queued');
        return {
          state: task.state,
          reviews: task.reviews,
          revision: task.approvedRevision,
          evidence: task.verification.evidence,
          statuses: task.artifacts.map((artifact) => artifact.status),
          next: queued.state,
          nextAgent: queued.agentId,
          nextArtifacts: queued.artifacts.length,
        };
      } finally {
        store.close();
      }
    });
    assert.equal(lifecycle.state, 'completed');
    assert.equal(lifecycle.reviews, 1);
    assert.equal(lifecycle.revision, 'fixed-revision');
    assert.equal(lifecycle.evidence, 'Fixture-only manual release evidence');
    assert.deepEqual(lifecycle.statuses, ['CONTEXT_LIMIT', ...handoffs.map((item) => item[1])]);
    assert.equal(lifecycle.next, 'running');
    assert.equal(lifecycle.nextAgent, 'manager');
    assert.equal(lifecycle.nextArtifacts, 0);
    console.log('ORCHESTRATOR_LIFECYCLE_UI ' + JSON.stringify(lifecycle));
  } finally {
    if (browser) await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
};
