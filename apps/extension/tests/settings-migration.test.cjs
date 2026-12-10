'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const context = vm.createContext({});
vm.runInContext(
  fs.readFileSync(path.join(__dirname, '../src/platform/chrome/settings-migration.js'), 'utf8'),
  context,
);
const create = vm.runInContext('createSettingsMigration', context);

function fixture(initial) {
  let source = initial;
  let staged;
  let reads = 0;
  let writes = 0;
  let allowed = true;
  let fail = false;
  let changeDuringWrite;
  let queue = Promise.resolve();
  const defaults = { message: 'Дальше', delay: 3000, theme: 'system' };
  const validate = (value) =>
    typeof value.message !== 'string' || !Number.isInteger(value.delay) ? 'invalid' : null;
  const storage = {
    async get() {
      if (!allowed) throw Error('Vault access not authorized');
      return structuredClone(staged);
    },
    async set(_namespace, _id, value) {
      if (fail) throw Error('Write failed');
      writes++;
      staged = structuredClone(value);
      if (changeDuringWrite) source = changeDuringWrite;
    },
  };
  const readLegacy = async () => {
    reads++;
    return structuredClone(source);
  };
  const locks = {
    request(_name, action) {
      const result = queue.then(action);
      queue = result.catch(() => {});
      return result;
    },
  };
  return {
    migration: () => create(storage, readLegacy, defaults, validate, locks),
    source: () => source,
    staged: () => staged,
    reads: () => reads,
    writes: () => writes,
    change(value) {
      source = value;
    },
    changeOnWrite(value) {
      changeDuringWrite = value;
    },
    deny() {
      allowed = false;
    },
    failWrite() {
      fail = true;
    },
  };
}

test('settings staging preserves user fields and fills missing defaults', async () => {
  const initial = { message: 'Приватная инструкция', delay: 42 };
  const model = fixture(initial);
  await model.migration().prepare();
  assert.deepEqual(model.source(), initial);
  assert.deepEqual(model.staged(), {
    version: 1,
    sourcePresent: true,
    settings: { ...initial, theme: 'system' },
  });
});

test('settings staging is idempotent under concurrent calls', async () => {
  const model = fixture({ message: 'custom' });
  await Promise.all(Array.from({ length: 12 }, () => model.migration().prepare()));
  assert.equal(model.writes(), 1);
});

test('settings staging distinguishes fresh installation from existing defaults', async () => {
  const model = fixture(undefined);
  const result = await model.migration().prepare();
  assert.equal(result.sourcePresent, false);
  assert.equal(model.source(), undefined);
  assert.equal(model.staged().settings.delay, 3000);
});

test('settings staging rejects invalid and unknown fields without writing', async () => {
  for (const value of [null, [], { delay: 'bad' }, { unknown: true }]) {
    const model = fixture(value);
    await assert.rejects(model.migration().prepare(), /legacy settings/);
    assert.equal(model.writes(), 0);
    assert.deepEqual(model.source(), value);
  }
});

test('settings staging does not overwrite staged data after a legacy edit', async () => {
  const model = fixture({ message: 'old' });
  await model.migration().prepare();
  model.change({ message: 'new' });
  await assert.rejects(model.migration().prepare(), /changed after staging/);
  assert.equal(model.staged().settings.message, 'old');
  assert.equal(model.source().message, 'new');
});

test('settings staging detects an edit during the staging write', async () => {
  const model = fixture({ message: 'old' });
  model.changeOnWrite({ message: 'new' });
  await assert.rejects(model.migration().prepare(), /changed during staging/);
  assert.equal(model.source().message, 'new');
  assert.equal(model.staged().settings.message, 'old');
});

test('settings staging never reads legacy data when access is denied', async () => {
  const model = fixture({ message: 'private' });
  model.deny();
  await assert.rejects(model.migration().prepare(), /not authorized/);
  assert.equal(model.reads(), 0);
  assert.equal(model.writes(), 0);
});

test('settings staging leaves legacy data intact after a failed write', async () => {
  const model = fixture({ message: 'private' });
  model.failWrite();
  await assert.rejects(model.migration().prepare(), /Write failed/);
  assert.equal(model.staged(), undefined);
  assert.equal(model.source().message, 'private');
});
