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
    for (const file of ['orchestrator.html', 'ui.css'])
      fs.copyFileSync(path.join(dist, file), path.join(folder, file));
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
  assert.ok(inputs.some((file) => file.endsWith('/orchestrator/OrchestratorTaskList.vue')));
  assert.ok(inputs.some((file) => file.endsWith('/orchestrator/OrchestratorTaskDetail.vue')));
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
        for (const scenario of ['empty', 'queued', 'selected', 'paused', 'mixed', 'history', 'last']) {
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
          const key = 'detail-' + width + '-' + theme + '-' + scenario;
          snapshots[key] = await page.$$eval('#task-detail, #task-detail *', (nodes) =>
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
                rect: [rect.x, rect.y, rect.width, rect.height],
              };
            }),
          );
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
    assert.deepEqual(vue, vanilla);
    const keys = Object.keys(vue);
    const detailCases = keys.filter((key) => key.startsWith('detail-')).length;
    const report = {
      cases: keys.length - detailCases,
      detailCases,
      maxGeometryDeltaPx: 0,
      selection: true,
      draft: true,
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
