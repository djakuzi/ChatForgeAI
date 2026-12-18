/* global chrome, document */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');

const fixturePolicyUrl = 'https://privacy-fixture.invalid/policy/';
const releasePolicyUrl = 'https://djakuzi.github.io/ChatForgeAI/docs/legal/privacy-policy/';

function replaceUnique(source, pattern, replacement) {
  assert.equal([...source.matchAll(pattern)].length, 1, 'Cutover fixture anchor changed');
  return source.replace(pattern, replacement);
}

async function main() {
  const optionsProbe = process.argv[2] === '--vue-options-probe';
  const candidate = process.argv[2] === '--module-candidate' || optionsProbe;
  const dist = path.resolve(
    __dirname,
    optionsProbe
      ? '../artifacts/vue-options-probe/package'
      : candidate
        ? '../artifacts/module-candidate'
        : '../dist',
  );
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-privacy-cutover-'));
  const extension = path.join(temp, 'extension');
  let browser;
  try {
    fs.cpSync(dist, extension, { recursive: true });
    const background = path.join(extension, 'background.js');
    const original = fs.readFileSync(background, 'utf8');
    const draft = /version:["']0\.1["'],active:(?:!1|false)/.test(original);
    if (candidate) assert.equal(draft, false, 'Candidate must use the active release policy');
    const policyUrl = draft ? fixturePolicyUrl : releasePolicyUrl;
    const expectedVersion = draft ? 'fixture-cutover-1' : '1.0';
    if (draft) {
      // Only a disposable browser fixture receives an active test policy.
      let strict = replaceUnique(
        original,
        /version:["']0\.1["'],active:(?:!1|false)/g,
        'version:"fixture-cutover-1",active:!0',
      );
      strict = replaceUnique(strict, /draftPreview:(?:!0|true)/g, 'draftPreview:!1');
      strict = replaceUnique(
        strict,
        /registerPrivacyConsentMessages\(chrome\.runtime,([$\w]+),null\)/g,
        (_, lifecycle) =>
          'registerPrivacyConsentMessages(chrome.runtime,' +
          lifecycle +
          ',' +
          JSON.stringify(policyUrl) +
          ')',
      );
      fs.writeFileSync(background, strict);
    } else {
      // Once approved policy is active, test the actual bundle without a policy substitution.
      assert.match(original, /version:["']1\.0["'],active:(?:!0|true)/);
      assert.match(original, /draftPreview:(?:!1|false)/);
      assert.equal(fs.readFileSync(background, 'utf8'), original);
    }
    browser = await puppeteer.launch({
      headless: false,
      userDataDir: path.join(temp, 'profile'),
      pipe: true,
      enableExtensions: [extension],
      args: ['--no-sandbox', '--disable-background-networking'],
    });
    const worker = await browser.waitForTarget(
      (target) => target.type() === 'service_worker' && target.url().endsWith('/background.js'),
      { timeout: 30000 },
    );
    const origin = worker.url().replace(/\/background\.js$/, '');
    const privacy = await browser.newPage();
    const pageErrors = [];
    privacy.on('pageerror', (error) => pageErrors.push(String(error)));
    privacy.on('console', (message) => {
      if (message.type() === 'error') pageErrors.push(message.text());
    });
    await privacy.goto(origin + '/privacy.html');
    const waitStatus = async (expected) => {
      try {
        await privacy.waitForFunction(
          (text) => document.querySelector('#privacy-status')?.textContent === text,
          { polling: 100 },
          expected,
        );
      } catch (error) {
        const observed = await privacy.evaluate(() => ({
          status: document.querySelector('#privacy-status')?.textContent ?? null,
          mounted: Boolean(document.querySelector('.privacy-page')),
          readyState: document.readyState,
        }));
        console.error('PRIVACY_UI_FAILURE ' + JSON.stringify({ expected, observed, pageErrors }));
        throw error;
      }
    };
    const options = await browser.newPage();
    await options.goto(origin + '/options.html');
    const waitBlocked = () => options.waitForSelector('.privacy-block', { visible: true });
    const getSettings = (privacyRevision) =>
      options.evaluate(
        (revision) =>
          chrome.runtime.sendMessage({
            type: 'GLOBAL_SETTINGS',
            action: 'get',
            privacyRevision: revision,
          }),
        privacyRevision,
      );
    const localState = () =>
      privacy.evaluate(() =>
        chrome.storage.local.get(['privacyConsent', 'settings', 'settingsVaultState']),
      );

    await waitStatus('Необходимо согласие');
    await waitBlocked();
    assert.deepEqual(await localState(), {});
    assert.equal((await getSettings(0)).ok, false);
    assert.equal((await getSettings(1)).ok, false);
    assert.equal(await privacy.$eval('#privacy-policy', (link) => link.href), policyUrl);
    assert.equal(await privacy.$eval('#privacy-accept', (button) => button.disabled), false);
    assert.equal(await privacy.$eval('#privacy-decline', (button) => button.disabled), false);

    // Seed only synthetic legacy data in the isolated profile; no ChatGPT pages are opened.
    await privacy.evaluate(() =>
      chrome.storage.local.set({ settings: { message: 'Cutover legacy fixture' } }),
    );
    await privacy.bringToFront();
    await privacy.click('#privacy-decline');
    await waitStatus('Вы отказались от обработки данных');
    const declined = await localState();
    assert.equal(declined.privacyConsent.decision, 'declined');
    assert.equal(declined.privacyConsent.revision, 1);
    assert.deepEqual(declined.settings, { message: 'Cutover legacy fixture' });
    assert.equal(declined.settingsVaultState, undefined);
    assert.equal((await getSettings(1)).ok, false);

    await privacy.click('#privacy-accept');
    await waitStatus('Согласие сохранено');
    const accepted = await localState();
    assert.equal(accepted.privacyConsent.revision, 2);
    assert.equal(accepted.privacyConsent.policyVersion, expectedVersion);
    assert.equal(accepted.privacyConsent.decision, 'accepted');
    await waitBlocked();
    await options.bringToFront();
    await options.reload();
    await options.waitForFunction(
      () => document.querySelector('#message')?.value === 'Cutover legacy fixture',
    );
    const migrated = await getSettings(2);
    assert.equal(migrated.ok, true);
    assert.equal(migrated.settings.message, 'Cutover legacy fixture');
    if (optionsProbe) {
      assert.deepEqual(
        await options.$$eval('[data-v-app]', (nodes) => nodes.map((node) => node.id)),
        ['settings'],
      );
      assert.equal(await options.$$eval('.settings-nav a', (nodes) => nodes.length), 9);
      assert.equal(await options.$$eval('#settings', (nodes) => nodes.length), 1);
      console.log('VUE_OPTIONS_APP singleMount=true navigation=true form=true');
      // Smart Task navigation is unavailable until Smart mode is selected.
      await options.select('#automationMode', 'smart');
      await options.waitForFunction(
        () => document.querySelector('#smart-start-preview')?.value.length > 0,
      );
      await options.click('a[href="#smart-title"]');
      assert.equal(
        await options.$eval('#smartGuidance', (node) =>
          node.closest('#settings').hasAttribute('data-v-app'),
        ),
        true,
      );
      assert.deepEqual(
        await options.$$eval('[aria-labelledby="smart-title"] input', (nodes) =>
          nodes.map((node) => [node.name, node.min, node.max, node.step, node.required]),
        ),
        [
          ['smartWaitInitial', '5', '600', '1', true],
          ['smartWaitMax', '5', '600', '1', true],
          ['smartWaitChecks', '1', '20', '1', true],
          ['smartWaitMinutes', '1', '60', '1', true],
          ['smartErrorRetries', '0', '5', '1', true],
          ['smartClarifications', '0', '3', '1', true],
        ],
      );
      await options.type('#smartGuidance', 'Vue preview fixture');
      await options.click('a[href="#prompts-title"]');
      await options.waitForFunction(() =>
        document.querySelector('#smart-start-preview')?.value.includes('Vue preview fixture'),
      );
      assert.equal(await options.$eval('#smart-start-preview', (node) => node.readOnly), true);
      assert.equal(
        await options.$eval('#smart-start-preview', (node) =>
          node.closest('#settings').hasAttribute('data-v-app'),
        ),
        true,
      );
      assert.equal(
        await options.$eval('.settings-nav', (node) => node.hasAttribute('data-v-app')),
        false,
      );
      const waitSection = (hash, heading) =>
        options.waitForFunction(
          (expectedHash, title) =>
            document.querySelector('.settings-nav [aria-current="location"]')?.hash ===
              expectedHash &&
            document.querySelectorAll('.settings-nav [aria-current="location"]').length === 1 &&
            !document.querySelector(title)?.closest('.settings-section, .advanced')?.hidden &&
            document.querySelectorAll(
              '#settings .settings-section:not([hidden]), #settings .advanced:not([hidden])',
            ).length === 1,
          {},
          hash,
          heading,
        );
      await waitSection('#prompts-title', '#prompts-title');
      await options.evaluate(() => {
        document.location.hash = '#diagnostics-title';
      });
      await waitSection('#diagnostics-title', '#diagnostics-title');
      assert.equal(await options.$eval('.advanced', (node) => node.open), true);
      await options.evaluate(() => {
        document.location.hash = '#unknown-section';
      });
      await waitSection('#continuation-title', '#continuation-title');
      assert.equal(await options.evaluate(() => document.location.hash), '#unknown-section');
      await options.click('a[href="#smart-title"]');
      await waitSection('#smart-title', '#smart-title');
      const initial = await options.$eval('#smartWaitInitial', (node) => node.value);
      await options.click('#smartWaitInitial', { clickCount: 3 });
      await options.keyboard.press('Backspace');
      await options.click('a[href="#prompts-title"]');
      await options.click('#settings button[type="submit"]');
      await waitSection('#smart-title', '#smart-title');
      assert.equal(
        await options.$eval('#smartWaitInitial', (node) => node === document.activeElement),
        true,
      );
      assert.equal(
        await options.$eval('#smartWaitInitial', (node) => node.getAttribute('aria-invalid')),
        'true',
      );
      await options.type('#smartWaitInitial', initial);
      assert.equal(
        await options.$eval('#smartGuidance', (node) => node.value),
        'Vue preview fixture',
      );
      console.log('VUE_OPTIONS_NAVIGATION mount=true hash=true fallback=true errorFocus=true');
      const unchanged = await getSettings(2);
      assert.equal(unchanged.revision, migrated.revision);
      assert.equal(unchanged.settings.smartGuidance, migrated.settings.smartGuidance);
      console.log('VUE_OPTIONS_PREVIEW mounted=true reactive=true unsaved=true');

      await options.click('a[href="#recovery-title"]');
      await waitSection('#recovery-title', '#recovery-title');
      assert.equal(
        await options.$eval('[aria-labelledby="recovery-title"] .section-fields', (node) =>
          node.closest('#settings').hasAttribute('data-v-app'),
        ),
        true,
      );
      assert.deepEqual(
        await options.$$eval('[aria-labelledby="recovery-title"] input', (nodes) =>
          nodes.map((node) => [node.name, node.type, node.min, node.max, node.required]),
        ),
        [
          ['smartRecoveryEnabled', 'checkbox', '', '', false],
          ['smartRecoveryChecks', 'number', '1', '10', true],
          ['smartRecoveryDelay', 'number', '5', '600', true],
          ['smartRecoveryBackoff', 'checkbox', '', '', false],
        ],
      );
      await options.click('#smartRecoveryEnabled');
      const recoveryEnabled = !migrated.settings.smartRecoveryEnabled;
      assert.equal(
        await options.$eval('#smartRecoveryEnabled', (node) => node.checked),
        recoveryEnabled,
      );
      await options.$eval('#smartRecoveryChecks', (node) => {
        node.value = '4';
        node.dispatchEvent(new Event('input', { bubbles: true }));
      });

      await options.click('a[href="#markers-title"]');
      await waitSection('#markers-title', '#markers-title');
      assert.equal(
        await options.$eval('[aria-labelledby="markers-title"] .section-fields', (node) =>
          node.closest('#settings').hasAttribute('data-v-app'),
        ),
        true,
      );
      assert.deepEqual(
        await options.$$eval('[aria-labelledby="markers-title"] input[name]', (nodes) =>
          nodes.map((node) => [node.name, node.maxLength, node.required]),
        ),
        [
          ['smartContinueMarker', 64, true],
          ['smartCompletedMarker', 64, true],
          ['smartWaitingMarker', 64, true],
          ['smartConfirmationMarker', 64, true],
          ['smartInputMarker', 64, true],
          ['smartErrorMarker', 64, true],
          ['smartBlockedMarker', 64, true],
        ],
      );
      await options.$eval(
        '#smartContinueMarker',
        (node, value) => {
          node.value = value;
          node.dispatchEvent(new Event('input', { bubbles: true }));
        },
        migrated.settings.smartCompletedMarker,
      );
      await options.click('a[href="#prompts-title"]');
      await options.click('#settings button[type="submit"]');
      await waitSection('#markers-title', '#markers-title');
      await options.waitForFunction(() =>
        document.querySelector('#notice')?.textContent.includes('Маркеры Smart Task:'),
      );
      assert.equal((await getSettings(2)).revision, migrated.revision);
      // The validation notice expands the fixed footer at the narrow viewport.
      // Dismiss it via the actual UI before interacting with another section.
      await options.click('.settings-footer .ui-notice-close');
      await options.waitForFunction(
        () => document.querySelector('.settings-footer .ui-notice')?.hidden === true,
      );
      await options.$eval('#smartContinueMarker', (node) => {
        node.value = 'REFACTOR_CONTINUE';
        node.dispatchEvent(new Event('input', { bubbles: true }));
      });

      await options.click('a[href="#prompts-title"]');
      await waitSection('#prompts-title', '#prompts-title');
      assert.deepEqual(
        await options.$$eval('[aria-labelledby="prompts-title"] textarea[name]', (nodes) =>
          nodes.map((node) => [node.name, node.rows, node.maxLength, node.required]),
        ),
        [
          ['smartStartTemplate', 8, 8000, true],
          ['smartContinuePrompt', 2, 2000, true],
          ['smartWaitPrompt', 2, 2000, true],
          ['smartErrorPrompt', 2, 2000, true],
          ['smartClarifyPrompt', 2, 2000, true],
        ],
      );
      const variables = await options.$$eval(
        '[aria-labelledby="prompts-title"] .field-help',
        (nodes) => nodes.map((node) => node.textContent).join(' '),
      );
      const variableNames = [
        'statusRule',
        'continue',
        'completed',
        'waiting',
        'confirmation',
        'input',
        'error',
        'blocked',
      ];
      for (const key of variableNames) assert.ok(variables.includes('{{' + key + '}}'), key);
      await options.select('#smartStrategy', 'contextual');
      await options.select('#smartMissingStatus', 'pause');
      await options.click('#smartStartEnabled');
      await options.waitForFunction(() =>
        document.querySelector('#smart-start-preview')?.value.includes('не будут отправлены'),
      );
      await options.$eval('#smartStartTemplate', (node) => {
        node.value = 'Invalid template fixture';
        node.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await options.click('#reset-smart-prompts');
      assert.equal(
        await options.$eval('#smartStartTemplate', (node) => node.value),
        migrated.settings.smartStartTemplate,
      );
      assert.equal(await options.$eval('#smartStrategy', (node) => node.value), 'minimal');
      assert.equal(await options.$eval('#smartMissingStatus', (node) => node.value), 'auto');
      assert.equal(await options.$eval('#smartStartEnabled', (node) => node.checked), true);
      assert.equal(
        await options.$eval('#smartContinueMarker', (node) => node.value),
        'REFACTOR_CONTINUE',
      );
      assert.equal((await getSettings(2)).revision, migrated.revision);
      await options.select('#smartStrategy', 'contextual');
      await options.select('#smartMissingStatus', 'pause');
      console.log('VUE_OPTIONS_PROMPTS constraints=true variables=true reset=true');

      await options.click('a[href="#continuation-title"]');
      await options.select('#automationMode', 'classic');
      const classicSections = [
        ['#continuation-title', ['automationMode', 'message', 'delay']],
        [
          '#limits-title',
          [
            'maxIterations',
            'maxRunMinutes',
            'clearDraftBeforeSend',
            'contextRecoveryEnabled',
            'contextRecoveryChecks',
            'automationRecoveryEnabled',
            'automationRecoveryChecks',
          ],
        ],
        ['#stop-title', ['stopWord', 'matchMode', 'caseSensitive']],
        ['#diagnostics-title', ['debug', 'uiTimeout', 'logLimit']],
      ];
      for (const [hash, names] of classicSections) {
        await options.click('a[href="' + hash + '"]');
        await waitSection(hash, hash);
        const observed = await options.evaluate((heading) => {
          const section = document.querySelector(heading).closest('.settings-section, .advanced');
          const fields = section.querySelector('.section-fields, .advanced-content');
          return {
            mounted: fields.closest('#settings').hasAttribute('data-v-app'),
            names: [...fields.querySelectorAll('[name]')].map((node) => node.name),
          };
        }, hash);
        assert.deepEqual(observed, { mounted: true, names });
      }
      await options.click('a[href="#continuation-title"]');
      await waitSection('#continuation-title', '#continuation-title');
      assert.deepEqual(
        await options.$eval('#delay', (node) => [node.min, node.max, node.step, node.required]),
        ['0', '3600', '0.1', true],
      );
      await options.$eval('#delay', (node) => {
        node.value = '2.5';
        node.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await options.click('a[href="#limits-title"]');
      await waitSection('#limits-title', '#limits-title');
      await options.$eval('#maxIterations', (node) => {
        node.value = '42';
        node.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await options.click('a[href="#stop-title"]');
      await waitSection('#stop-title', '#stop-title');
      await options.select('#matchMode', 'equals');
      await options.click('a[href="#diagnostics-title"]');
      await waitSection('#diagnostics-title', '#diagnostics-title');
      await options.$eval('#uiTimeout', (node) => {
        node.value = '15';
        node.dispatchEvent(new Event('input', { bubbles: true }));
      });
      assert.equal((await getSettings(2)).revision, migrated.revision);

      await options.click('a[href="#appearance-title"]');
      await waitSection('#appearance-title', '#appearance-title');
      assert.equal(
        await options.$eval('.theme-picker', (node) =>
          node.closest('#settings').hasAttribute('data-v-app'),
        ),
        true,
      );
      const waitTheme = async (theme) => {
        try {
          await options.waitForFunction(
            (value) =>
              document.documentElement.dataset.theme === value &&
              document.querySelector('input[name="theme"]:checked')?.value === value &&
              document.querySelectorAll('input[name="theme"]:checked').length === 1,
            {},
            theme,
          );
        } catch (error) {
          const observed = await options.evaluate((value) => {
            const radio = document.querySelector('input[name="theme"][value="' + value + '"]');
            const rect = radio?.getBoundingClientRect();
            const hit = rect
              ? document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
              : null;
            return {
              theme: document.documentElement.dataset.theme,
              checked: document.querySelector('input[name="theme"]:checked')?.value,
              access: document.documentElement.dataset.privacyAccess,
              radioVisible: Boolean(rect?.width && rect?.height),
              hit: hit?.tagName,
              hitTheme: hit === radio,
              hitFooter: Boolean(hit?.closest('.settings-footer')),
              noticeHidden: document.querySelector('.settings-footer .ui-notice')?.hidden,
            };
          }, theme);
          console.error('VUE_OPTIONS_THEME_FAILURE ' + JSON.stringify({ theme, observed }));
          throw error;
        }
      };
      await waitTheme(migrated.settings.theme);
      const darkRadio = 'input[name="theme"][value="dark"]';
      // Being inside the viewport does not guarantee that a fixed footer leaves a control clickable.
      await options.$eval(darkRadio, (node) => node.scrollIntoView({ block: 'center' }));
      await options.waitForFunction(
        (selector) => {
          const radio = document.querySelector(selector);
          const rect = radio.getBoundingClientRect();
          return (
            document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === radio
          );
        },
        {},
        darkRadio,
      );
      await options.click(darkRadio);
      await waitTheme('dark');
      assert.equal((await getSettings(2)).revision, migrated.revision);
      await options.click('#settings button[type="submit"]');
      await options.waitForFunction(() =>
        document.querySelector('#notice')?.textContent.startsWith('Сохранено.'),
      );
      const savedTheme = await getSettings(2);
      assert.equal(savedTheme.settings.theme, 'dark');
      assert.equal(savedTheme.settings.delay, 2500);
      assert.equal(savedTheme.settings.maxIterations, 42);
      assert.equal(savedTheme.settings.matchMode, 'equals');
      assert.equal(savedTheme.settings.uiTimeout, 15000);
      assert.equal(savedTheme.settings.smartStrategy, 'contextual');
      assert.equal(savedTheme.settings.smartMissingStatus, 'pause');
      assert.equal(savedTheme.settings.smartGuidance, 'Vue preview fixture');
      assert.equal(savedTheme.settings.smartWaitInitial, Number(initial));
      assert.equal(savedTheme.settings.smartRecoveryEnabled, recoveryEnabled);
      assert.equal(savedTheme.settings.smartRecoveryChecks, 4);
      assert.equal(savedTheme.settings.smartContinueMarker, 'REFACTOR_CONTINUE');
      assert.ok(savedTheme.revision > migrated.revision);
      await options.click('#reset');
      await waitTheme('system');
      assert.equal(await options.$eval('#smartGuidance', (node) => node.value), '');
      assert.equal(
        await options.$eval('#smartRecoveryEnabled', (node) => node.checked),
        migrated.settings.smartRecoveryEnabled,
      );
      assert.equal(
        await options.$eval('#smartContinueMarker', (node) => node.value),
        migrated.settings.smartContinueMarker,
      );
      await options.waitForFunction(
        () =>
          !document.querySelector('#smart-start-preview')?.value.includes('Vue preview fixture'),
      );
      assert.equal((await getSettings(2)).revision, savedTheme.revision);
      assert.equal((await getSettings(2)).settings.theme, 'dark');
      console.log('VUE_OPTIONS_APPEARANCE mount=true preview=true save=true resetDraft=true');
    }
    const protectedState = await localState();
    assert.equal(protectedState.settings, undefined);
    assert.equal(protectedState.settingsVaultState, 'v1:ready');
    assert.equal((await getSettings(0)).ok, false);

    await privacy.bringToFront();
    await privacy.click('#privacy-revoke');
    await waitStatus('Согласие отозвано');
    await waitBlocked();
    assert.equal((await getSettings(2)).ok, false);
    assert.equal((await localState()).privacyConsent.revision, 3);

    await privacy.click('#privacy-accept');
    await waitStatus('Согласие сохранено');
    assert.equal((await localState()).privacyConsent.revision, 4);
    await waitBlocked();
    await options.bringToFront();
    await options.reload();
    await options.waitForFunction(
      () => document.querySelector('#message')?.value === 'Cutover legacy fixture',
    );
    assert.equal((await getSettings(2)).ok, false);
    assert.equal((await getSettings(4)).ok, true);
    if (optionsProbe) {
      await options.waitForFunction(
        () =>
          document.documentElement.dataset.theme === 'dark' &&
          document.querySelector('input[name="theme"]:checked')?.value === 'dark',
      );
      const restored = await getSettings(4);
      assert.equal(restored.settings.theme, 'dark');
      assert.equal(restored.settings.delay, 2500);
      assert.equal(restored.settings.maxIterations, 42);
      assert.equal(restored.settings.matchMode, 'equals');
      assert.equal(restored.settings.uiTimeout, 15000);
      console.log('VUE_OPTIONS_CLASSIC_LIMITS_DIAGNOSTICS mount=true units=true save=true');
      assert.equal(restored.settings.smartStrategy, 'contextual');
      assert.equal(restored.settings.smartMissingStatus, 'pause');
      assert.equal(restored.settings.smartGuidance, 'Vue preview fixture');
      assert.equal(restored.settings.smartRecoveryEnabled, !migrated.settings.smartRecoveryEnabled);
      assert.equal(restored.settings.smartRecoveryChecks, 4);
      assert.equal(restored.settings.smartContinueMarker, 'REFACTOR_CONTINUE');
      console.log('VUE_OPTIONS_RECOVERY_MARKERS constraints=true validation=true save=true');
      await options.waitForFunction(() =>
        document.querySelector('#smart-start-preview')?.value.includes('Vue preview fixture'),
      );
      console.log('VUE_OPTIONS_SMART_FIELDS constraints=true save=true reset=true restore=true');
    }

    // A plaintext record appearing after cutover must not become an alternative source.
    await privacy.evaluate(() =>
      chrome.storage.local.set({ settings: { message: 'Forbidden plaintext fallback' } }),
    );
    assert.equal((await getSettings(4)).ok, false);
    assert.equal((await getSettings(0)).ok, false);
    assert.equal(fs.readFileSync(path.join(dist, 'background.js'), 'utf8'), original);
    console.log(
      'PRIVACY_CUTOVER_SOURCE ' +
        (optionsProbe
          ? 'vue-options-probe'
          : candidate
            ? 'module-candidate'
            : draft
              ? 'isolated-fixture'
              : 'unmodified-build'),
    );
    console.log(
      'PRIVACY_CUTOVER_UI decline=true accept=true migrated=true revoke=true reaccept=true fallback=blocked',
    );
  } finally {
    if (browser) await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
