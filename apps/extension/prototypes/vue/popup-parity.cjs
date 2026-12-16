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
const output = path.join(root, 'artifacts/vue-popup-probe');
const evidence = path.join(output, 'parity');
const dist = path.join(root, 'dist');

async function prepare() {
  process.env.NODE_ENV = 'production';
  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(evidence, { recursive: true });
  const original = new Map(
    ['popup.html', 'popup.js', 'ui.css'].map((file) => [
      file,
      fs.readFileSync(path.join(dist, file)),
    ]),
  );
  for (const kind of ['vanilla', 'vue']) {
    const folder = path.join(output, kind);
    fs.mkdirSync(folder, { recursive: true });
    fs.copyFileSync(
      path.join(root, 'tests/browser/popup-vanilla.html'),
      path.join(folder, 'popup.html'),
    );
    fs.copyFileSync(path.join(dist, 'ui.css'), path.join(folder, 'ui.css'));
    fs.cpSync(path.join(dist, 'icons'), path.join(folder, 'icons'), { recursive: true });
  }
  buildBrowserEntries(
    { popup: 'prototypes/vue/popup/vanilla-entry.ts' },
    path.join(output, 'vanilla'),
  );
  const { build } = await import('vite');
  const { default: vue } = await import('@vitejs/plugin-vue');
  const page = await buildVuePage({
    build,
    vue,
    root,
    entry: 'prototypes/vue/popup/index.ts',
    name: 'popup',
  });
  for (const component of [
    'PopupApp',
    'PopupParameters',
    'PopupChecks',
    'PopupJournal',
    'PopupStatusPanel',
    'PopupEditorMain',
    'PopupEditorLimits',
    'PopupEditorProtection',
    'PopupEditorMarkers',
    'PopupEditorPrompts',
    'PopupEditorProfiles',
  ])
    assert.ok(page.inputs.some((file) => file.endsWith('/popup/ui/' + component + '.vue')));
  for (const file of page.inputs)
    assert.doesNotMatch(
      file.split(path.sep).join('/'),
      /\/src\/(?:app\/setup\/worker\/|core\/platform\/storage\/vault\/|core\/integrations\/chatgpt\/)/,
    );
  fs.writeFileSync(path.join(output, 'vue/popup.js'), page.code);
  for (const [file, content] of original)
    assert.deepEqual(fs.readFileSync(path.join(dist, file)), content, file);
}

