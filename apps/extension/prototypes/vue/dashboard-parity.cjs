/* global document, getComputedStyle, window */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const puppeteer = require('puppeteer');
const { buildBrowserEntries } = require('../../scripts/module-bundler.cjs');
const { buildVuePage } = require('../../scripts/vue-page-bundler.cjs');
const { dashboardSources } = require('../../scripts/module-graph-check.cjs');

const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'artifacts/vue-dashboard-probe');
const dist = path.join(root, 'dist');

async function prepare() {
  process.env.NODE_ENV = 'production';
  fs.rmSync(output, { recursive: true, force: true });
  const original = new Map(
    ['dashboard.html', 'dashboard.js', 'ui.css'].map((file) => [
      file,
      fs.readFileSync(path.join(dist, file)),
    ]),
  );
  for (const kind of ['vanilla', 'vue']) {
    const folder = path.join(output, kind);
    fs.mkdirSync(folder, { recursive: true });
    fs.copyFileSync(
      kind === 'vanilla'
        ? path.join(root, 'tests/browser/dashboard-vanilla.html')
        : path.join(dist, 'dashboard.html'),
      path.join(folder, 'dashboard.html'),
    );
    fs.copyFileSync(path.join(dist, 'ui.css'), path.join(folder, 'ui.css'));
    fs.cpSync(path.join(dist, 'icons'), path.join(folder, 'icons'), { recursive: true });
  }
  buildBrowserEntries(
    { dashboard: 'prototypes/vue/dashboard/vanilla-entry.ts' },
    path.join(output, 'vanilla'),
  );
  const { build } = await import('vite');
  const { default: vue } = await import('@vitejs/plugin-vue');
  const page = await buildVuePage({
    build,
    vue,
    root,
    entry: 'prototypes/vue/dashboard/index.ts',
    name: 'dashboard',
  });
  const inputs = page.inputs.map((file) => file.split(path.sep).join('/'));
  for (const file of [
    'DashboardEditor.vue',
    'DashboardHistory.vue',
    'DashboardMetrics.vue',
    'DashboardSummary.vue',
    'DashboardToolbar.vue',
    'mount-dashboard.ts',
    'mount-editor.ts',
    'mount-history.ts',
    'mount-summary.ts',
  ])
    assert.ok(
      inputs.some((input) => input.endsWith('/src/app/dashboard/ui/' + file)),
      file,
    );
  for (const file of ['DashboardQueue.vue', 'DashboardLog.vue'])
    assert.ok(
      inputs.some((input) => input.endsWith('/prototypes/vue/dashboard/' + file)),
      file,
    );
  const preview = inputs
    .map((file) => path.relative(root, file).split(path.sep).join('/').split('?')[0])
    .filter((file) => file.startsWith('src/app/dashboard/ui/'));
  assert.deepEqual([...new Set(preview)].sort(), [...dashboardSources].sort());
  for (const file of inputs)
    assert.doesNotMatch(
      file,
      /\/src\/(?:app\/setup\/worker\/|core\/platform\/storage\/vault\/|core\/integrations\/chatgpt\/)/,
    );
  fs.writeFileSync(path.join(output, 'vue/dashboard.js'), page.code);
  for (const [file, content] of original)
    assert.deepEqual(fs.readFileSync(path.join(dist, file)), content, file);
}

