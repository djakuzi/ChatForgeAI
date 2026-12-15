'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { createDashboardRefresh } = loadTestModule('src/app/view/dashboard/dashboard-refresh.ts');

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

test('a refresh requested during LIST waits for a new coalesced read', async () => {
  const started = [deferred(), deferred()];
  const reads = [deferred(), deferred()];
  let calls = 0;
  let completed = false;
  const refresh = createDashboardRefresh(() => {
    const index = calls++;
    started[index].resolve();
    return reads[index].promise;
  });

  const first = refresh();
  await started[0].promise;
  const second = refresh();
  const third = refresh();
  assert.equal(second, third);
  second.then(() => {
    completed = true;
  });
  assert.equal(calls, 1);
  reads[0].resolve();
  await first;
  await started[1].promise;
  assert.equal(calls, 2);
  assert.equal(completed, false);
  reads[1].resolve();
  await Promise.all([second, third]);
  assert.equal(completed, true);
  assert.equal(calls, 2);
});

test('a requested follow-up survives a rejected read without replaying it', async () => {
  const read = deferred();
  let calls = 0;
  const refresh = createDashboardRefresh(() => {
    calls += 1;
    return calls === 1 ? read.promise : Promise.resolve();
  });

  const first = refresh();
  const second = refresh();
  const rejected = assert.rejects(first, /LIST failed/);
  read.reject(Error('LIST failed'));
  await rejected;
  await second;
  assert.equal(calls, 2);
  await refresh();
  assert.equal(calls, 3);
});
