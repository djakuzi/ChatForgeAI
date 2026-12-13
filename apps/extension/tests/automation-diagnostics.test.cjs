const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = [
  'src/app/domain/automation/runtime/log.ts',
  'src/app/domain/automation/runtime/reporter.ts',
]
  .map(readRuntimeSource)
  .join('\n');
const { createLog, createReporter } = vm.runInNewContext(
  source + '\n({ createLog: createAutomationLog, createReporter: createSessionReporter })',
);
const clone = (value) => JSON.parse(JSON.stringify(value));

test('diagnostic log preserves debug filtering, bounded history and incremental reads', () => {
  const settings = { debug: false, logLimit: 2 };
  const log = createLog({ instanceId: 'run', getSettings: () => settings });
  log.add('ignored', true);
  assert.equal(log.snapshot().logRevision, 0);
  log.add('first');
  settings.debug = true;
  log.add('debug', true);
  log.add('last', false, 'warning');
  const current = log.snapshot();
  assert.equal(current.logCount, 2);
  assert.equal(current.logRevision, 3);
  assert.deepEqual(
    Array.from(current.logs, (entry) => [entry.message, entry.level]),
    [
      ['debug', 'debug'],
      ['last', 'warning'],
    ],
  );
  assert.equal(log.snapshot({ logLimit: 1 }).logs.length, 1);
  assert.equal(log.snapshot({ logInstanceId: 'run', logRevision: 3 }).logs, undefined);
  assert.equal(log.snapshot({ logInstanceId: 'old', logRevision: 3 }).logs.length, 2);
  log.clear();
  assert.deepEqual(clone(log.snapshot()), { logRevision: 4, logCount: 0, logs: [] });
});

function fixture() {
  let allowed = true;
  let mode = 'running';
  const calls = [];
  const replies = [];
  const reporter = createReporter({
    instanceId: 'run',
    canReport: () => allowed,
    snapshot: () => ({ mode }),
    getPrivacyRevision: () => 2,
    send(message) {
      calls.push(clone(message));
      return new Promise((resolve, reject) => replies.push({ resolve, reject }));
    },
  });
  return {
    reporter,
    calls,
    replies,
    deny: () => (allowed = false),
    stop: () => (mode = 'stopped'),
  };
}

test('reporter suppresses duplicates and disallowed reports without advancing sequence', () => {
  const f = fixture();
  f.reporter.report();
  f.reporter.report();
  f.stop();
  f.deny();
  f.reporter.report();
  assert.equal(f.reporter.sequence(), 1);
  assert.deepEqual(f.calls, [
    {
      type: 'SESSION_REPORT',
      privacyRevision: 2,
      snapshot: { mode: 'running', instanceId: 'run', reportSequence: 1 },
    },
  ]);
});

test('older failure does not invalidate newer report; current failure permits next report', async () => {
  const f = fixture();
  f.reporter.report();
  f.stop();
  f.reporter.report();
  f.replies[0].reject(Error('Old failure'));
  await Promise.resolve();
  f.reporter.report();
  assert.equal(f.calls.length, 2);
  f.replies[1].resolve({ ok: false });
  await Promise.resolve();
  f.reporter.report();
  assert.equal(f.calls.length, 3);
  assert.equal(f.calls[2].snapshot.reportSequence, 3);
});

test('synchronous transport failure permits another report on next observation', () => {
  let calls = 0;
  const reporter = createReporter({
    instanceId: 'run',
    canReport: () => true,
    snapshot: () => ({ mode: 'stopped' }),
    getPrivacyRevision: () => 2,
    send() {
      calls++;
      throw Error('Disconnected');
    },
  });
  reporter.report();
  reporter.report();
  assert.equal(calls, 2);
  assert.equal(reporter.sequence(), 2);
});
