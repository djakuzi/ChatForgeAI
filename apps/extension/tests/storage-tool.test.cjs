const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

const source = [
  'src/core/platform/tool/storage/adapters/chrome-session.adapter.js',
  'src/core/platform/tool/storage/tool.js',
  'src/core/platform/tool/storage/index.js',
]
  .map((file) => fs.readFileSync(file, 'utf8'))
  .join('\n');

function fixture(session) {
  const storage = {
    session,
    get local() {
      throw Error('Persistent storage must not be accessed');
    },
  };
  return vm.runInNewContext(source + '\nToolStorage', { chrome: { storage } });
}

test('session records bind a single key and preserve missing values', async () => {
  const data = {};
  const tool = fixture({
    async get(key) {
      return { [key]: data[key] };
    },
    async set(value) {
      Object.assign(data, value);
    },
  });
  const lease = tool.createSessionRecord('locks');
  const manager = tool.createSessionRecord('manager');
  assert.equal(await lease.read(), undefined);
  const state = { revision: 1 };
  await manager.write(state);
  await lease.write(null);
  assert.equal(await lease.read(), null);
  assert.equal(await manager.read(), state);
  assert.deepEqual(data, { locks: null, manager: state });
  assert.throws(() => tool.createSessionRecord(''), /Storage key is required/);
});

test('session storage propagates failures and does not fall back', async () => {
  const failure = Error('Storage unavailable');
  const record = fixture({
    async get() {
      throw failure;
    },
    async set() {
      throw failure;
    },
  }).createSessionRecord('locks');
  await assert.rejects(record.read(), (error) => error === failure);
  await assert.rejects(record.write({}), (error) => error === failure);
});
