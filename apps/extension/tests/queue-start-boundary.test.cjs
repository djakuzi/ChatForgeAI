'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = [
  'src/app/domain/settings/settings.ts',
  'src/app/domain/sessions/model.ts',
  'src/app/domain/sessions/summary.ts',
  'src/app/domain/sessions/runtime/queue-execution.ts',
]
  .map(readRuntimeSource)
  .join('\n');
const create = vm.runInNewContext(source + '\ncreateQueueExecutionService', { URL });

function fixture(reply) {
  const state = {
    sessions: {},
    queue: [{ id: 1, route: '/c/chat', settings: {}, privacyRevision: 2 }],
    nextAt: 0,
    revision: 0,
  };
  const events = [];
  let allowed = true;
  const execution = create({
    repository: {
      load: async () => state,
      async save() {
        events.push(['save', state.queue.length]);
      },
    },
    preferences: async () => ({ config: { limit: 1, stagger: 0 } }),
    profiles: {},
    sessions: {
      async record(_state, id, status) {
        events.push(['record', id, status]);
      },
    },
    scheduler: {
      async arm() {
        events.push(['arm']);
      },
    },
    chatRuntime: {
      async requireRoute() {
        events.push(['route']);
      },
      async connect() {
        events.push(['connect']);
      },
      async send() {
        events.push(['send']);
        return reply;
      },
    },
    permissionTool: { contains: async () => true },
    admission: {
      capture: async () => 2,
      authorize: async () => allowed,
    },
    isStopping: () => false,
  });
  return { execution, events, state, deny: () => (allowed = false) };
}

test('queue persists removal before sending and treats malformed replies as uncertain', async () => {
  for (const reply of [null, true, 'running', [], {}, { mode: 'unknown' }, { rejected: true }]) {
    const f = fixture(reply);
    await f.execution.pump();
    assert.deepEqual(f.events[0], ['save', 0]);
    assert.deepEqual(f.events.slice(1, 5), [['route'], ['connect'], ['route'], ['send']]);
    const record = f.events[5][2];
    assert.equal(record.stopCode, 'start_unconfirmed');
    assert.equal(record.attemptUncertain, true);
    assert.equal(f.state.queue.length, 0);
    assert.deepEqual(f.events.slice(-2), [['save', 0], ['arm']]);
  }
});

test('denied admission after connection cannot send or replay the consumed start', async () => {
  const f = fixture({ mode: 'running' });
  f.deny();
  await f.execution.pump();
  assert.equal(
    f.events.some(([event]) => event === 'send'),
    false,
  );
  assert.equal(f.state.queue.length, 0);
  await f.execution.pump();
  assert.equal(
    f.events.some(([event]) => event === 'send'),
    false,
  );
  assert.equal(f.events.filter(([event]) => event === 'record').length, 1);
});
