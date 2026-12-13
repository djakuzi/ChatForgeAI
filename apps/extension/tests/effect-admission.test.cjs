const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/app/domain/automation/runtime/effect-admission.ts');
const createAdmission = vm.runInNewContext(source + '\ncreateEffectAdmission');

function fixture() {
  let token = 'run';
  let active = true;
  let nextId = 0;
  let halts = 0;
  const subject = {};
  let current = subject;
  const timers = new Map();
  const replies = [];
  const permits = [];
  const admission = createAdmission({
    getToken: () => token,
    getTimeout: () => 500,
    setTimer(callback, delay) {
      const id = ++nextId;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimer: (id) => timers.delete(id),
    check: () => new Promise((resolve, reject) => replies.push({ resolve, reject })),
    halt() {
      halts++;
      active = false;
      admission.cancel();
    },
    isCurrent: (request) => active && request.token === token && request.subject === current,
    onPermit: (request) => permits.push(request),
  });
  return {
    admission,
    subject,
    timers,
    replies,
    permits,
    halts: () => halts,
    changeToken: () => (token = 'another-run'),
    changeSubject: (value) => (current = value),
    pause: () => (active = false),
  };
}

test('duplicate requests share one check; a permit preserves identity and clears its timer', async () => {
  const f = fixture();
  f.admission.authorize('submit', f.subject);
  f.admission.authorize('submit', f.subject);
  assert.equal(f.replies.length, 1);
  assert.equal(f.timers.get(1).delay, 500);
  f.replies[0].resolve(true);
  await Promise.resolve();
  assert.equal(f.timers.size, 0);
  assert.equal(f.permits.length, 1);
  assert.equal(f.permits[0].kind, 'submit');
  assert.equal(f.permits[0].subject, f.subject);
  assert.equal(f.permits[0].token, 'run');
});

test('cancelled or superseded replies cannot grant permission or clear the newer timer', async () => {
  const f = fixture();
  f.admission.authorize('submit', f.subject);
  f.admission.cancel();
  f.admission.authorize('retry', f.subject);
  f.replies[0].resolve(true);
  await Promise.resolve();
  assert.deepEqual([...f.timers.keys()], [2]);
  assert.equal(f.permits.length, 0);
  f.replies[1].resolve(true);
  await Promise.resolve();
  assert.equal(f.permits.length, 1);
  assert.equal(f.permits[0].kind, 'retry');
});

test('changes to token, subject or running state invalidate an otherwise allowed reply', async () => {
  for (const change of [(f) => f.changeToken(), (f) => f.changeSubject({}), (f) => f.pause()]) {
    const f = fixture();
    f.admission.authorize('submit', f.subject);
    change(f);
    f.replies[0].resolve(true);
    await Promise.resolve();
    assert.equal(f.permits.length, 0);
    assert.equal(f.timers.size, 0);
  }
});

test('a denied reply does not grant permission', async () => {
  const f = fixture();
  f.admission.authorize('submit', f.subject);
  f.replies[0].resolve(false);
  await Promise.resolve();
  assert.equal(f.permits.length, 0);
  assert.equal(f.timers.size, 0);
});

test('a current timeout halts admission; a late allowed reply is ignored', async () => {
  const f = fixture();
  f.admission.authorize('retry', f.subject);
  f.timers.get(1).callback();
  assert.equal(f.halts(), 1);
  f.replies[0].resolve(true);
  await Promise.resolve();
  assert.equal(f.permits.length, 0);
  assert.equal(f.timers.size, 0);
});

test('transport rejection preserves fail-closed behavior even after cancellation', async () => {
  const f = fixture();
  f.admission.authorize('submit', f.subject);
  f.admission.cancel();
  f.replies[0].reject(Error('Disconnected'));
  await Promise.resolve();
  assert.equal(f.halts(), 1);
  assert.equal(f.permits.length, 0);
});
