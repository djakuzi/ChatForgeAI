const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/app/domain/automation/runtime/controller-commands.ts');
const createCommands = vm.runInNewContext(source + '\ncreateControllerCommands');
const clone = (value) => JSON.parse(JSON.stringify(value));

function fixture() {
  const run = { mode: 'stopped', token: null, attemptUncertain: true };
  const leaseState = { token: null };
  const ctx = {
    route: { id: 'chat', path: '/c/chat' },
    key: 'turn',
    state: 'complete',
    busy: false,
  };
  let current = ctx;
  let admitted = true;
  let halted = false;
  let failStart = false;
  let checks = 0;
  let clearCount = 0;
  const calls = [];
  const released = [];
  const replies = [];
  const sender = { id: 'extension', url: 'extension://popup.html' };
  const api = createCommands({
    run,
    leaseState,
    runtime: {
      id: 'extension',
      getURL: (file) => 'extension://' + file,
      sendMessage: async (message) => {
        calls.push(clone(message));
        return { ok: true };
      },
    },
    privacy: {
      check: async () => {
        checks++;
        return admitted;
      },
      halt: () => {
        halted = true;
      },
    },
    isPrivacyHalted: () => halted,
    createId: () => 'review',
    context: () => current,
    durableSmartRoute: (value) => Boolean(value.route.id),
    sameTurn: (a, b) => a.key === b.key && a.route.path === b.route.path,
    blocked: () => false,
    keyFor: (route) => 'chat:' + route.id,
    smartJournal: async (...args) => {
      calls.push(clone(args));
      return { ok: true };
    },
    releaseLease: (own) => released.push(own),
    prepareDraft: async (message) => {
      calls.push(message.type);
      return { ok: true };
    },
    path: () => current.route,
    begin: async (settings, restoreId) => {
      calls.push(['begin', settings, restoreId]);
      if (failStart) throw Error('failed');
      return { mode: 'running' };
    },
    stop: (...args) => calls.push(['stop', ...args]),
    pause: () => ({ mode: 'paused' }),
    resume: () => ({ mode: 'running' }),
    timeExpired: () => calls.push('timeExpired'),
    snapshot: () => ({ mode: run.mode }),
    status: () => ({ mode: run.mode }),
    instanceId: 'instance',
    getReportSequence: () => 4,
    report: () => calls.push('report'),
    log: { clear: () => clearCount++ },
  });
  const receive = (message, from = sender) =>
    api.receive(message, from, (value) => replies.push(clone(value)));
  const settle = async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  };
  return {
    run,
    leaseState,
    ctx,
    receive,
    settle,
    calls,
    released,
    replies,
    checks: () => checks,
    clearCount: () => clearCount,
    deny: () => (admitted = false),
    halted: () => halted,
    failStart: () => (failStart = true),
    changeContext: (value) => (current = value),
  };
}

test('unknown commands are ignored and status requires privacy admission', async () => {
  const f = fixture();
  assert.equal(f.receive({ type: 'UNKNOWN' }), undefined);
  assert.equal(f.checks(), 0);
  assert.equal(f.receive({ type: 'STATUS' }), true);
  await f.settle();
  assert.deepEqual(f.replies, [{ mode: 'stopped' }]);
  f.deny();
  f.receive({ type: 'STATUS' });
  await f.settle();
  assert.equal(f.replies[1].rejected, true);
});

test('lease ping and trusted privacy stop retain their synchronous boundary', () => {
  const f = fixture();
  f.leaseState.token = 'draft';
  f.receive({ type: 'LEASE_PING', token: 'draft' });
  assert.deepEqual(f.replies, [{ alive: true }]);
  f.receive({ type: 'PRIVACY_STOP' });
  assert.equal(f.halted(), false);
  f.receive({ type: 'PRIVACY_STOP' }, { id: 'extension', url: 'extension://background.js' });
  assert.equal(f.halted(), true);
  assert.deepEqual(f.replies[1], { ok: false });
  assert.equal(f.checks(), 0);
});

test('route guard rejects stale run commands before calling lifecycle', async () => {
  const f = fixture();
  f.receive({ type: 'START', expectedRoute: '/c/other' });
  await f.settle();
  assert.equal(f.replies[0].rejected, true);
  assert.deepEqual(f.calls, []);
});

test('restore validates source and expected attempt before calling begin', async () => {
  const f = fixture();
  const message = {
    type: 'SMART_RESTORE',
    expectedRoute: '/c/chat',
    expectedAttemptId: 'saved',
  };
  f.receive(message, { id: 'other', url: 'extension://popup.html' });
  await f.settle();
  assert.equal(f.replies[0].rejected, true);
  f.receive({ ...message, expectedAttemptId: '' });
  await f.settle();
  assert.equal(f.replies[1].rejected, true);
  f.receive(message);
  await f.settle();
  assert.deepEqual(f.calls, [['begin', null, 'saved']]);
  assert.equal(f.replies[2].mode, 'running');
});

test('manual review requires acknowledgement and releases lease after journal success', async () => {
  const f = fixture();
  const message = {
    type: 'SMART_REVIEW_ATTEMPT',
    expectedRoute: '/c/chat',
    expectedAttemptId: 'old',
    acknowledged: true,
  };
  f.receive({ ...message, acknowledged: false });
  await f.settle();
  assert.equal(f.replies[0].ok, false);
  assert.equal(f.calls.length, 0);
  f.receive(message);
  await f.settle();
  assert.deepEqual(f.calls[0], {
    type: 'LOCK_ACQUIRE',
    key: 'chat:chat',
    token: 'review',
  });
  assert.equal(f.calls[1][0], 'SMART_ATTEMPT_REVIEW');
  assert.equal(f.calls[1][4].expectedAttemptId, 'old');
  assert.equal(f.run.attemptUncertain, false);
  assert.equal(f.leaseState.token, null);
  assert.deepEqual(f.released, ['review']);
  assert.equal(f.replies[1].ok, true);
});

test('draft commands require orchestrator source and STOP respects shared lease', async () => {
  const f = fixture();
  f.receive({ type: 'ORCHESTRATOR_PREPARE_DRAFT' });
  await f.settle();
  assert.equal(f.replies[0].ok, false);
  f.receive(
    { type: 'ORCHESTRATOR_PREPARE_DRAFT' },
    { id: 'extension', url: 'extension://orchestrator.html' },
  );
  await f.settle();
  assert.equal(f.replies[1].ok, true);
  f.leaseState.token = 'draft';
  f.receive({ type: 'STOP' });
  await f.settle();
  assert.equal(f.replies[2].rejected, true);
  assert.deepEqual(f.calls, ['ORCHESTRATOR_PREPARE_DRAFT']);
});

test('status reporting and lifecycle failures preserve response semantics', async () => {
  const f = fixture();
  f.run.mode = 'running';
  f.receive({ type: 'SESSION_STATUS' });
  await f.settle();
  assert.deepEqual(f.replies[0], {
    mode: 'running',
    instanceId: 'instance',
    reportSequence: 4,
  });
  assert.deepEqual(f.calls, ['timeExpired', 'report']);
  f.receive({ type: 'CLEAR_LOG' });
  await f.settle();
  assert.equal(f.clearCount(), 1);
  f.failStart();
  f.receive({ type: 'START' });
  await f.settle();
  assert.equal(f.calls.at(-1)[0], 'stop');
  assert.equal(f.replies.at(-1).mode, 'running');
});
