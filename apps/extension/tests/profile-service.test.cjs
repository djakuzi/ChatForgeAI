const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = [
  'src/app/domain/settings/settings.ts',
  'src/app/domain/sessions/model.js',
  'src/app/domain/profile/service.js',
]
  .map(readRuntimeSource)
  .join('\n');

function fixture() {
  const calls = [];
  let url = 'https://chatgpt.com/';
  let failure;
  const { create, defaults } = vm.runInNewContext(
    source + '\n({ create: createProfileService, defaults: DEFAULTS })',
    { URL },
  );
  const prefs = { settings: defaults, profiles: {}, presets: {} };
  const state = { tempProfiles: {} };
  const service = create({
    async target(id, route) {
      if (new URL(url).pathname !== route) throw Error('Stale route');
      return { id, url };
    },
    preferences: async () => prefs,
    async persist(changes) {
      if (failure) throw failure;
      calls.push(JSON.parse(JSON.stringify(changes)));
    },
  });
  return {
    service,
    prefs,
    state,
    calls,
    navigate: (next) => (url = next),
    fail: (error) => (failure = error),
  };
}

test('temporary profile stays local to the tab and stale routes cannot change it', async () => {
  const f = fixture();
  await f.service.updateChat(f.state, f.prefs, {
    id: 7,
    route: '/',
    name: ' Draft ',
    inherit: true,
  });
  assert.equal(f.state.tempProfiles['tab:7'].name, 'Draft');
  assert.equal(f.state.tempProfiles['tab:7'].settings, null);
  assert.equal(f.calls.length, 0);
  f.navigate('https://chatgpt.com/c/other');
  await assert.rejects(
    f.service.updateChat(f.state, f.prefs, { id: 7, route: '/', remove: true }),
    /Stale route/,
  );
  assert.equal(f.state.tempProfiles['tab:7'].name, 'Draft');
});

test('promotion preserves an existing canonical profile and ignores a different runtime', async () => {
  const f = fixture();
  f.state.tempProfiles['tab:7'] = { name: 'Temp', route: '/' };
  f.prefs.profiles['chat:final'] = { name: 'Existing', route: '/c/final' };
  const previous = { instanceId: 'old', route: '/', mode: 'running' };
  const next = { instanceId: 'new', route: '/c/final', mode: 'running' };
  await f.service.promoteTemporary(f.state, 7, previous, next);
  assert.ok(f.state.tempProfiles['tab:7']);
  await f.service.promoteTemporary(f.state, 7, previous, { ...next, instanceId: 'old' });
  assert.equal(f.state.tempProfiles['tab:7'], undefined);
  assert.equal(f.prefs.profiles['chat:final'].name, 'Existing');
  assert.equal(f.calls.length, 0);
});

test('failed protected promotion does not delete the temporary profile', async () => {
  const f = fixture();
  f.state.tempProfiles['tab:7'] = { name: 'Temp', route: '/' };
  const previous = { instanceId: 'same', route: '/', mode: 'running' };
  const next = { instanceId: 'same', route: '/c/final', mode: 'running' };
  const failure = Error('Access revoked');
  f.fail(failure);
  await assert.rejects(
    f.service.promoteTemporary(f.state, 7, previous, next),
    (error) => error === failure,
  );
  assert.equal(f.state.tempProfiles['tab:7'].name, 'Temp');
});

test('preset rename preserves the saved settings and rejects collisions', async () => {
  const f = fixture();
  const saved = { message: 'Keep' };
  f.prefs.presets = { First: saved, Second: {} };
  await assert.rejects(
    f.service.savePreset(f.prefs, { name: 'Second', previousName: 'First' }),
    /уже существует/,
  );
  await f.service.savePreset(f.prefs, { name: 'Renamed', previousName: 'First' });
  assert.equal(f.prefs.presets.Renamed, saved);
  assert.equal(f.prefs.presets.First, undefined);
  assert.deepEqual(f.calls, [{ savedProfiles: { Renamed: saved, Second: {} } }]);
});

test('resolved profile settings inherit defaults without altering the saved preset', () => {
  const f = fixture();
  f.prefs.profiles['chat:final'] = { name: 'Custom', settings: { delay: 2000 }, route: '/c/final' };
  const settings = f.service.resolveSettings(f.state, f.prefs, 'chat:final');
  assert.equal(settings.delay, 2000);
  assert.equal(settings.message, f.prefs.settings.message);
  assert.notEqual(settings, f.prefs.profiles['chat:final'].settings);
  assert.deepEqual(f.prefs.profiles['chat:final'].settings, { delay: 2000 });
});
