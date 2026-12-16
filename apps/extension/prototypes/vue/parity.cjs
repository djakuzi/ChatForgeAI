/* global document, getComputedStyle, window */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');

const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'artifacts/vue-probe/parity');
const viewports = [
  { width: 400, height: 700 },
  { width: 900, height: 800 },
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
    const page = await browser.newPage();
    // Set reduced motion before the first consent render starts any transition.
    const setTheme = (theme) =>
      page.emulateMediaFeatures([
        { name: 'prefers-color-scheme', value: theme },
        { name: 'prefers-reduced-motion', value: 'reduce' },
      ]);
    await setTheme('light');
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.goto(worker.url().replace(/\/background\.js$/, '/privacy.html'));
    const waitStatus = (status) =>
      page.waitForFunction(
        (expected, control) =>
          document.querySelector('#privacy-status')?.textContent === expected &&
          document.querySelector(control)?.disabled === false,
        {},
        status,
        status === 'Согласие сохранено' ? '#privacy-revoke' : '#privacy-accept',
      );
    async function snapshots(state, status) {
      await waitStatus(status);
      for (const viewport of viewports) {
        await page.setViewport(viewport);
        for (const theme of ['light', 'dark']) {
          await setTheme(theme);
          await page.mouse.move(0, 0);
          // Flush style changes before checking active animations.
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
              window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
              window.matchMedia('(prefers-color-scheme: ' + expected + ')').matches &&
              document
                .getAnimations()
                .every((animation) => !animation.pending && animation.playState !== 'running'),
            { timeout: 5000 },
            theme,
          );
          const key = state + '-' + viewport.width + '-' + theme;
          result[key] = await page.evaluate(() => {
            const main = document.querySelector('.privacy-page');
            return Array.from(main.querySelectorAll('*'))
              .concat(main)
              .map((node) => {
                const style = getComputedStyle(node);
                const rect = node.getBoundingClientRect();
                return {
                  tag: node.tagName,
                  id: node.id,
                  className: node.className,
                  role: node.getAttribute('role'),
                  label: node.getAttribute('aria-labelledby'),
                  text: Array.from(node.childNodes)
                    .filter((child) => child.nodeType === 3)
                    .map((child) => child.textContent.replace(/\s+/g, ' ').trim())
                    .filter(Boolean)
                    .join(' '),
                  hidden: node.hidden,
                  disabled: node.disabled ?? null,
                  href: node.getAttribute('href'),
                  target: node.getAttribute('target'),
                  rel: node.getAttribute('rel'),
                  style: [style.display, style.color, style.backgroundColor, style.fontSize],
                  rect: [rect.x, rect.y, rect.width, rect.height],
                };
              });
          });
          await page.screenshot({ path: path.join(output, label + '-' + key + '.png') });
        }
      }
    }
    await snapshots('required', 'Необходимо согласие');
    await page.click('#privacy-decline');
    await snapshots('declined', 'Вы отказались от обработки данных');
    await page.click('#privacy-accept');
    await snapshots('accepted', 'Согласие сохранено');
    await page.click('#privacy-revoke');
    await snapshots('revoked', 'Согласие отозвано');
    assert.deepEqual(errors, [], label + ' page errors');
    return result;
  } finally {
    await browser.close();
  }
}

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-vue-parity-'));
  try {
    const before = await capture(path.join(root, 'artifacts/vue-probe/vanilla'), 'vanilla', temp);
    const after = await capture(path.join(root, 'artifacts/vue-probe/package'), 'vue', temp);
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
        const description = key + ' ' + node.tag + '#' + node.id + '[' + i + ']';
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
    console.log('VUE_PRIVACY_PARITY ' + JSON.stringify(report));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
