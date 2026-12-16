const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { subscribe } = loadTestModule('src/core/platform/event.ts');

test('platform subscription preserves the event receiver and original listener', () => {
  const calls = [];
  const listener = () => {};
  const event = {
    addListener(value) {
      assert.equal(this, event);
      assert.equal(value, listener);
      calls.push('add');
    },
    removeListener(value) {
      assert.equal(this, event);
      assert.equal(value, listener);
      calls.push('remove');
    },
  };
  const dispose = subscribe(event, listener);
  assert.deepEqual(calls, ['add']);
  dispose();
  dispose();
  assert.deepEqual(calls, ['add', 'remove', 'remove']);
});

test('platform subscription propagates registration and disposal errors', () => {
  const failure = Error('Event unavailable');
  const fail = () => {
    throw failure;
  };
  const listener = () => {};
  assert.throws(
    () => subscribe({ addListener: fail }, listener),
    (error) => error === failure,
  );
  const dispose = subscribe({ addListener() {}, removeListener: fail }, listener);
  assert.throws(dispose, (error) => error === failure);
});