async function capture(browser, kind) {
  const page = await browser.newPage();
  const snapshots = {};
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  try {
    await page.goto(pathToFileURL(path.join(output, kind, 'dashboard.html')).href);
    await page.waitForSelector('.chat-card');
    for (const width of [800, 1280]) {
      await page.setViewport({ width, height: 900 });
      for (const theme of ['light', 'dark']) {
        await page.emulateMediaFeatures([
          { name: 'prefers-color-scheme', value: theme },
          { name: 'prefers-reduced-motion', value: 'reduce' },
        ]);
        for (const [name, busy, permission] of [
          ['normal', false, true],
          ['busy', true, true],
          ['denied', false, false],
          ['normal', false, true],
        ]) {
          await page.evaluate(
            (busy, permission) => window.renderDashboardFixture(busy, permission),
            busy,
            permission,
          );
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) => window.requestAnimationFrame(resolve));
          });
          await page.waitForFunction(
            () =>
              document
                .getAnimations()
                .every((animation) => !animation.pending && animation.playState !== 'running'),
            { timeout: 5000 },
          );
          const key = width + '-' + theme + '-' + name;
          const snapshot = await page.$$eval(
            '#chat-list .chat-card, #chat-list .chat-card *',
            (nodes) =>
              nodes.map((node) => {
                const style = getComputedStyle(node);
                const rect = node.getBoundingClientRect();
                return {
                  tag: node.tagName,
                  className: node.className,
                  mode: node.getAttribute('data-mode'),
                  aria: node.getAttribute('aria-label'),
                  type: node.getAttribute('type'),
                  text: [...node.childNodes]
                    .filter((child) => child.nodeType === 3)
                    .map((child) => child.textContent.trim())
                    .filter(Boolean)
                    .join(' '),
                  checked: node.checked ?? null,
                  disabled: node.disabled ?? null,
                  value: node.value ?? null,
                  max: node.max ?? null,
                  style: [style.display, style.color, style.fontSize, style.backgroundColor],
                  rect: [rect.x, rect.y, rect.width, rect.height],
                };
              }),
          );
          if (snapshots[key]) assert.deepEqual(snapshot, snapshots[key], key + ' restored');
          snapshots[key] = snapshot;
          await page.screenshot({
            path: path.join(output, kind + '-' + key + '.png'),
            fullPage: true,
          });
        }
      }
    }
    await page.evaluate(() => window.renderDashboardFixture());
    const ready = '.chat-card[data-mode="ready"]';
    const held = '.chat-card[data-mode="paused"]';
    await page.click(ready + ' input');
    await page.click(ready + ' .button-primary');
    await page.click(ready + ' .chat-footer button:nth-child(3)');
    await page.click(ready + ' .chat-footer button:nth-child(4)');
    await page.click(ready + ' .chat-footer button:nth-child(5)');
    assert.equal(await page.$eval(held + ' .button-primary', (node) => node.disabled), true);
    await page.$eval(held + ' .button-primary', (node) => node.click());
    await page.click('.chat-card[data-mode="running"] .button-primary');
    await page.click('.chat-card[data-mode="queued"] .chat-footer button:nth-child(2)');
    assert.deepEqual(await page.evaluate(() => window.dashboardFixtureEvents()), [
      '1:select:true',
      '1:START',
      '1:EDIT',
      '1:LOG',
      '1:OPEN',
      '4:PAUSE',
      '2:STOP',
    ]);
    // Summary and toolbar are compared independently of the card fixture.
    for (const width of [320, 800, 1280]) {
      await page.setViewport({ width, height: 900 });
      await page.mouse.move(1, 1);
      for (const theme of ['light', 'dark']) {
        await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
        for (const scenario of ['none', 'partial', 'all', 'busy', 'denied', 'held', 'empty']) {
          await page.evaluate((value) => window.renderDashboardSummary(value), scenario);
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) => window.requestAnimationFrame(resolve));
          });
          await page.waitForFunction(
            () =>
              document
                .getAnimations()
                .every((animation) => !animation.pending && animation.playState !== 'running'),
            { timeout: 5000 },
          );
          await page.waitForFunction(() =>
            [...document.querySelectorAll('.manager-toolbar button')].every(
              (button) => !button.matches(':hover'),
            ),
          );
          snapshots['summary-' + width + '-' + theme + '-' + scenario] = await page.$$eval(
            '.manager-metrics[aria-label="Сводка"] *, .manager-toolbar *',
            (nodes) =>
              nodes.map((node) => {
                const rect = node.getBoundingClientRect();
                const style = getComputedStyle(node);
                const rootStyle = getComputedStyle(document.documentElement);
                return {
                  tag: node.tagName,
                  id: node.id,
                  className: node.className,
                  role: node.getAttribute('role'),
                  aria: node.getAttribute('aria-label'),
                  text: node.textContent.trim().replace(/\s+/g, ' '),
                  checked: node.checked ?? null,
                  disabled: node.disabled ?? null,
                  matchesDisabled: node.matches(':disabled'),
                  indeterminate: node.indeterminate ?? null,
                  rootTheme: {
                    dataTheme: document.documentElement.getAttribute('data-theme'),
                    colorScheme: rootStyle.colorScheme,
                    panel: rootStyle.getPropertyValue('--panel').trim(),
                    surface: rootStyle.getPropertyValue('--surface').trim(),
                    muted: rootStyle.getPropertyValue('--muted').trim(),
                  },
                  style: [style.display, style.color, style.fontSize, style.backgroundColor],
                  rect: [rect.x, rect.y, rect.width, rect.height],
                };
              }),
          );
        }
      }
    }
    // History and saved-chat projections share the same controller models in both views.
    for (const width of [320, 800, 1280]) {
      await page.setViewport({ width, height: 900 });
      await page.mouse.move(1, 1);
      for (const theme of ['light', 'dark']) {
        await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
        for (const scenario of ['empty', 'normal', 'saved', 'long']) {
          await page.evaluate((value) => window.renderDashboardHistory(value), scenario);
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) => window.requestAnimationFrame(resolve));
          });
          await page.waitForFunction(
            () =>
              document
                .getAnimations()
                .every((animation) => !animation.pending && animation.playState !== 'running'),
            { timeout: 5000 },
          );
          snapshots['history-' + width + '-' + theme + '-' + scenario] = await page.$$eval(
            '.manager-metrics[aria-label="Статистика сохранённых запусков"] *, #history-summary, #history-summary *, #history-list, #history-list *, #saved-chats, #saved-chats *',
            (nodes) =>
              nodes.map((node) => {
                const rect = node.getBoundingClientRect();
                const style = getComputedStyle(node);
                return {
                  tag: node.tagName,
                  id: node.id,
                  className: node.className,
                  text: node.textContent.trim().replace(/\s+/g, ' '),
                  disabled: node.disabled ?? null,
                  style: [style.display, style.color, style.fontSize, style.backgroundColor],
                  rect: [rect.x, rect.y, rect.width, rect.height],
                };
              }),
          );
        }
      }
    }
    await page.evaluate(() => window.renderDashboardHistory('saved'));
    await page.waitForFunction(
      () => document.querySelectorAll('#saved-chats .chat-footer').length === 3,
    );
    const selectedSavedChat = await page.$$eval('#saved-chats .chat-footer', (rows) => {
      const row = rows.find((item) => item.textContent.includes('Сохранённый рабочий чат'));
      if (!row) return null;
      const buttons = row.querySelectorAll('button');
      if (buttons.length !== 2) return null;
      buttons[0].click();
      buttons[1].click();
      return row.textContent.trim();
    });
    assert.ok(selectedSavedChat?.includes('Сохранённый рабочий чат'), 'saved-chat fixture row');
    assert.deepEqual(await page.evaluate(() => window.dashboardHistoryEvents()), [
      'open:https://chatgpt.com/c/saved-1',
      'forget:chat:saved-1',
    ]);
    await page.evaluate(() => window.renderDashboardHistory('empty'));
    await page.waitForFunction(() => document.querySelector('#history-total').textContent === '0');
    await page.waitForFunction(() =>
      document
        .querySelector('#saved-chats')
        .textContent.includes('Нет сохранённых настроек чатов.'),
    );
    await page.evaluate(() => window.renderDashboardSummary('partial'));
    await page.waitForFunction(() => document.querySelector('#select-all').indeterminate);
    await page.click('#select-all');
    await page.waitForFunction(() => document.querySelector('#select-all').checked);
    for (const id of [
      'start-selected',
      'pause-selected',
      'resume-selected',
      'stop-selected',
      'stop-all',
    ])
      await page.click('#' + id);
    await page.click('#select-all');
    assert.deepEqual(await page.evaluate(() => window.dashboardSummaryEvents()), [
      'select:true',
      'START',
      'PAUSE',
      'RESUME',
      'STOP',
      'STOP_ALL',
      'select:false',
    ]);
    await page.evaluate(() => window.renderDashboardSummary('busy'));
    await page.waitForFunction(() => document.querySelector('#stop-all').disabled);
    await page.$eval('#stop-all', (node) => node.click());
    assert.deepEqual(await page.evaluate(() => window.dashboardSummaryEvents()), []);
    await page.evaluate(() => window.renderDashboardSummary('empty'));
    await page.waitForFunction(() => document.querySelector('#select-all').disabled);
    assert.equal(await page.$eval('#metric-total', (node) => node.textContent), '0');
    assert.equal(
      await page.$$eval('.manager-toolbar button', (nodes) => nodes.every((node) => node.disabled)),
      true,
    );
    // The editor probe uses the production dialog shell and native form constraints.
    for (const width of [320, 800, 1280]) {
      await page.setViewport({ width, height: 900 });
      await page.mouse.move(1, 1);
      for (const theme of ['light', 'dark']) {
        await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
        for (const scenario of ['classic', 'smart', 'inherit']) {
          await page.evaluate((value) => window.renderDashboardEditor(value), scenario);
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) => window.requestAnimationFrame(resolve));
          });
          await page.waitForFunction(
            () =>
              document
                .getAnimations()
                .every((animation) => !animation.pending && animation.playState !== 'running'),
            { timeout: 5000 },
          );
          snapshots['editor-' + width + '-' + theme + '-' + scenario] = await page.$$eval(
            '#profile-form, #profile-form *',
            (nodes) =>
              nodes.map((node) => {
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
                  disabled: node.matches(':disabled'),
                  valid: node.validity?.valid ?? null,
                  hidden: node.hidden,
                  style: [style.display, style.color, style.fontSize, style.backgroundColor],
                  rect: [rect.x, rect.y, rect.width, rect.height],
                };
              }),
          );
          await page.evaluate(() => window.closeDashboardEditor());
        }
      }
    }
    await page.evaluate(() => window.renderDashboardEditor('classic'));
    assert.equal(await page.$eval('#chat-delay', (node) => node.value), '2.5');
    await page.$eval('#chat-limit', (node) => (node.value = '0'));
    assert.equal(await page.$eval('#chat-limit', (node) => node.validity.rangeUnderflow), true);
    await page.select('#chat-mode', 'smart');
    assert.equal(await page.$eval('#chat-smart-fields', (node) => node.hidden), false);
    assert.equal(await page.$eval('#smartCompletedMarker', (node) => node.disabled), false);
    await page.click('#inherit');
    assert.equal(await page.$eval('#chat-limit', (node) => node.matches(':disabled')), true);
    await page.evaluate(() => window.closeDashboardEditor());
    // The queue and journal use the same frozen HTML reference and production CSS.
    for (const width of [320, 800, 1280]) {
      await page.setViewport({ width, height: 900 });
      await page.mouse.move(1, 1);
      for (const theme of ['light', 'dark']) {
        await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
        for (const [section, scenarios] of [
          ['queue', ['default', 'boundary', 'invalid']],
          ['log', ['loading', 'empty', 'entries', 'error']],
        ]) {
          for (const scenario of scenarios) {
            await page.evaluate(
              (section, scenario) => {
                if (section === 'queue') window.renderDashboardQueue(scenario);
                else window.renderDashboardLog(scenario);
              },
              section,
              scenario,
            );
            await page.evaluate(async () => {
              await document.fonts.ready;
              await new Promise((resolve) => window.requestAnimationFrame(resolve));
            });
            await page.waitForFunction(
              () =>
                document
                  .getAnimations()
                  .every((animation) => !animation.pending && animation.playState !== 'running'),
              { timeout: 5000 },
            );
            snapshots[section + '-' + width + '-' + theme + '-' + scenario] = await page.$$eval(
              section === 'queue' ? '#scheduler-section *' : '#log-dialog *',
              (nodes) =>
                nodes.map((node) => {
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
                    valid: node.validity?.valid ?? null,
                    style: [style.display, style.color, style.fontSize, style.backgroundColor],
                    rect: [rect.x, rect.y, rect.width, rect.height],
                  };
                }),
            );
            if (section === 'log') await page.evaluate(() => window.closeDashboardLog());
          }
        }
      }
    }
    await page.evaluate(() => {
      window.renderDashboardQueue('default');
      document.querySelector('#scheduler').requestSubmit();
    });
    assert.deepEqual(await page.evaluate(() => window.dashboardQueueEvents()), [
      { limit: 3, stagger: 2500 },
    ]);
    await page.evaluate(() => {
      window.renderDashboardQueue('invalid');
      document.querySelector('#scheduler').requestSubmit();
    });
    assert.deepEqual(await page.evaluate(() => window.dashboardQueueEvents()), []);
    assert.equal(await page.$eval('#parallel-limit', (node) => node.validity.rangeUnderflow), true);
    await page.evaluate(() => window.renderDashboardLog('entries'));
    await page.waitForFunction(() => document.querySelectorAll('#chat-log li').length === 3);
    await page.click('#close-log');
    assert.equal(await page.$eval('#log-dialog', (node) => node.open), false);
    assert.deepEqual(errors, [], kind + ' page errors');
    return snapshots;
  } finally {
    await page.close();
  }
}