async function capture(browser, kind) {
  const page = await browser.newPage();
  const snapshots = {};
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  try {
    await page.goto(pathToFileURL(path.join(output, kind, 'popup.html')).href);
    assert.deepEqual(
      await page.$$eval('[data-v-app]', (nodes) => nodes.map((node) => node.id)),
      kind === 'vue' ? ['popup-vue-root'] : [],
    );
    for (const selector of ['#parameter-summary', '#checks', '#log', '.run-panel'])
      assert.equal(await page.$eval(selector, (node) => node.hasAttribute('data-v-app')), false);
    await page.evaluate(() => {
      document.querySelector('#checks-details').open = true;
      document.querySelector('#log-details').open = true;
    });
    for (const height of [420, 600]) {
      await page.setViewport({ width: 400, height });
      for (const theme of ['light', 'dark']) {
        await page.emulateMediaFeatures([
          { name: 'prefers-color-scheme', value: theme },
          { name: 'prefers-reduced-motion', value: 'reduce' },
        ]);
        for (const name of [
          'classic',
          'active',
          'disabled',
          'long',
          'review',
          'held',
          'restore',
          'classic',
        ]) {
          await page.evaluate((scenario) => window.renderPopupFixture(scenario), name);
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
          const key = height + '-' + theme + '-' + name;
          const snapshot = await page.evaluate(() => {
            const roots = [
              '.run-panel',
              '#parameter-summary',
              '#checks-details',
              '#log-details',
            ].map((selector) => document.querySelector(selector));
            return roots
              .flatMap((root) => [root, ...root.querySelectorAll('*')])
              .map((node) => {
                const style = getComputedStyle(node);
                const rect = node.getBoundingClientRect();
                return {
                  tag: node.tagName,
                  attributes: [...node.attributes]
                    .filter(
                      (attribute) =>
                        attribute.name !== 'data-v-app' &&
                        !(node.tagName === 'SELECT' && attribute.name === 'value'),
                    )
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
                  style: [style.display, style.color, style.fontSize],
                  rect: [rect.x, rect.y, rect.width, rect.height],
                };
              });
          });
          if (snapshots[key]) assert.deepEqual(snapshot, snapshots[key], key + ' restored');
          snapshots[key] = snapshot;
          if (name === 'active') {
            assert.equal(
              await page.$eval('#param-message', (node) => node.textContent.trim()),
              'Active snapshot fixture',
            );
            assert.equal(
              await page.$eval('#param-limit', (node) => node.textContent.trim()),
              '7 отправок',
            );
          }
          if (name === 'disabled')
            assert.equal(
              await page.$eval('#param-stop', (node) => node.textContent.trim()),
              'Отключён',
            );
          await page.screenshot({ path: path.join(evidence, kind + '-' + key + '.png') });
        }
      }
    }
    await page.evaluate(() => window.renderPopupFixture('active'));
    await page.waitForFunction(() => document.querySelectorAll('#log > li').length === 40);
    assert.equal(await page.$eval('#log-count', (node) => node.textContent), '60');
    await page.select('#log-filter', 'warning');
    await page.waitForFunction(
      () =>
        document.querySelectorAll('#log > li').length === 1 &&
        document.querySelector('#log').textContent.includes('Fixture event 59'),
    );
    assert.match(await page.evaluate(() => window.copyPopupFixture()), /Fixture event 59$/);
    assert.doesNotMatch(await page.evaluate(() => window.copyPopupFixture()), /Fixture event 0/);
    await page.select('#log-filter', 'success');
    await page.waitForFunction(() => document.querySelector('#log .log-empty'));
    assert.equal(
      await page.$eval('#log .log-empty strong', (node) => node.textContent),
      'Нет совпадений',
    );
    assert.equal(await page.$eval('#copy-log', (node) => node.disabled), true);
    assert.equal(await page.evaluate(() => window.copyPopupFixture()), '');
    await page.evaluate(() => window.renderPopupFixture('classic'));
    await page.waitForFunction(
      () => document.querySelector('#log .log-empty strong')?.textContent === 'Журнал пуст',
    );
    assert.equal(await page.$eval('#clear', (node) => node.disabled), true);
    await page.evaluate(() => window.renderPopupFixture('review'));
    await page.waitForFunction(
      () =>
        !document.querySelector('#review-attempt').hidden &&
        document.querySelector('#start').disabled &&
        document.querySelector('#review-confirm').disabled,
    );
    await page.click('#review-ack');
    assert.equal(await page.$eval('#review-confirm', (node) => node.disabled), false);
    await page.evaluate(() => window.renderPopupFixture('review', true));
    await page.waitForFunction(() => document.querySelector('#review-ack').disabled);
    assert.equal(await page.$eval('#review-confirm', (node) => node.disabled), true);
    await page.evaluate(() => window.renderPopupFixture('held'));
    await page.waitForFunction(
      () =>
        document.querySelector('#review-attempt').hidden &&
        document.querySelector('#pause').disabled &&
        document.querySelector('#pause').textContent.trim() === 'Продолжить',
    );
    assert.equal(await page.$eval('#review-ack', (node) => node.checked), false);
    await page.evaluate(() => window.renderPopupFixture('restore'));
    await page.waitForFunction(() => !document.querySelector('#restore').hidden);
    assert.equal(await page.$eval('#restore', (node) => node.disabled), false);
    await page.evaluate(() => window.failPopupFixture());
    await page.waitForFunction(
      () =>
        document.querySelector('#phase').textContent.trim() === 'Не удалось подключиться' &&
        document.querySelector('#start').disabled &&
        document.querySelector('#restore').hidden,
    );
    await page.evaluate(() => window.renderPopupFixture('classic'));
    await page.waitForFunction(
      () =>
        document.querySelector('#phase').textContent.trim() === 'Готов к запуску' &&
        !document.querySelector('#start').disabled,
    );
    for (const selector of [
      '#quick-main',
      '#quick-limits',
      '#quick-protection',
      '#quick-markers',
      '#quick-prompts',
      '#quick-profiles',
    ]) {
      assert.equal(await page.$eval(selector, (node) => node.hasAttribute('data-v-app')), false);
    }
    await page.evaluate(() => window.openPopupEditorFixture('classic'));
    await page.waitForFunction(() => !document.querySelector('#quick-settings').hidden);
    assert.deepEqual(
      await page.$eval('#quick-message', (node) => [node.rows, node.maxLength, node.required]),
      [2, 2000, true],
    );
    assert.equal(await page.$eval('#quick-classic-stop', (node) => node.hidden), false);
    await page.$eval('#quick-message', (node) => {
      node.value = 'Edited fixture';
    });
    await page.evaluate(() => window.showPopupEditorSection('limits'));
    assert.deepEqual(
      await page.$eval('#quick-delay', (node) => [node.min, node.max, node.step, node.required]),
      ['0', '3600', '0.001', true],
    );
    await page.$eval('#quick-delay', (node) => {
      node.value = '2.125';
    });
    await page.$eval('#quick-limit', (node) => {
      node.value = '42';
    });
    const draft = await page.evaluate(() => window.readPopupEditorFixture());
    assert.equal(draft.message, 'Edited fixture');
    assert.equal(draft.delay, 2125);
    assert.equal(draft.maxIterations, 42);
    assert.equal(draft.failure, null);
    await page.$eval('#quick-delay', (node) => {
      node.value = '';
    });
    const invalid = await page.evaluate(() => window.readPopupEditorFixture());
    assert.equal(invalid.failure.selector, '#quick-delay');
    await page.evaluate(() => window.openPopupEditorFixture('smart'));
    assert.equal(await page.$eval('#quick-classic-stop', (node) => node.hidden), true);
    assert.equal(await page.$eval('#quick-strategy-fields', (node) => node.hidden), false);
    await page.evaluate(() => window.showPopupEditorSection('protection'));
    assert.equal(await page.$eval('#quick-smart', (node) => node.hidden), false);
    const recovery = await page.$eval('#quick-recovery', (node) => node.checked);
    await page.click('#quick-recovery');
    assert.equal(await page.$eval('#quick-recovery', (node) => node.checked), !recovery);
    await page.evaluate(() => window.showPopupEditorSection('markers'));
    assert.equal(await page.$eval('#quick-marker-list', (node) => node.children.length), 0);
    assert.deepEqual(
      await page.$eval('#quick-markers', (node) =>
        [...node.querySelectorAll('button')].map((button) => [button.id, button.type]),
      ),
      [
        ['quick-markers-all', 'button'],
        ['quick-markers-none', 'button'],
      ],
    );
    await page.evaluate(() => window.showPopupEditorSection('prompts'));
    assert.deepEqual(
      await page.$eval('#quick-prompt-select', (node) =>
        [...node.options].map((option) => option.value),
      ),
      [
        'smartStartTemplate',
        'smartContinuePrompt',
        'smartWaitPrompt',
        'smartErrorPrompt',
        'smartClarifyPrompt',
      ],
    );
    assert.deepEqual(await page.$eval('#quick-prompt-text', (node) => [node.rows, node.required]), [
      6,
      true,
    ]);
    assert.equal(await page.$eval('#quick-guidance', (node) => node.maxLength), 4000);
    await page.select('#quick-variable', 'statusRule');
    assert.equal(await page.$eval('#quick-variable', (node) => node.value), 'statusRule');
    await page.evaluate(() => window.showPopupEditorSection('profiles'));
    assert.equal(await page.$eval('#quick-preset', (node) => node.options.length), 0);
    assert.equal(await page.$eval('#quick-preset-name', (node) => node.maxLength), 80);
    assert.equal(await page.$eval('#quick-rename', (node) => node.maxLength), 80);
    await page.$eval('#quick-preset-manage', (node) => {
      node.open = true;
    });
    assert.equal(await page.$eval('#quick-preset-manage', (node) => node.open), true);
    for (const selector of ['#quick-preset-load', '#quick-preset-save', '#quick-preset-delete'])
      assert.equal(await page.$eval(selector, (node) => node.type), 'button');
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
    const before = await capture(browser, 'vanilla');
    const after = await capture(browser, 'vue');
    fs.writeFileSync(
      path.join(evidence, 'snapshots.json'),
      JSON.stringify({ vanilla: before, vue: after }, null, 2) + '\n',
    );
    assert.deepEqual(Object.keys(after), Object.keys(before));
    let maxDelta = 0;
    for (const [key, expected] of Object.entries(before)) {
      const actual = after[key];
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
    const report = { cases: Object.keys(before).length, maxGeometryDeltaPx: maxDelta };
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('VUE_POPUP_PARAMETERS_PARITY ' + JSON.stringify(report));
    console.log('VUE_POPUP_LISTS bounded=true filter=true copy=true empty=true');
    console.log('VUE_POPUP_STATUS review=true busy=true hold=true restore=true failure=true');
    console.log('VUE_POPUP_EDITOR_FIELDS native=true units=true validation=true protection=true');
    console.log('VUE_POPUP_EDITOR_SECTIONS markers=true prompts=true profiles=true');
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
