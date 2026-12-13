'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { sameTurn } = loadTestModule('src/app/domain/automation/turn.ts');

test('turn identity requires route, key and conversation identity', () => {
  const turn = { route: { path: '/c/a', id: 'a' }, key: 'one', id: 'a' };
  assert.equal(sameTurn(turn, { ...turn }), true);
  assert.equal(sameTurn(turn, { ...turn, key: 'two' }), false);
  assert.equal(sameTurn(turn, { ...turn, id: 'b' }), false);
  assert.equal(sameTurn(turn, { ...turn, route: { path: '/c/b', id: 'b' } }), false);
  assert.equal(sameTurn({ ...turn, id: 'local-chatgpt:x' }, turn), true);
  const other = loadTestModule('src/app/domain/automation/turn.ts');
  assert.notEqual(other.sameTurn, sameTurn);
  assert.equal(other.sameTurn(turn, { ...turn }), true);
});
