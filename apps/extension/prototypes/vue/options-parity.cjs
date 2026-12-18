/* global chrome, document, getComputedStyle, window */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');

const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'artifacts/vue-options-probe/parity');
const viewports = [
  { width: 400, height: 700 },
  { width: 900, height: 800 },
  { width: 1280, height: 900 },
];
const sections = [
  'continuation',
  'smart',
  'markers',
  'prompts',
  'recovery',
  'limits',
  'stop',
  'appearance',
  'diagnostics',
];

async function capture(source, label, temp) {
  const browser = await puppeteer.launch({
    headless: false,
    userDataDir: path.join(temp, label),
    pipe: true,
    enableExtensions: [source],
    args: ['--no-sandbox', '--disable-background-networking'],
  });
  const result = {};
  try {
    const worker = await browser.waitForTarget(
      (target) => target.type() === 'service_worker' && target.url().endsWith('/background.js'),
    );
    const origin = worker.url().replace(/\/background\.js$/, '');
    const privacy = await browser.newPage();
    await privacy.goto(origin + '/privacy.html');
    await privacy.waitForFunction(
      () =>
        document.querySelector('#privacy-status')?.textContent === 'Необходимо согласие' &&
        document.querySelector('#privacy-accept')?.disabled === false,
    );
    // Identical synthetic legacy settings, admitted by the real policy in each disposable profile.
    await privacy.evaluate(() =>
      chrome.storage.local.set({ settings: { message: 'Options parity fixture' } }),
    );
    await privacy.click('#privacy-accept');
    await privacy.waitForFunction(
      () => document.querySelector('#privacy-status')?.textContent === 'Согласие сохранено',
    );
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.emulateMediaFeatures([
      { name: 'prefers-color-scheme', value: 'light' },
      { name: 'prefers-reduced-motion', value: 'reduce' },
    ]);
    await page.goto(origin + '/options.html');
    try {
      await page.waitForFunction(
        () =>
          document.documentElement.dataset.privacyAccess === 'allowed' &&
          document.querySelector('#message')?.value === 'Options parity fixture' &&
          document.querySelector('#smart-start-preview')?.value.length > 0,
      );
    } catch (error) {
      console.error(
        'OPTIONS_PARITY_INIT',
        label,
        await page.evaluate(() => ({
          privacy: document.documentElement.dataset.privacyAccess,
          message: document.querySelector('#message')?.value,
          previewLength: document.querySelector('#smart-start-preview')?.value.length,
          notice: document.querySelector('#notice')?.textContent,
          mode: document.querySelector('#automationMode')?.value,
        })),
        errors,
      );
      throw error;
    }
    assert.equal(await page.$$eval('.settings-nav a', (nodes) => nodes.length), sections.length);
    for (const viewport of viewports) {
      await page.setViewport(viewport);
      for (const theme of ['light', 'dark']) {
        await page.emulateMediaFeatures([
          { name: 'prefers-color-scheme', value: theme },
          { name: 'prefers-reduced-motion', value: 'reduce' },
        ]);
        for (const section of sections) {
          // Select the mode before opening a mode-specific navigation target.
          if (section === 'smart' || section === 'stop') {
            await page.evaluate(() => {
              window.location.hash = '#continuation-title';
            });
            await page.waitForFunction(
              () =>
                !document.querySelector('#continuation-title').closest('.settings-section').hidden,
            );
            await page.select('#automationMode', section === 'smart' ? 'smart' : 'classic');
          }
          const hash = '#' + section + '-title';
          await page.evaluate((value) => {
            window.location.hash = value;
          }, hash);
          await page.waitForFunction(
            (value) =>
              document.querySelector('.settings-nav [aria-current="location"]')?.hash === value &&
              !document.querySelector(value)?.closest('.settings-section, .advanced')?.hidden,
            {},
            hash,
          );
          await page.mouse.move(0, 0);
          await page.evaluate(async () => {
            await document.fonts.ready;
            document.activeElement?.blur();
            window.scrollTo(0, 0);
            await new Promise((resolve) => {
              window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
            });
          });
          await page.waitForFunction(
            (expected) =>
              window.matchMedia('(prefers-color-scheme: ' + expected + ')').matches &&
              document
                .getAnimations()
                .every((animation) => !animation.pending && animation.playState !== 'running'),
            { timeout: 5000 },
            theme,
          );
          const key = viewport.width + '-' + theme + '-' + section;
          result[key] = await page.evaluate(() => {
            const shell = document.querySelector('.manager-shell');
            return [shell, ...shell.querySelectorAll('*')].map((node) => {
              const style = getComputedStyle(node);
              const rect = node.getBoundingClientRect();
              // Compare the DOM contract, not Vue's private mount attributes or comment anchors.
              const attributes = [...node.attributes]
                .filter((attribute) => attribute.name !== 'data-v-app')
                .filter(
                  (attribute) =>
                    ![
                      'checked',
                      'required',
                      'readonly',
                      'disabled',
                      'open',
                      'hidden',
                      'novalidate',
                      'value',
                    ].includes(attribute.name),
                )
                .map((attribute) => [attribute.name, attribute.value])
                .sort((a, b) => a[0].localeCompare(b[0]));
              return {
                tag: node.tagName,
                attributes,
                text: [...node.childNodes]
                  .filter((child) => child.nodeType === 3)
                  .map((child) => child.textContent.replace(/\s+/g, ' ').trim())
                  .filter(Boolean)
                  .join(' '),
                value: node.value ?? null,
                checked: node.checked ?? null,
                required: node.required ?? null,
                readOnly: node.readOnly ?? null,
                disabled: node.disabled ?? null,
                open: node.open ?? null,
                hidden: node.hidden,
                noValidate: node.noValidate ?? null,
                validity: node.validity?.valid ?? null,
                style: [style.display, style.color, style.backgroundColor, style.fontSize],
                rect: [rect.x, rect.y, rect.width, rect.height],
              };
            });
          });
          await page.screenshot({ path: path.join(output, label + '-' + key + '.png') });
        }
      }
    }
    assert.deepEqual(errors, [], label + ' page errors');
    return result;
  } finally {
    await browser.close();
  }
}

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-options-parity-'));
  try {
    const before = await capture(
      path.join(root, 'artifacts/vue-options-probe/vanilla'),
      'vanilla',
      temp,
    );
    const after = await capture(
      path.join(root, 'artifacts/vue-options-probe/package'),
      'vue',
      temp,
    );
    fs.writeFileSync(
      path.join(output, 'snapshots.json'),
      JSON.stringify({ vanilla: before, vue: after }, null, 2) + '\n',
    );
    assert.deepEqual(Object.keys(after), Object.keys(before));
    let maxDelta = 0;
    for (const [key, expected] of Object.entries(before)) {
      const actual = after[key];
      assert.equal(actual.length, expected.length, key);
      for (const [i, node] of expected.entries()) {
        const { rect, ...semantics } = node;
        const { rect: actualRect, ...actualSemantics } = actual[i];
        const description = key + ' ' + node.tag + '[' + i + ']';
        assert.deepEqual(actualSemantics, semantics, description);
        for (const [axis, value] of rect.entries()) {
          const delta = Math.abs(actualRect[axis] - value);
          maxDelta = Math.max(maxDelta, delta);
          assert.ok(delta <= 1, description + ' geometry delta: ' + delta);
        }
      }
    }
    const report = { cases: Object.keys(before).length, maxGeometryDeltaPx: maxDelta };
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('VUE_OPTIONS_PARITY ' + JSON.stringify(report));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
