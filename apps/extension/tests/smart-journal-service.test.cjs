const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/app/domain/automation/runtime/smart-journal.ts');
const createJournal = vm.runInNewContext(source + '\ncreateSmartJournalService');
const clone = (value) => JSON.parse(JSON.stringify(value));

function fixture() {
  let token = 'run';
  const route = { id: 'chat', path: '/c/chat' };
  const ctx = { route, id: 'chat', thread: {}, key: 'turn' };
  const calls = [];
  const replies = [];
  const journal = createJournal({
    send(message) {
      calls.push(clone(message));
      return new Promise((resolve, reject) => replies.push({ resolve, reject }));
    },
    keyFor: (r) => 'chat:' + r.id,
    getToken: () => token,
    getRoute: () => route,
  });
  return { journal, ctx, calls, replies, changeToken: () => (token = 'new-run') };
}

test('journal preserves the RPC envelope and rejects noncanonical routes', async () => {
  const f = fixture();
  assert.equal(f.journal.durableRoute(f.ctx), true);
  assert.equal(f.journal.durableRoute({ ...f.ctx, id: 'other' }), false);
  assert.equal(f.journal.durableRoute({ ...f.ctx, thread: null }), false);
  assert.equal(
    f.journal.durableRoute({ ...f.ctx, route: { id: 'local-chatgpt:1' }, id: 'local-chatgpt:1' }),
    false,
  );
  const pending = f.journal.request('SMART_ATTEMPT_RESERVE', 'run', f.ctx, 'attempt');
  assert.deepEqual(f.calls[0], {
    type: 'SMART_ATTEMPT_RESERVE',
    token: 'run',
    key: 'chat:chat',
    attemptId: 'attempt',
    turnKey: 'turn',
  });
  f.replies[0].resolve({ ok: true });
  assert.equal((await pending).ok, true);
});

test('clear deduplicates pending requests and removes the matching checkpoint on success', async () => {
  const f = fixture();
  assert.equal(await f.journal.clear(), true);
  assert.equal(f.calls.length, 0);
  f.journal.setCheckpoint('old');
  const pending = f.journal.clear();
  assert.equal(f.journal.clear(), pending);
  assert.equal(f.journal.clearing(), pending);
  assert.deepEqual(f.calls[0], {
    type: 'SMART_CHECKPOINT_CLEAR',
    token: 'run',
    key: 'chat:chat',
    expectedAttemptId: 'old',
  });
  f.replies[0].resolve({ ok: true });
  assert.equal(await pending, true);
  assert.equal(f.journal.checkpointId(), null);
  assert.equal(f.journal.clearing(), null);
});

test('failed clear retains the checkpoint and permits a later explicit clear', async () => {
  const f = fixture();
  f.journal.setCheckpoint('old');
  const pending = f.journal.clear();
  f.replies[0].reject(Error('Disconnected'));
  assert.equal(await pending, false);
  assert.equal(f.journal.checkpointId(), 'old');
  assert.equal(f.journal.clearing(), null);
  const retry = f.journal.clear();
  f.replies[1].resolve({ ok: true });
  assert.equal(await retry, true);
});

test('old run completion cannot mutate a new run checkpoint or its pending clear', async () => {
  const f = fixture();
  f.journal.setCheckpoint('old');
  const old = f.journal.clear();
  f.journal.reset();
  f.changeToken();
  f.journal.setCheckpoint('new');
  const current = f.journal.clear();
  f.replies[0].resolve({ ok: true });
  assert.equal(await old, true);
  assert.equal(f.journal.checkpointId(), 'new');
  assert.equal(f.journal.clearing(), current);
  f.replies[1].resolve({ ok: true });
  assert.equal(await current, true);
});

test('successful clear cannot remove a different checkpoint within the same run', async () => {
  const f = fixture();
  f.journal.setCheckpoint('old');
  const pending = f.journal.clear();
  f.journal.setCheckpoint('new');
  f.replies[0].resolve({ ok: true });
  assert.equal(await pending, true);
  assert.equal(f.journal.checkpointId(), 'new');
  assert.equal(f.journal.clearing(), null);
});
