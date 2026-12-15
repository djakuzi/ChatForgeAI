/* global document, getComputedStyle, window */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const puppeteer = require('puppeteer');
const { buildBrowserEntries } = require('../../scripts/module-bundler.cjs');
const { buildVuePage } = require('../../scripts/vue-page-bundler.cjs');

const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'artifacts/vue-orchestrator-probe');
const dist = path.join(root, 'dist');

async function prepare() {
  process.env.NODE_ENV = 'production';
  fs.rmSync(output, { recursive: true, force: true });
  const original = new Map(
    ['orchestrator.html', 'orchestrator.js', 'ui.css'].map((file) => [
      file,
      fs.readFileSync(path.join(dist, file)),
    ]),
  );
  for (const kind of ['vanilla', 'vue']) {
    const folder = path.join(output, kind);
    fs.mkdirSync(folder, { recursive: true });
    const html =
      kind === 'vanilla'
        ? path.join(root, 'tests/browser/orchestrator-vanilla.html')
        : path.join(dist, 'orchestrator.html');
    fs.copyFileSync(html, path.join(folder, 'orchestrator.html'));
    fs.copyFileSync(path.join(dist, 'ui.css'), path.join(folder, 'ui.css'));
    fs.cpSync(path.join(dist, 'icons'), path.join(folder, 'icons'), { recursive: true });
  }
  buildBrowserEntries(
    { orchestrator: 'prototypes/vue/orchestrator/vanilla-entry.ts' },
    path.join(output, 'vanilla'),
  );
  const { build } = await import('vite');
  const { default: vue } = await import('@vitejs/plugin-vue');
  const result = await buildVuePage({
    build,
    vue,
    root,
    entry: 'prototypes/vue/orchestrator/index.ts',
    name: 'orchestrator',
  });
  const inputs = result.inputs.map((file) => file.split(path.sep).join('/'));
  assert.ok(inputs.some((file) => file.endsWith('/orchestrator/ui/OrchestratorTaskList.vue')));
  assert.ok(inputs.some((file) => file.endsWith('/orchestrator/ui/OrchestratorTaskDetail.vue')));
  assert.ok(inputs.some((file) => file.endsWith('/orchestrator/ui/OrchestratorProjectEditor.vue')));
  assert.ok(
    inputs.some((file) => file.endsWith('/orchestrator/ui/OrchestratorArtifactOptions.vue')),
  );
  for (const file of inputs)
    assert.doesNotMatch(
      file,
      /\/src\/(?:app\/setup\/worker\/|core\/platform\/storage\/vault\/|core\/integrations\/chatgpt\/)/,
    );
  fs.writeFileSync(path.join(output, 'vue/orchestrator.js'), result.code);
  for (const [file, content] of original)
    assert.deepEqual(fs.readFileSync(path.join(dist, file)), content, file);
}

