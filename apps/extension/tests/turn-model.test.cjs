'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');

const context = vm.createContext({});
const source = readRuntimeSource('src/app/domain/automation/turn.ts');
vm.runInContext(source, context);
const sameTurn = context.sameTurn;

test('turn identity requires route, key and conversation identity', () => {
  const turn = { route: { path: '/c/a', id: 'a' }, key: 'one', id: 'a' };
  assert.equal(sameTurn(turn, { ...turn }), true);
  assert.equal(sameTurn(turn, { ...turn, key: 'two' }), false);
  assert.equal(sameTurn(turn, { ...turn, id: 'b' }), false);
  assert.equal(sameTurn(turn, { ...turn, route: { path: '/c/b', id: 'b' } }), false);
  assert.equal(sameTurn({ ...turn, id: 'local-chatgpt:x' }, turn), true);
  assert.doesNotThrow(() => vm.runInContext(source, context));
});
