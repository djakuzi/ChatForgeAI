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
      await ui.$eval('#handoff-result', (field, value) => (field.value = value), envelope);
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

    // Run the automatic handoff against isolated browser fixtures, not a live service.
    const autoSteps = [
      ['manager', 'COMPLETE'],
      ['planner', 'COMPLETE'],
      ['developer', 'IN_PROGRESS'],
      ['developer', 'COMPLETE', 'first-revision'],
      ['reviewer', 'CHANGES_REQUIRED'],
      ['developer', 'COMPLETE', 'fixed-revision'],
      ['reviewer', 'APPROVED', 'fixed-revision'],
      ['release', 'RELEASED', 'fixed-revision'],
    ];
    const autoChats = [];
    for (const agent of ['manager', 'planner', 'developer', 'reviewer', 'release']) {
      const fixture = await browser.newPage();
      const id = 'auto-e2e-' + agent;
      const url = 'https://chatgpt.com/c/' + id;
      await fixture.setRequestInterception(true);
      fixture.on('request', (request) => {
        if (request.url() === url && request.isNavigationRequest())
          return request.respond({
            status: 200,
            contentType: 'text/html',
            body:
              '<!doctype html><section data-chatgpt-conversation-selection-target="' +
              id +
              '"><article data-turn-key="old" data-talvt-turn-state="complete">Old turn</article></section>' +
              '<div data-map-composer-conversation="' +
              id +
              '"><form data-chatgpt-composer><div data-composer-markdown contenteditable="true" style="min-height:80px"></div><button type="submit">Send</button></form></div>',
          });
        return request.abort();
      });
      fixture.on('pageerror', (error) => console.error(id + ': ' + error.message));
      await fixture.goto(url);
      await fixture.evaluate(
        (steps, role) => {
          const form = document.querySelector('form');
          const editor = document.querySelector('[data-composer-markdown]');
          const thread = document.querySelector('[data-chatgpt-conversation-selection-target]');
          document.body.dataset.submits = '0';
          // Reproduce a paragraph-based rich editor, where innerText inserts
          // extra visual newlines between paragraphs.
          const send = form.querySelector('button[type="submit"]');
          let normalizeTimer;
          editor.addEventListener('input', () => {
            // execCommand emits multiple input events during a multiline insert.
            // Normalize only after the native edit has completed.
            send.disabled = true;
            clearTimeout(normalizeTimer);
            normalizeTimer = setTimeout(() => {
              const lines = editor.innerText.split('\n');
              editor.replaceChildren(
                ...lines.map((line) => {
                  const paragraph = document.createElement('p');
                  if (line) paragraph.textContent = line;
                  else paragraph.append(document.createElement('br'));
                  return paragraph;
                }),
              );
              send.disabled = false;
            }, 50);
          });
          form.addEventListener('submit', (event) => {
            event.preventDefault();
            const prompt = Array.from(editor.children, (node) => node.textContent).join('\n');
            const envelope = JSON.parse(
              prompt.split('\n').find((line) => line.startsWith('{"version":1,')),
            );
            const expected = steps[envelope.step - 1];
            if (expected?.[0] !== role) throw Error('Wrong agent dispatch');
            if (envelope.step > 1 && !prompt.includes('Fixture output ' + (envelope.step - 1)))
              throw Error('Missing handoff context');
            if (envelope.step > 1) {
              const context = JSON.parse(prompt.split('Context (JSON):\n')[1]);
              const manager = context.artifacts.find((item) => item.agentId === 'manager');
              if (!manager || manager.truncated || manager.output.length !== 24927)
                throw Error('Manager specification lost during handoff');
            }
            document.body.dataset.submits = String(Number(document.body.dataset.submits) + 1);
            editor.textContent = '';
            const turn = document.createElement('article');
            turn.dataset.turnKey = 'step-' + envelope.step;
            turn.setAttribute('data-talvt-turn-state', 'in_progress');
            thread.append(turn);
            setTimeout(() => {
              const body = document.createElement('div');
              body.setAttribute('data-final-response', '');
              body.setAttribute('data-response-body', '');
              const pre = document.createElement('pre');
              const code = document.createElement('code');
              code.textContent = JSON.stringify({
                ...envelope,
                status: expected[1],
                output:
                  envelope.step === 1
                    ? 'Fixture output 1\n' + 'x'.repeat(24910)
                    : 'Fixture output ' + envelope.step,
                ...(expected[2] ? { revision: expected[2] } : {}),
              });
              pre.append(code);
              body.append(pre);
              turn.append(body);
              turn.setAttribute('data-talvt-turn-state', 'complete');
            }, 200);
          });
        },
        autoSteps,
        agent,
      );
      autoChats.push(fixture);
    }
    await ui.evaluate(async () => {
      const store = await openOrchestratorStore();
      try {
        const project = await store.saveProject({
          id: 'auto-e2e',
          name: 'Automatic transport fixture',
          projectRoute: '/g/auto-e2e',
          context: 'Fixture only',
          confirmedMembership: true,
          workflow: orchestratorDefaultWorkflow().map((node) => ({
            ...node,
            chatUrl: 'https://chatgpt.com/c/auto-e2e-' + node.id,
          })),
        });
        await store.enqueue(project.id, 'auto-e2e-task', 'Run the automatic chain');
      } finally {
        store.close();
      }
    });
    await ui.bringToFront();
    await ui.click('#refresh');
    // Refresh populates project options before completing its asynchronous task load.
    // The change handler rejects actions while busy; wait for the full refresh first.
    await ui.waitForFunction(
      () =>
        document.querySelector('main').getAttribute('aria-busy') === 'false' &&
        !document.querySelector('#project-select').disabled &&
        Array.from(document.querySelectorAll('#project-select option')).some(
          (option) => option.value === 'auto-e2e',
        ),
    );
    await ui.select('#project-select', 'auto-e2e');
    try {
      await ui.waitForFunction(
        () =>
          document.querySelector('#original-task').textContent === 'Run the automatic chain' &&
          document.querySelector('main').getAttribute('aria-busy') === 'false',
      );
    } catch (error) {
      const observed = await ui.evaluate(() => ({
        busy: document.querySelector('main').getAttribute('aria-busy'),
        expectedProject: document.querySelector('#project-select').value === 'auto-e2e',
        expectedTask:
          document.querySelector('#original-task').textContent === 'Run the automatic chain',
        privacyAccess: document.documentElement.dataset.privacyAccess,
        notice: document.querySelector('#notice').textContent,
      }));
      console.error('ORCHESTRATOR_PROJECT_SELECTION_FAILURE ' + JSON.stringify(observed));
      throw error;
    }
    ui.on('dialog', (dialog) => dialog.accept());
    await ui.click('#auto-run');
    try {
      await ui.waitForFunction(
        () => document.querySelector('main').getAttribute('aria-busy') === 'false',
        { timeout: 90000, polling: 300 },
      );
    } catch (error) {
      const uiState = await ui.evaluate(() => ({
        busy: document.querySelector('main')?.getAttribute('aria-busy'),
        notice: document.querySelector('#notice')?.textContent,
        task: document.querySelector('#original-task')?.textContent,
        project: document.querySelector('#project-select')?.value,
      }));
      const taskState = await ui.evaluate(async () => {
        const store = await openOrchestratorStore();
        try {
          const task = await store.task('auto-e2e-task');
          return (
            task && {
              state: task.state,
              step: task.step,
              agentId: task.agentId,
              artifacts: task.artifacts.map((item) => ({
                agentId: item.agentId,
                status: item.status,
              })),
              autoTurn: task.autoTurn,
            }
          );
        } finally {
          store.close();
        }
      });
      const submits = await Promise.all(
        autoChats.map((fixture) => fixture.evaluate(() => Number(document.body.dataset.submits))),
      );
      console.error(
        'ORCHESTRATOR_AUTO_TRANSPORT_TIMEOUT ' + JSON.stringify({ uiState, taskState, submits }),
      );
      throw error;
    }
    const automaticError = await ui.$eval('#notice', (notice) => notice.textContent);
    assert.equal(
      await ui.$eval('#verification-form', (form) => form.hidden),
      false,
      automaticError,
    );
    const automatic = await ui.evaluate(async () => {
      const store = await openOrchestratorStore();
      try {
        const task = await store.task('auto-e2e-task');
        return {
          state: task.state,
          step: task.step,
          reviews: task.reviews,
          revision: task.approvedRevision,
          statuses: task.artifacts.map((artifact) => artifact.status),
          active: task.autoTurn.active,
          managerLength: task.artifacts[0].output.length,
        };
      } finally {
        store.close();
      }
    });
    assert.equal(automatic.state, 'awaiting_verification');
    assert.equal(automatic.step, 9);
    assert.equal(automatic.reviews, 1);
    assert.equal(automatic.revision, 'fixed-revision');
    assert.equal(automatic.active, false);
    assert.equal(automatic.managerLength, 24927);
    assert.deepEqual(
      automatic.statuses,
      autoSteps.map((step) => step[1]),
    );
    const counts = await Promise.all(
      autoChats.map((fixture) => fixture.evaluate(() => Number(document.body.dataset.submits))),
    );
    assert.deepEqual(counts, [1, 1, 3, 2, 1]);
    console.log('ORCHESTRATOR_AUTO_TRANSPORT ' + JSON.stringify({ automatic, counts }));
  } finally {
    if (browser) await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
};