async function capture(browser, kind) {
  const page = await browser.newPage();
  const snapshots = {};
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  try {
    await page.goto(pathToFileURL(path.join(output, kind, 'orchestrator.html')).href);
    await page.waitForSelector('#task-list .orchestrator-task');
    for (const width of [320, 800, 1280]) {
      await page.setViewport({ width, height: 900 });
      for (const theme of ['light', 'dark']) {
        await page.emulateMediaFeatures([
          { name: 'prefers-color-scheme', value: theme },
          { name: 'prefers-reduced-motion', value: 'reduce' },
        ]);
        for (const scenario of [
          'empty',
          'queued',
          'selected',
          'paused',
          'mixed',
          'history',
          'last',
        ]) {
          const selectedPage = await page.evaluate(
            (value) => window.renderOrchestratorFixture(value),
            scenario,
          );
          assert.equal(selectedPage, scenario === 'last' ? 1 : 0);
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) => window.requestAnimationFrame(resolve));
          });
          const key = width + '-' + theme + '-' + scenario;
          snapshots[key] = await page.$$eval(
            '#project-title, #queue-summary, #start-next, #page-number, #prev-page, #next-page, #edit-project, #delete-project, #task-list > *, #task-list > * > *',
            (nodes) =>
              nodes.map((node) => {
                const style = getComputedStyle(node);
                const rect = node.getBoundingClientRect();
                return {
                  tag: node.tagName,
                  id: node.id,
                  className: node.className,
                  text: node.textContent.trim().replace(/\s+/g, ' '),
                  pressed: node.getAttribute('aria-pressed'),
                  type: node.getAttribute('type'),
                  disabled: node.disabled ?? null,
                  style: [style.display, style.color, style.backgroundColor, style.fontSize],
                  rect: [rect.x, rect.y, rect.width, rect.height],
                };
              }),
          );
        }
      }
    }
    await page.evaluate(() => window.renderOrchestratorFixture('queued'));
    await page.waitForFunction(() => document.querySelectorAll('#task-list button').length === 2);
    await page.$$eval('#task-list button', (nodes) => nodes.forEach((node) => node.click()));
    assert.deepEqual(await page.evaluate(() => window.orchestratorFixtureEvents()), ['q1', 'q2']);
    for (const width of [320, 800, 1280]) {
      await page.setViewport({ width, height: 900 });
      for (const theme of ['light', 'dark']) {
        await page.emulateMediaFeatures([
          { name: 'prefers-color-scheme', value: theme },
          { name: 'prefers-reduced-motion', value: 'reduce' },
        ]);
        for (const scenario of [
          'queued',
          'running',
          'auto',
          'claimed',
          'preflight',
          'blocked',
          'rotation',
          'verification',
          'completed',
          'failed',
        ]) {
          await page.evaluate((value) => window.renderOrchestratorDetail(value), scenario);
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) => window.requestAnimationFrame(resolve));
          });
          // Closed details can retain stale layout boxes for unpainted descendants.
          // Compare their content and visibility when closed, and exact geometry when open.
          for (const mode of ['closed', 'open']) {
            await page.evaluate((open) => {
              const original = document.querySelector('.orchestrator-original');
              const recovery = document.querySelector('#recovery-panel');
              original.open = open;
              recovery.open = open && !recovery.hidden;
            }, mode === 'open');
            await page.evaluate(
              () => new Promise((resolve) => window.requestAnimationFrame(resolve)),
            );
            const key = 'detail-' + width + '-' + theme + '-' + scenario + '-' + mode;
            snapshots[key] = await page.$$eval('#task-detail, #task-detail *', (nodes) =>
              nodes.map((node) => {
                const style = getComputedStyle(node);
                const visible = node.checkVisibility();
                const rect = visible ? node.getBoundingClientRect() : null;
                return {
                  tag: node.tagName,
                  id: node.id,
                  className: node.className,
                  text: [...node.childNodes]
                    .filter((child) => child.nodeType === 3)
                    .map((child) => child.textContent.trim().replace(/\s+/g, ' '))
                    .filter(Boolean)
                    .join(' '),
                  active: node.getAttribute('data-active'),
                  role: node.getAttribute('role'),
                  type: node.getAttribute('type'),
                  hidden: node.hidden,
                  disabled: node.disabled ?? null,
                  required: node.required ?? null,
                  readOnly: node.readOnly ?? null,
                  open: node.open ?? null,
                  checked: node.checked ?? null,
                  value: node.value ?? null,
                  style: [style.display, style.color, style.backgroundColor, style.fontSize],
                  visible,
                  rect: rect ? [rect.x, rect.y, rect.width, rect.height] : null,
                };
              }),
            );
          }
        }
      }
    }
    await page.evaluate(() => window.renderOrchestratorDetail('running'));
    await page.$eval('#handoff-result', (node) => (node.value = 'draft'));
    await page.$eval('.orchestrator-original', (node) => (node.open = true));
    await page.evaluate(() => window.renderOrchestratorDetail('running'));
    assert.equal(await page.$eval('#handoff-result', (node) => node.value), 'draft');
    assert.equal(await page.$eval('.orchestrator-original', (node) => node.open), true);
    await page.evaluate(() => window.renderOrchestratorDetail('next'));
    assert.equal(await page.$eval('#handoff-result', (node) => node.value), '');
    for (const width of [320, 800, 1280]) {
      await page.setViewport({ width, height: 900 });
      for (const theme of ['light', 'dark']) {
        await page.emulateMediaFeatures([
          { name: 'prefers-color-scheme', value: theme },
          { name: 'prefers-reduced-motion', value: 'reduce' },
        ]);
        for (const scenario of ['queued', 'completed', 'artifact-many', 'artifact-next']) {
          await page.evaluate((value) => window.renderOrchestratorDetail(value), scenario);
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) => window.requestAnimationFrame(resolve));
          });
          const key = 'artifact-' + width + '-' + theme + '-' + scenario;
          snapshots[key] = await page.$$eval('#artifacts, #artifacts *', (nodes) =>
            nodes.map((node) => {
              const style = getComputedStyle(node);
              const rect = node.getBoundingClientRect();
              return {
                tag: node.tagName,
                id: node.id,
                text: [...node.childNodes]
                  .filter((child) => child.nodeType === 3)
                  .map((child) => child.textContent.trim().replace(/\s+/g, ' '))
                  .filter(Boolean)
                  .join(' '),
                hidden: node.hidden,
                disabled: node.disabled ?? null,
                selected: node.selected ?? null,
                readOnly: node.readOnly ?? null,
                value: node.value ?? null,
                style: [style.display, style.color, style.backgroundColor, style.fontSize],
                rect: [rect.x, rect.y, rect.width, rect.height],
              };
            }),
          );
        }
      }
    }
    await page.evaluate(() => window.renderOrchestratorDetail('queued'));
    assert.equal(await page.$eval('#copy-artifact', (node) => node.disabled), true);
    await page.evaluate(() => window.renderOrchestratorDetail('artifact-many'));
    assert.equal(await page.$eval('#artifact-select', (node) => node.value), '1');
    assert.equal(await page.$eval('#artifact-output', (node) => node.value), 'Второй результат');
    await page.$eval('#artifact-select', (node) => {
      node.value = '0';
      node.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.evaluate(() => window.renderOrchestratorDetail('artifact-many'));
    assert.equal(await page.$eval('#artifact-select', (node) => node.value), '0');
    assert.equal(await page.$eval('#artifact-output', (node) => node.value), 'Первый результат');
    await page.evaluate(() => window.renderOrchestratorDetail('artifact-next'));
    assert.equal(await page.$eval('#artifact-select', (node) => node.value), '1');
    assert.equal(await page.$eval('#copy-artifact', (node) => node.disabled), false);
    await page.evaluate(() => window.renderOrchestratorDetail('artifact-shrink'));
    assert.equal(await page.$eval('#artifact-select', (node) => node.value), '');
    assert.equal(await page.$eval('#artifact-output', (node) => node.value), 'Первый результат');
    for (const width of [320, 800, 1280]) {
      await page.setViewport({ width, height: 900 });
      for (const theme of ['light', 'dark']) {
        await page.emulateMediaFeatures([
          { name: 'prefers-color-scheme', value: theme },
          { name: 'prefers-reduced-motion', value: 'reduce' },
        ]);
        for (const scenario of ['new', 'existing', 'assigned']) {
          await page.evaluate((value) => window.renderOrchestratorEditor(value), scenario);
          assert.equal(
            await page.evaluate(() => window.orchestratorEditorValid()),
            scenario === 'assigned',
          );
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) => window.requestAnimationFrame(resolve));
          });
          const key = 'editor-' + width + '-' + theme + '-' + scenario;
          snapshots[key] = await page.$$eval('#project-editor *', (nodes) =>
            nodes.map((node) => {
              const style = getComputedStyle(node);
              const rect = node.getBoundingClientRect();
              return {
                tag: node.tagName,
                id: node.id,
                className: node.className,
                text: [...node.childNodes]
                  .filter((child) => child.nodeType === 3)
                  .map((child) => child.textContent.trim().replace(/\s+/g, ' '))
                  .filter(Boolean)
                  .join(' '),
                type: node.getAttribute('type'),
                min: node.getAttribute('min'),
                max: node.getAttribute('max'),
                maxLength: node.maxLength ?? null,
                agent: node.getAttribute('data-agent-id'),
                disabled: node.disabled ?? null,
                required: node.required ?? null,
                checked: node.checked ?? null,
                open: node.open ?? null,
                value: node.value ?? null,
                valid: node.validity?.valid ?? null,
                style: [style.display, style.color, style.backgroundColor, style.fontSize],
                rect: [rect.x, rect.y, rect.width, rect.height],
              };
            }),
          );
        }
      }
    }
    await page.evaluate(() => window.renderOrchestratorEditor('assigned'));
    await page.$eval('#project-name', (node) => (node.value = 'Updated project'));
    await page.$eval('[data-agent-id="developer"]', (node) => (node.open = true));
    await page.$eval('[data-agent-id="developer"] input', (node) => {
      node.value = 'Implementation';
      node.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.$eval('[data-agent-id="developer"] .manager-actions button', (node) => node.click());
    const draft = await page.evaluate(() => window.orchestratorEditorDraft());
    assert.equal(draft.id, 'p');
    assert.equal(draft.version, 7);
    assert.equal(draft.payload.name, 'Updated project');
    assert.equal(draft.payload.workflow[1].id, 'developer');
    assert.equal(draft.payload.workflow[1].name, 'Implementation');
    assert.equal(draft.payload.confirmedMembership, true);
    assert.deepEqual(draft.payload.githubWorkflows, ['verify.yml', 'release.yml']);
    assert.equal(await page.$eval('[data-agent-id="developer"]', (node) => node.open), true);
    await page.$eval('#add-agent', (node) => node.click());
    assert.equal(await page.$$eval('.orchestrator-agent', (nodes) => nodes.length), 6);
    await page.$eval('.orchestrator-agent:last-child .manager-actions button:last-child', (node) =>
      node.click(),
    );
    assert.equal(await page.$$eval('.orchestrator-agent', (nodes) => nodes.length), 5);
    assert.equal(await page.evaluate(() => window.orchestratorEditorValid()), true);
    await page.evaluate(() => window.cancelOrchestratorEditor());
    assert.equal(await page.$eval('#project-editor', (node) => node.hidden), true);
    assert.deepEqual(errors, []);
    return snapshots;
  } finally {
    await page.close();
  }
}

