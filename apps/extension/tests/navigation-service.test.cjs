const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/app/domain/automation/runtime/navigation.ts');
const createService = vm.runInNewContext(source + '\ncreateNavigationService');
const clone = (value) => JSON.parse(JSON.stringify(value));

function fixture() {
  const localId = 'local-chatgpt:1';
  const route = { id: localId, path: '/c/' + localId };
  const next = { id: 'canonical', path: '/c/canonical' };
  const state = {
    token: 'run',
    route,
    manual: null,
    creation: { path: route.path, key: null, expires: 1000 },
  };
  let now = 100;
  let attempt = null;
  let connected = true;
  let resolve;
  let reject;
  const calls = [];
  const preparations = [];
  const schedules = [];
  const stops = [];
  const releases = [];
  const bindings = [];
  const events = [];
  const node = { getAttribute: () => localId };
  const service = createService({
    getState: () => state,
    getTime: () => now,
    getArea: () => ({}),
    getAttempt: () => attempt,
    isCurrent: (own) => own === state.token,
    all: (_area, selector) =>
      connected ? (selector === 'thread' ? [node] : [{ closest: () => node }]) : [],
    selectors: { thread: 'thread', form: 'form', map: 'map' },
    cancelEffectCheck: () => events.push('cancel'),
    prepareMove(value, creation, previousLocalId) {
      preparations.push(clone({ value, creation, previousLocalId }));
      state.route = value;
      state.creation = creation;
      events.push('prepare');
    },
    bindPath: (value) => bindings.push(value),
    keyFor: (value) => 'chat:' + value.id,
    send(message) {
      calls.push(clone(message));
      return new Promise((done, fail) => {
        resolve = done;
        reject = fail;
      });
    },
    releaseLease: (own) => releases.push(own),
    setPhase: () => {},
    schedule: (when) => schedules.push(when),
    stop: (...args) => stops.push(args),
    add: () => {},
    refresh: () => events.push('refresh'),
  });
  return {
    service,
    state,
    next,
    calls,
    preparations,
    schedules,
    stops,
    releases,
    bindings,
    events,
    setNow: (value) => (now = value),
    disconnect: () => (connected = false),
    reserve: () => (attempt = { reservationStarted: true }),
    resolve: (value) => resolve(value),
    reject: (error) => reject(error),
  };
}

test('canonical transition requires DOM evidence and binds only after lease success', async () => {
  const f = fixture();
  const work = f.service.moveRoute(f.next);
  assert.equal(f.service.isMoving(), true);
  assert.deepEqual(f.events, ['cancel', 'prepare']);
  assert.deepEqual(f.calls, [{ type: 'LOCK_MOVE', key: 'chat:canonical', token: 'run' }]);
  assert.equal(f.preparations[0].previousLocalId, 'local-chatgpt:1');
  assert.equal(f.preparations[0].creation.path, f.next.path);
  assert.deepEqual(f.bindings, []);
  f.resolve({ ok: true });
  await work;
  assert.equal(f.service.isMoving(), false);
  assert.deepEqual(f.bindings, [f.next.path]);
  assert.deepEqual(f.events, ['cancel', 'prepare', 'refresh']);
});

test('first new-chat transition preserves a recent manual submission', async () => {
  const f = fixture();
  f.state.route = { id: null, path: '/' };
  f.state.manual = { path: '/', key: null, expires: 1000 };
  f.state.creation = null;
  f.disconnect();
  const work = f.service.moveRoute(f.next);
  assert.equal(f.preparations[0].previousLocalId, null);
  assert.equal(f.preparations[0].creation.expires, 1000);
  f.resolve({ ok: true });
  await work;
  assert.deepEqual(f.bindings, [f.next.path]);
});

test('unconnected candidate waits only until creation expires', async () => {
  const f = fixture();
  f.disconnect();
  f.setNow(950);
  await f.service.moveRoute(f.next);
  assert.deepEqual(f.schedules, [1000]);
  assert.equal(f.service.isMoving(), false);
  assert.equal(f.calls.length, 0);
  f.setNow(1000);
  await f.service.moveRoute(f.next);
  assert.equal(f.stops[0][1], 'navigation');
  assert.equal(f.calls.length, 0);
});

test('different project or unrelated canonical chat stops without transferring lease', async () => {
  const f = fixture();
  await f.service.moveRoute({ id: 'canonical', path: '/g/other/c/canonical' });
  assert.equal(f.stops[0][1], 'navigation');
  assert.equal(f.calls.length, 0);
  f.state.route = { id: 'another', path: '/c/another' };
  await f.service.moveRoute(f.next);
  assert.equal(f.stops[1][1], 'navigation');
  assert.equal(f.preparations.length, 0);
});

test('a reserved attempt cannot move to another route', async () => {
  const f = fixture();
  f.reserve();
  await f.service.moveRoute(f.next);
  assert.equal(f.stops.length, 1);
  assert.equal(f.calls.length, 0);
  assert.equal(f.preparations.length, 0);
  f.service.reset();
  assert.equal(f.service.isMoving(), false);
});

test('late successful lease transfer releases the old token without binding a new run', async () => {
  const f = fixture();
  const work = f.service.moveRoute(f.next);
  f.service.reset();
  f.state.token = 'new-run';
  f.resolve({ ok: true });
  await work;
  assert.deepEqual(f.releases, ['run']);
  assert.deepEqual(f.bindings, []);
  assert.equal(f.events.includes('refresh'), false);
  assert.equal(f.service.isMoving(), false);
});

test('failed or rejected lease transfer stops the current run without binding', async () => {
  const denied = fixture();
  const first = denied.service.moveRoute(denied.next);
  denied.resolve({ ok: false, reason: 'denied' });
  await first;
  assert.deepEqual(denied.stops, [['denied']]);
  assert.deepEqual(denied.bindings, []);
  const failed = fixture();
  const second = failed.service.moveRoute(failed.next);
  failed.reject(Error('Disconnected'));
  await second;
  assert.equal(failed.stops.length, 1);
  assert.deepEqual(failed.bindings, []);
});

test('missing active route or lease token stops before a route transfer', async () => {
  for (const field of ['route', 'token']) {
    const f = fixture();
    f.state[field] = null;
    await f.service.moveRoute(f.next);
    assert.equal(f.stops[0][1], 'navigation');
    assert.equal(f.calls.length, 0);
    assert.equal(f.preparations.length, 0);
    assert.equal(f.service.isMoving(), false);
  }
});