async function main() {
  await prepare();
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-background-networking'],
  });
  try {
    const vanilla = await capture(browser, 'vanilla');
    const vue = await capture(browser, 'vue');
    fs.writeFileSync(
      path.join(output, 'snapshots.json'),
      JSON.stringify({ vanilla, vue }, null, 2) + '\n',
    );
    assert.deepEqual(Object.keys(vue), Object.keys(vanilla));
    let maxDelta = 0;
    for (const [key, expected] of Object.entries(vanilla)) {
      const actual = vue[key];
      assert.equal(actual.length, expected.length, key);
      for (const [index, node] of expected.entries()) {
        const { rect, ...semantics } = node;
        const { rect: actualRect, ...actualSemantics } = actual[index];
        assert.deepEqual(actualSemantics, semantics, key + ' node ' + index);
        for (const [axis, value] of rect.entries()) {
          const delta = Math.abs(actualRect[axis] - value);
          maxDelta = Math.max(maxDelta, delta);
          assert.ok(delta <= 1, key + ' geometry delta: ' + delta);
        }
      }
    }
    const summaryCases = Object.keys(vanilla).filter((key) => key.startsWith('summary-')).length;
    const historyCases = Object.keys(vanilla).filter((key) => key.startsWith('history-')).length;
    const editorCases = Object.keys(vanilla).filter((key) => key.startsWith('editor-')).length;
    const queueCases = Object.keys(vanilla).filter((key) => key.startsWith('queue-')).length;
    const logCases = Object.keys(vanilla).filter((key) => key.startsWith('log-')).length;
    const report = {
      cases:
        Object.keys(vanilla).length -
        summaryCases -
        historyCases -
        editorCases -
        queueCases -
        logCases,
      summaryCases,
      historyCases,
      editorCases,
      queueCases,
      logCases,
      maxGeometryDeltaPx: maxDelta,
    };
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('VUE_DASHBOARD_CARD_PARITY ' + JSON.stringify(report));
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
