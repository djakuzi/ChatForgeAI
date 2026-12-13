const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/app/domain/automation/runtime/submission.ts');
const createService = vm.runInNewContext(source + '\ncreateSubmissionService');

function fixture(mode = 'classic') {
  const editor = { value: '', focus: () => {} };
  const ctx = { editor, form: {}, route: { path: '/c/chat' }, key: 'turn', state: 'complete' };
  const settings = { automationMode: mode, message: 'next', uiTimeout: 1000, maxIterations: 5 };
  let current = ctx;
  let clicks = 0;
  let confirmations = 0;
  let submissions = 0;
  let reserved = 0;
  let confirmed = 0;
  const stops = [];
  const releases = [];
  const permits = [];
  const schedules = [];
  const button = { matches: () => true, closest: () => null, click: () => clicks++ };
  const service = createService({
    getSettings: () => settings,
    takePending: () => null,
    isRunning: () => true,
    createId: () => 'attempt',
    now: () => 100,
    defer: () => {},
    context: () => current,
    sameTurn: (a, b) => a.key === b.key,
    blocked: () => false,
    draft: (value) => Boolean(value.value),
    text: (value) => value.value,
    readFinalResponse: () => '',
    readSmartTaskStatus: () => null,
    all: () => [button],
    sendSelector: 'send',
    composer: {
      insert(value, message) {
        value.value = message;
        return { inserted: true };
      },
      release: (owned, message) => releases.push([owned, message]),
    },
    durableSmartRoute: () => true,
    reserveSmart(owned) {
      reserved++;
      owned.reservationStarted = true;
    },
    confirmSmart(owned) {
      confirmed++;
      owned.confirming = true;
    },
    authorizeEffect: (kind, subject) => permits.push({ kind, subject }),
    recordSubmission: () => submissions++,
    recordConfirmation: () => ++confirmations,
    setManual: () => {},
    timeExpired: () => false,
    schedule: (when) => schedules.push(when),
    clock: () => {},
    setPhase: () => {},
    add: () => {},
    holdSmart: () => {},
    stop: (reason) => stops.push(reason),
    refresh: () => {},
  });
  return {
    service,
    ctx,
    editor,
    stops,
    releases,
    permits,
    schedules,
    clicks: () => clicks,
    confirmations: () => confirmations,
    submissions: () => submissions,
    reserved: () => reserved,
    confirmed: () => confirmed,
    changeContext: (value) => (current = value),
  };
}

test('existing user draft prevents creation and insertion of an attempt', () => {
  const f = fixture();
  f.editor.value = 'user draft';
  f.service.send(f.ctx);
  assert.equal(f.service.current(), null);
  assert.equal(f.editor.value, 'user draft');
  assert.equal(f.stops.length, 1);
});

test('context change after focus prevents insertion', () => {
  const f = fixture();
  f.editor.focus = () => f.changeContext({ ...f.ctx, key: 'other' });
  f.service.send(f.ctx);
  assert.equal(f.editor.value, '');
  assert.equal(f.stops.length, 1);
  assert.equal(f.clicks(), 0);
});

test('classic submission requires matching permission and counts only observed confirmation', () => {
  const f = fixture();
  f.service.send(f.ctx);
  const owned = f.service.current();
  f.service.advance(f.ctx, 101);
  assert.equal(f.clicks(), 0);
  f.service.advance(f.ctx, 102, { kind: 'submit', subject: {} });
  assert.equal(f.clicks(), 0);
  f.service.advance(f.ctx, 103, f.permits[0]);
  assert.equal(f.clicks(), 1);
  assert.equal(f.submissions(), 1);
  assert.equal(f.confirmations(), 0);
  f.service.advance(f.ctx, 104);
  assert.equal(f.clicks(), 1);
  f.service.advance({ ...f.ctx, state: 'in_progress' }, 105);
  assert.equal(f.confirmations(), 1);
  assert.equal(f.service.current(), null);
  assert.deepEqual(f.releases[0], [owned, 'next']);
});

test('Smart Task reserves before admission and persists confirmation before counting', () => {
  const f = fixture('smart');
  f.service.send(f.ctx);
  const owned = f.service.current();
  f.service.advance(f.ctx, 101);
  f.service.advance(f.ctx, 102);
  assert.equal(f.reserved(), 1);
  assert.equal(f.permits.length, 0);
  owned.reserved = true;
  f.service.advance(f.ctx, 103);
  f.service.advance(f.ctx, 104, f.permits[0]);
  assert.equal(f.clicks(), 1);
  const next = { ...f.ctx, state: 'in_progress' };
  f.service.advance(next, 105);
  f.service.advance(next, 106);
  assert.equal(f.confirmed(), 1);
  assert.equal(f.confirmations(), 0);
  owned.confirmed = true;
  f.service.advance(next, 107);
  assert.equal(f.confirmations(), 1);
});

test('edited draft blocks a previously permitted submission', () => {
  const f = fixture();
  f.service.send(f.ctx);
  f.service.advance(f.ctx, 101);
  f.editor.value = 'user changed';
  f.service.advance(f.ctx, 102, f.permits[0]);
  assert.equal(f.clicks(), 0);
  assert.equal(f.stops.length, 1);
  assert.equal(f.editor.value, 'user changed');
});

test('unconfirmed submission times out without repeating the click', () => {
  const f = fixture();
  f.service.send(f.ctx);
  f.service.advance(f.ctx, 101);
  f.service.advance(f.ctx, 102, f.permits[0]);
  f.service.advance(f.ctx, 1102);
  assert.equal(f.clicks(), 1);
  assert.equal(f.confirmations(), 0);
  assert.equal(f.stops.length, 1);
});