async function main() {
  await prepare();
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const vanilla = await capture(browser, 'vanilla');
    const vue = await capture(browser, 'vue');
    fs.writeFileSync(
      path.join(output, 'snapshots.json'),
      JSON.stringify({ vanilla, vue }, null, 2),
    );
    assert.deepEqual(Object.keys(vue), Object.keys(vanilla), 'Scenario keys');
    for (const [key, expected] of Object.entries(vanilla)) {
      const actual = vue[key];
      assert.equal(actual.length, expected.length, key + ' node count');
      for (let index = 0; index < expected.length; index++)
        assert.deepEqual(actual[index], expected[index], key + ' node ' + index);
    }
    const keys = Object.keys(vue);
    const detailCases = keys.filter((key) => key.startsWith('detail-')).length;
    const editorCases = keys.filter((key) => key.startsWith('editor-')).length;
    const artifactCases = keys.filter((key) => key.startsWith('artifact-')).length;
    const report = {
      cases: keys.length - detailCases - editorCases - artifactCases,
      detailCases,
      editorCases,
      artifactCases,
      maxGeometryDeltaPx: 0,
      selection: true,
      draft: true,
      editor: true,
      artifactSelection: true,
    };
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
    console.log('VUE_ORCHESTRATOR_TASK_LIST_PARITY ' + JSON.stringify(report));
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
