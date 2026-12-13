const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = [
  'src/app/domain/sessions/model.ts',
  'src/app/domain/sessions/api/manager-commands.ts',
]
  .map(readRuntimeSource)
  .join('\n');
const create = vm.runInNewContext(source + '\ncreateManagerCommands', { URL });
const clone = (value) => JSON.parse(JSON.stringify(value));

function fixture() {
  const calls = [];
  const state = {
    sessions: { 1: { mode: 'running', route: '/c/first' } },
    queue: [{ id: 2 }],
  };
  const prefs = { history: [] };
  let revision = 2;
  let authorized = true;
  let failure = false;
  let reply = { mode: 'stopped' };
  const commands = create({
    repository: {
      async load() {
        calls.push('load');
        return state;
      },
      async save() {
        calls.push(['save', clone(state.queue)]);
      },
    },
    preferences: async () => prefs,
    readData: async () => ({ chatHistory: [] }),
    async persist(changes) {
      calls.push(['persist', clone(changes)]);
    },
    admission: { capture: async () => revision, authorize: async () => authorized },
    isStopping: () => false,
    profiles: {},
    sessions: {
      async record(value, id, status) {
        calls.push('record');
        value.sessions[id] = status;
      },
    },
    execution: {
      async enqueue(value, settings, ids, consent) {
        assert.equal(value, state);
        assert.equal(settings, prefs);
        calls.push(['enqueue', ids, consent]);
      },
    },
    scheduler: {
      async arm() {
        calls.push('arm');
      },
    },
    chatRuntime: {
      async requireRoute(id, route) {
        calls.push(['route', id, route]);
        return { id };
      },
      async listTabs() {
        return [{ id: 1, route: '/c/first', title: 'ChatGPT' }];
      },
      async send(id, type, extra) {
        calls.push(['send', id, type, extra === undefined ? null : clone(extra)]);
        if (failure) throw Error('Unconfirmed');
        if (type === 'STATUS') return { logs: Array.from({ length: 1002 }, (_, i) => i) };
        return reply;
      },
    },
    tabTool: {},
    permissionTool: { contains: async () => true },
  });
  return {
    commands,
    state,
    calls,
    revoke: () => (revision = null),
    deny: () => (authorized = false),
    fail: () => (failure = true),
    reply: (value) => (reply = value),
  };
}

test('invalid consent prevents command reads and side effects', async () => {
  const f = fixture();
  await assert.rejects(f.commands.execute({ action: 'START', privacyRevision: 1 }));
  f.revoke();
  await assert.rejects(f.commands.execute({ action: 'LIST', privacyRevision: 2 }));
  assert.deepEqual(f.calls, []);
});

test('START delegates to queue execution and saves before arming', async () => {
  const f = fixture();
  await f.commands.execute({ action: 'START', ids: [2], privacyRevision: 2 });
  assert.deepEqual(f.calls, ['load', ['enqueue', [2], 2], ['save', [{ id: 2 }]], 'arm']);
});

test('STOP_ALL clears queued work before messaging and retains uncertain active state', async () => {
  const f = fixture();
  f.fail();
  await f.commands.execute({ action: 'STOP_ALL', privacyRevision: 2 });
  assert.deepEqual(f.calls, ['load', ['save', []], ['send', 1, 'STOP', {}], ['save', []], 'arm']);
  assert.equal(f.state.sessions[1].mode, 'running');
  assert.match(f.state.sessions[1].reason, /не подтверждена/);
});

test('RESUME requires renewed authorization before saving or sending', async () => {
  const f = fixture();
  f.deny();
  await assert.rejects(f.commands.execute({ action: 'RESUME', ids: [1], privacyRevision: 2 }));
  assert.deepEqual(f.calls, ['load']);
});

test('LOG validates route and returns at most 1000 entries without saving', async () => {
  const f = fixture();
  const result = await f.commands.execute({
    action: 'LOG',
    id: 1,
    route: '/c/first',
    privacyRevision: 2,
  });
  assert.equal(result.logs.length, 1000);
  assert.equal(result.logs[0], 2);
  assert.deepEqual(f.calls, ['load', ['route', 1, '/c/first'], ['send', 1, 'STATUS', null]]);
});

test('malformed or rejected stop replies do not mark a live session as stopped', async () => {
  for (const reply of [null, true, [], {}, { mode: 'stopped', rejected: true }]) {
    const f = fixture();
    f.reply(reply);
    await f.commands.execute({ action: 'STOP_ALL', privacyRevision: 2 });
    assert.equal(f.state.sessions[1].mode, 'running');
    assert.match(f.state.sessions[1].reason, /не подтверждена/);
    assert.equal(f.calls.includes('record'), false);
  }
});
