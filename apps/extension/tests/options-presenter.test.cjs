'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { DEFAULTS } = loadTestModule('src/app/domain/settings/settings.ts');
const { createOptionsPresenter } = loadTestModule(
  'src/app/view/options/options-presenter.ts',
);

function fixture() {
  let active = true;
  let revision = 7;
  const calls = [];
  const settings = { ...DEFAULTS, smartDisabledMarkers: ['TASK_WAITING'] };
  const page = { check: async () => active, active: () => active };
  const presenter = createOptionsPresenter(page, async (operation) => {
    calls.push(JSON.parse(JSON.stringify(operation)));
    if (operation.action === 'set') revision++;
    return { settings, revision };
  });
  return { presenter, settings, calls, halt: () => (active = false) };
}

test('Options presenter loads and preserves hidden markers until an explicit reset', async () => {
  const { presenter, settings } = fixture();
  const loaded = await presenter.load();
  const fields = Object.fromEntries(
    presenter
      .fill(loaded)
      .map(([name, value]) => [name, { value: String(value), checked: value === true }]),
  );
  assert.deepEqual([...presenter.read(fields).smartDisabledMarkers], settings.smartDisabledMarkers);
  presenter.fill(DEFAULTS);
  assert.deepEqual([...presenter.read(fields).smartDisabledMarkers], []);
});

test('Options presenter requires a loaded revision and uses each confirmed save revision', async () => {
  const { presenter, settings, calls } = fixture();
  assert.equal(await presenter.canSubmit(), false);
  assert.equal(await presenter.save(settings), false);
  assert.equal(calls.length, 0);
  await presenter.load();
  assert.equal(await presenter.canSubmit(), true);
  assert.equal(await presenter.save(settings), true);
  assert.equal(await presenter.save(settings), true);
  assert.deepEqual(
    calls.map((call) => [call.action, call.expectedRevision]),
    [
      ['get', undefined],
      ['set', 7],
      ['set', 8],
    ],
  );
});

test('Options presenter never loads or writes after admission is halted', async () => {
  const { presenter, settings, calls, halt } = fixture();
  await presenter.load();
  halt();
  assert.equal(await presenter.load(), null);
  assert.equal(await presenter.canSubmit(), false);
  assert.equal(await presenter.save(settings), false);
  assert.equal(calls.length, 1);
});

test('Options presenter does not expose a late load after consent is revoked', async () => {
  let active = true;
  const started = Promise.withResolvers();
  const response = Promise.withResolvers();
  const presenter = createOptionsPresenter(
    { check: async () => active, active: () => active },
    () => {
      started.resolve();
      return response.promise;
    },
  );
  const pending = presenter.load();
  await started.promise;
  active = false;
  response.resolve({ settings: DEFAULTS, revision: 3 });
  assert.equal(await pending, null);
  assert.equal(await presenter.canSubmit(), false);
});

test('Options presenter does not replay a failed save or advance its revision', async () => {
  const calls = [];
  const presenter = createOptionsPresenter(
    { check: async () => true, active: () => true },
    async (operation) => {
      calls.push(operation);
      if (operation.action === 'set') throw Error('Conflict');
      return { settings: DEFAULTS, revision: 2 };
    },
  );
  await presenter.load();
  await assert.rejects(() => presenter.save(DEFAULTS), /Conflict/);
  assert.equal(calls.length, 2);
  await assert.rejects(() => presenter.save(DEFAULTS), /Conflict/);
  assert.equal(calls.length, 3);
  assert.equal(calls[1].expectedRevision, 2);
  assert.equal(calls[2].expectedRevision, 2);
});
