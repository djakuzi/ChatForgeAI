'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { createConsentPresenter } = loadTestModule('src/app/view/privacy/consent-presenter.ts', {
  URL,
});

function state(overrides = {}) {
  return {
    active: true,
    policyVersion: '1.0',
    revision: 1,
    status: 'required',
    policyUrl: 'https://example.invalid/privacy',
    stopPending: false,
    ...overrides,
  };
}

test('consent presenter binds explicit decisions to the loaded revision', async () => {
  const calls = [];
  const page = createConsentPresenter(
    {
      async sendMessage(message) {
        calls.push(JSON.parse(JSON.stringify(message)));
        return {
          ok: true,
          state: state(message.action === 'decide' ? { status: message.decision } : {}),
        };
      },
    },
    () => {},
  );
  assert.equal(page.view().canAccept, false);
  await page.request('get');
  assert.equal(page.view().canAccept, true);
  await page.request('decide', 'accepted');
  assert.equal(page.view().accepted, true);
  assert.equal(page.view().canRevoke, true);
  assert.deepEqual(calls[1], {
    type: 'PRIVACY_CONSENT',
    action: 'decide',
    decision: 'accepted',
    version: '1.0',
    expectedRevision: 1,
  });
});

test('consent presenter blocks acceptance without an active policy and HTTPS URL', async () => {
  for (const value of [
    state({ active: false }),
    state({ policyUrl: 'http://example.invalid' }),
    state({ revision: null, status: 'invalid' }),
  ]) {
    const page = createConsentPresenter(
      { sendMessage: async () => ({ ok: true, state: value }) },
      () => {},
    );
    await page.request('get');
    assert.equal(page.view().canAccept, false);
    assert.equal(page.view().policyUrl, null);
  }
});

test('consent presenter coalesces refresh and disables controls during an operation', async () => {
  let finish;
  let calls = 0;
  const page = createConsentPresenter(
    {
      sendMessage() {
        calls++;
        if (calls === 1) return new Promise((resolve) => (finish = resolve));
        return Promise.resolve({ ok: true, state: state({ stopPending: true }) });
      },
    },
    () => {},
  );
  const first = page.request('get');
  assert.equal(page.view().busy, true);
  assert.equal(page.view().canAccept, false);
  await page.request('get');
  await page.request('get');
  assert.equal(calls, 1);
  finish({ ok: true, state: state() });
  await first;
  assert.equal(calls, 2);
  assert.equal(page.view().stopping, true);
  assert.equal(page.view().canAccept, false);
  assert.equal(page.view().canRecover, true);
});

test('failed decision reads current state but does not replay the decision', async () => {
  const calls = [];
  const page = createConsentPresenter(
    {
      async sendMessage(message) {
        calls.push(message.action);
        if (message.action === 'decide') throw Error('lost reply');
        return { ok: true, state: state({ stopPending: calls.length > 1 }) };
      },
    },
    () => {},
  );
  await page.request('get');
  await page.request('decide', 'declined');
  assert.deepEqual(calls, ['get', 'decide', 'get']);
  assert.equal(page.view().stopping, true);
  assert.equal(page.view().canRecover, true);
  assert.ok(page.view().error);
});
