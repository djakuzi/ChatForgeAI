/* global document, orchestratorVerifyGitHub */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');

// Historical, public, immutable release. Never read or transmit a user's stored tasks.
const fixture = {
  config: {
    githubRepo: 'djakuzi/autoChatGpt',
    githubWorkflows: ['verify.yml', 'visual-verify.yml'],
  },
  releaseTag: '3.1.1',
  revision: 'aa3f9502b809ea2f00b178c5f2ace6325a082d38',
  approvedRevision: 'aa3f9502b809ea2f00b178c5f2ace6325a082d38',
  createdAt: Date.parse('2026-12-07T23:50:00Z'),
};

async function main() {
  const dist = path.resolve(__dirname, '../dist');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-continue-github-live-'));
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: false,
      userDataDir: profile,
      pipe: true,
      enableExtensions: [dist],
      args: ['--no-sandbox'],
    });
    const worker = await browser.waitForTarget(
      (target) => target.type() === 'service_worker' && target.url().endsWith('/background.js'),
      { timeout: 30000 },
    );
    const url = new URL(worker.url());
    const page = await browser.newPage();
    await page.goto(url.protocol + '//' + url.host + '/orchestrator.html');
    await page.waitForFunction(() => !document.querySelector('#new-project').disabled);
    const result = await page.evaluate((task) => orchestratorVerifyGitHub(task), fixture);
    assert.equal(result.method, 'github');
    assert.equal(result.revision, fixture.approvedRevision);
    assert.equal(result.tag, fixture.releaseTag);
    assert.deepEqual(
      result.checks.map((check) => check.file),
      fixture.config.githubWorkflows,
    );
    assert.ok(result.checks.every((check) => check.conclusion === 'success'));
    console.log('ORCHESTRATOR_GITHUB_LIVE ' + JSON.stringify(result));
    await page.close();
  } finally {
    if (browser) await browser.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error('ORCHESTRATOR_GITHUB_LIVE_FAILED', error.message);
  process.exitCode = 1;
});
