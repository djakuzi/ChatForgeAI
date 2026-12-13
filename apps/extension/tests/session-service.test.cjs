const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = [
  'src/app/domain/settings/settings.ts',
  'src/app/domain/sessions/model.js',
  'src/app/domain/sessions/summary.js',
  'src/app/domain/sessions/repository/session-state.js',
  'src/app/domain/sessions/service.js',
]
  .map(readRuntimeSource)
  .join('\n');
const { createRepository, createService, summarize } = vm.runInNewContext(
  source +
    '\n({ createRepository: createSessionStateRepository, createService: createSessionService, summarize: summarizeManagerSession })',
  { URL },
);

function fixture() {
  let disk;
  let revision = 2;
  let url = 'https://chatgpt.com/c/chat';
  let stopping = false;
  const calls = [];
  const history = [];
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const repository = createRepository({
    async read() {
      calls.push('read');
      return disk && clone(disk);
    },
    async write(state) {
      calls.push('write');
      disk = clone(state);
    },
  });
  const service = createService({
    repository,
    preferences: async () => ({ history: [...history] }),
    async persist(changes) {
      calls.push('history');
      history.splice(0, history.length, ...changes.chatHistory);
    },
    profiles: {
      async promoteTemporary() {
        calls.push('profile');
      },
    },
    admission: { capture: async () => revision },
    tabTool: {
      async get() {
        if (!url) throw Error('Missing tab');
        return { url };
      },
    },
    scheduler: {
      async arm() {
        calls.push('arm');
      },
    },
    isStopping: () => stopping,
  });
  return {
    repository,
    service,
    calls,
    history,
    disk: () => disk,
    revoke: () => (revision = null),
    stop: () => (stopping = true),
    navigate: (next) => (url = next),
  };
}

const running = { mode: 'running', route: '/c/chat', instanceId: 'run', reportSequence: 4 };
const sender = { tab: { id: 7 }, frameId: 0, documentLifecycle: 'active' };

test('session repository uses fresh defaults and increments the existing revision', async () => {
  const f = fixture();
  const first = await f.repository.load();
  first.queue.push({ id: 7 });
  const second = await f.repository.load();
  assert.equal(second.queue.length, 0);
  assert.equal(first.revision, 0);
  await f.repository.save(first);
  assert.equal(f.disk().revision, 1);
  await f.repository.save(await f.repository.load());
  assert.equal(f.disk().revision, 2);
});

test('outdated and identical snapshots do not rewrite history or promote profiles', async () => {
  const f = fixture();
  const state = await f.repository.load();
  state.sessions[7] = summarize(running);
  assert.equal(await f.service.record(state, 7, { ...running, reportSequence: 3 }), false);
  assert.equal(await f.service.record(state, 7, running), false);
  assert.deepEqual(f.calls, ['read']);
  assert.equal(state.sessions[7].reportSequence, 4);
});

test('recorded stop uses the previous route and persists bounded history before promotion', async () => {
  const f = fixture();
  const state = await f.repository.load();
  state.sessions[7] = summarize(running);
  for (let i = 0; i < 50; i++) f.history.push({ endedAt: i });
  assert.equal(
    await f.service.record(state, 7, { ...running, mode: 'stopped', route: '/', endedAt: 123 }),
    true,
  );
  assert.equal(f.history.length, 50);
  assert.equal(f.history[0].route, '/c/chat');
  assert.equal(f.history[0].endedAt, 123);
  assert.equal(state.sessions[7].mode, 'stopped');
  assert.deepEqual(f.calls, ['read', 'history', 'profile']);
});

test('reports from another route, inactive document or removed tab cannot recreate a session', async () => {
  const f = fixture();
  const message = { privacyRevision: 2, snapshot: running };
  f.navigate('https://chatgpt.com/c/other');
  await f.service.report(message, sender);
  await f.service.report(message, { ...sender, documentLifecycle: 'cached' });
  f.navigate(null);
  await f.service.report(message, sender);
  assert.equal(f.disk(), undefined);
  assert.deepEqual(f.calls, ['read', 'read', 'read']);
});

test('admitted active report removes its queued start and saves before arming', async () => {
  const f = fixture();
  const state = await f.repository.load();
  state.queue.push({ id: 7 }, { id: 8 });
  await f.repository.save(state);
  f.calls.length = 0;
  await f.service.report({ privacyRevision: 2, snapshot: running }, sender);
  assert.equal(f.disk().sessions[7].mode, 'running');
  assert.deepEqual(f.disk().queue, [{ id: 8 }]);
  assert.equal(f.disk().revision, 2);
  assert.deepEqual(f.calls, ['read', 'profile', 'write', 'arm']);
  f.calls.length = 0;
  await assert.rejects(f.service.report({ privacyRevision: 1, snapshot: running }, sender));
  f.revoke();
  await assert.rejects(f.service.report({ privacyRevision: 2, snapshot: running }, sender));
  f.stop();
  await f.service.report({ privacyRevision: 2, snapshot: running }, sender);
  assert.deepEqual(f.calls, []);
});

test('session summary drops private controller fields and rejects malformed snapshots', () => {
  const summary = summarize({
    ...running,
    stateCode: 'not-a-state',
    startedAt: '100',
    logs: ['private log'],
    settings: { message: 'private prompt' },
    token: 'private lease',
  });
  assert.equal(summary.mode, 'running');
  assert.equal(summary.stateCode, null);
  assert.equal(summary.startedAt, null);
  for (const key of ['logs', 'settings', 'token']) assert.equal(Object.hasOwn(summary, key), false);
  for (const invalid of [null, 42, 'running', []])
    assert.throws(() => summarize(invalid), /Invalid session snapshot/);
});
