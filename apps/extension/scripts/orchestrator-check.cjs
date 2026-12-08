/* global document, chrome, openOrchestratorStore, innerWidth, Event */
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = async function checkOrchestrator(browser, origin, output) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.goto(origin + '/orchestrator.html');
    await page.waitForFunction(() => !document.querySelector('#new-project').disabled);
    await page.click('#new-project');
    await page.waitForFunction(() => !document.querySelector('#project-editor').hidden);
    await page.type('#project-name', 'Orchestrator fixture');
    await page.type('#project-route', '/g/fixture');
    await page.type('#project-context', 'Fixture instructions and AGENTS.md');
    await page.evaluate(() => {
      for (const [index, input] of document.querySelectorAll('[data-chat-url]').entries()) {
        input.value = 'https://chatgpt.com/g/fixture/c/' + index;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await page.click('#membership');
    await page.click('#project-form button[type="submit"]');
    await page.waitForFunction(
      () => document.querySelector('#project-title').textContent === 'Orchestrator fixture',
    );
    await page.type('#task-prompt', 'First task');
    await page.click('#task-form button[type="submit"]');
    await page.waitForFunction(() =>
      document.querySelector('#task-state').textContent.includes('Manager'),
    );
    await page.waitForFunction(
      () => document.querySelector('main').getAttribute('aria-busy') === 'false',
    );
    await page.type('#task-prompt', 'Second task');
    await page.click('#task-form button[type="submit"]');
    await page.waitForFunction(() => document.querySelectorAll('#task-list button').length === 2);
    await page.waitForFunction(
      () => document.querySelector('main').getAttribute('aria-busy') === 'false',
    );
    await page.click('#task-list button');
    await page.waitForFunction(() =>
      document.querySelector('#task-state').textContent.includes('Manager'),
    );

    const envelope = await page.evaluate(async () => {
      const store = await openOrchestratorStore();
      try {
        const [project] = await store.projects();
        const [first] = await store.tasks(project.id);
        const task = await store.task(first.id);
        return JSON.stringify({
          version: 1,
          taskId: task.id,
          step: task.step,
          agentId: task.agentId,
          status: 'COMPLETE',
          output: 'Manager acceptance criteria',
        });
      } finally {
        store.close();
      }
    });
    await page.type('#handoff-result', envelope);
    await page.click('#handoff-form button[type="submit"]');
    await page.waitForFunction(() =>
      document.querySelector('#task-state').textContent.includes('Planner'),
    );
    const concurrency = await page.evaluate(async () => {
      const firstStore = await openOrchestratorStore();
      const secondStore = await openOrchestratorStore();
      try {
        const [project] = await firstStore.projects();
        const [first] = await firstStore.tasks(project.id);
        const task = await firstStore.task(first.id);
        const raw = JSON.stringify({
          version: 1,
          taskId: task.id,
          step: task.step,
          agentId: task.agentId,
          status: 'COMPLETE',
          output: 'Planner architecture',
        });
        const results = await Promise.allSettled([
          firstStore.accept(task.id, raw),
          secondStore.accept(task.id, raw),
        ]);
        const next = await firstStore.task(task.id);
        return {
          accepted: results.filter((result) => result.status === 'fulfilled').length,
          agent: next.agentId,
          artifacts: next.artifacts.length,
        };
      } finally {
        firstStore.close();
        secondStore.close();
      }
    });
    assert.equal(concurrency.accepted, 1, 'Duplicate acceptance');
    assert.equal(concurrency.agent, 'developer');
    assert.equal(concurrency.artifacts, 2);

    await page.reload();
    await page.waitForFunction(() =>
      document.querySelector('#task-state').textContent.includes('Developer'),
    );
    const recovered = await page.evaluate(async () => {
      const store = await openOrchestratorStore();
      try {
        const [project] = await store.projects();
        const [first, second] = await store.tasks(project.id);
        let task = await store.task(first.id);
        function advance(status, extra = {}) {
          return store.accept(
            task.id,
            JSON.stringify({
              version: 1,
              taskId: task.id,
              step: task.step,
              agentId: task.agentId,
              status,
              output: 'Fixture evidence',
              ...extra,
            }),
          );
        }
        task = await advance('CONTEXT_LIMIT');
        task = await store.replaceSession(
          task.id,
          task.step,
          'https://chatgpt.com/g/fixture/c/new-developer',
          true,
        );
        const [updatedProject] = await store.projects();
        const queued = await store.task(second.id);
        const projectChat = updatedProject.workflow.find((node) => node.id === 'developer').chatUrl;
        const queuedChat = queued.config.workflow.find((node) => node.id === 'developer').chatUrl;
        task = await advance('COMPLETE', { revision: 'fixture-revision' });
        task = await advance('APPROVED', { revision: 'fixture-revision' });
        task = await advance('RELEASED', { revision: 'fixture-revision' });
        const awaiting = task.state;
        const nextBefore = (await store.task(second.id)).state;
        task = await store.verify(task.id, task.step, 'Fixture manual verification');
        return {
          awaiting,
          nextBefore,
          final: task.state,
          nextAfter: (await store.task(second.id)).state,
          projectChat,
          queuedChat,
          history: task.sessionHistory.length,
          artifacts: task.artifacts.length,
        };
      } finally {
        store.close();
      }
    });
    assert.equal(recovered.awaiting, 'awaiting_verification');
    assert.equal(recovered.nextBefore, 'queued');
    assert.equal(recovered.final, 'completed');
    assert.equal(recovered.nextAfter, 'running');
    assert.equal(recovered.history, 1);
    assert.equal(recovered.artifacts, 6);
    assert.equal(recovered.projectChat, 'https://chatgpt.com/g/fixture/c/new-developer');
    assert.equal(recovered.queuedChat, recovered.projectChat);
    await page.reload();
    await page.waitForFunction(() =>
      document.querySelector('#task-state').textContent.includes('Manager'),
    );

    for (const theme of ['light', 'dark']) {
      await page.evaluate(async (theme) => {
        await chrome.storage.local.set({ settings: { theme } });
      }, theme);
      await page.waitForFunction(
        (theme) => document.documentElement.dataset.theme === theme,
        {},
        theme,
      );
      const geometry = await page.evaluate(() => ({
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
      }));
      assert.ok(geometry.scroll <= geometry.width + 1, 'Orchestrator horizontally overflows');
      await page.screenshot({ path: path.join(output, 'orchestrator-' + theme + '.png') });
    }
    assert.deepEqual(errors, [], 'Orchestrator page errors');
    console.log('ORCHESTRATOR_BROWSER ' + JSON.stringify({ concurrency, recovered }));
  } finally {
    await page.close();
  }
};
