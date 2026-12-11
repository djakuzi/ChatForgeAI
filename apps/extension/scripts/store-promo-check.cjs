'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const puppeteer = require('puppeteer');

const root = path.resolve(__dirname, '../../..');
const output = path.resolve(__dirname, '../artifacts/store-promo');
const logo = fs.readFileSync(path.join(root, 'branding/logo-512.png'));

function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

async function main() {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 440, height: 280, deviceScaleFactor: 1 });
    await page.setContent(
      '<!doctype html><html lang="en"><meta charset="utf-8"><title>ChatForge promo tile</title>' +
        '<style>' +
        '*{box-sizing:border-box}html,body{margin:0;width:440px;height:280px;overflow:hidden}' +
        'body{background:radial-gradient(ellipse at 50% 34%,#16483f 0%,#102b2b 46%,#101b25 100%);' +
        'font-family:Arial,sans-serif;color:#f2fcfa}' +
        'main{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;' +
        'justify-content:center;gap:12px}' +
        'img{width:174px;height:174px;display:block;object-fit:contain}' +
        'h1{font-size:32px;line-height:38px;font-weight:700;letter-spacing:-.7px;margin:0}' +
        '</style><body><main><img alt="ChatForge" src="data:image/png;base64,' +
        logo.toString('base64') +
        '"><h1>ChatForge</h1></main></body></html>',
    );
    const geometry = await page.evaluate(async () => {
      const img = document.querySelector('img');
      await img.decode();
      await document.fonts.ready;
      const title = document.querySelector('h1').getBoundingClientRect();
      return {
        width: img.naturalWidth,
        height: img.naturalHeight,
        titleBottom: title.bottom,
        scrollWidth: document.body.scrollWidth,
        scrollHeight: document.body.scrollHeight,
      };
    });
    assert.equal(geometry.width, 512);
    assert.equal(geometry.height, 512);
    assert.ok(geometry.titleBottom <= 280);
    assert.equal(geometry.scrollWidth, 440);
    assert.equal(geometry.scrollHeight, 280);
    fs.mkdirSync(output, { recursive: true });
    const target = path.join(output, 'chatforge-small-promo-440x280.png');
    await page.screenshot({ path: target, type: 'png', omitBackground: false });
    const png = fs.readFileSync(target);
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), 440);
    assert.equal(png.readUInt32BE(20), 280);
    assert.equal(png[24], 8);
    assert.equal(png[25], 2, 'Expected opaque RGB PNG');
    const report = {
      revision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
      logoSha256: sha256(logo),
      file: path.basename(target),
      width: 440,
      height: 280,
      sha256: sha256(png),
      submissionReady: false,
      reason: 'Branding candidate; visual and owner approval required.',
    };
    fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('CWS_PROMO_CANDIDATE ' + target);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
