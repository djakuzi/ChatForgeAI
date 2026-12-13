'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/core/integrations/github/client.ts');
const createClient = vm.runInNewContext(source + '\ncreateGitHubRepositoryClient', { AbortSignal });

test('Core GitHub client works independently of Orchestrator models', async () => {
  const calls = [];
  const response = { status: 404, ok: false };
  const client = createClient('owner/repo', async (url, options) => {
    calls.push({ url, options });
    return response;
  });
  assert.equal(await client.latestRelease(), response);
  await client.metadata();
  await client.releases();
  await client.tags();
  await client.tagRef('v1.0.0');
  await client.releaseByTag('v1.0.0');
  await client.annotatedTag('a'.repeat(40));
  await client.workflowRuns('verify.yml', 'b'.repeat(40));
  const base = 'https://api.github.com/repos/owner/repo';
  assert.deepEqual(
    calls.map(({ url }) => url),
    [
      base + '/releases/latest',
      base,
      base + '/releases?per_page=1',
      base + '/tags?per_page=1',
      base + '/git/ref/tags/v1.0.0',
      base + '/releases/tags/v1.0.0',
      base + '/git/tags/' + 'a'.repeat(40),
      base +
        '/actions/workflows/verify.yml/runs?head_sha=' +
        'b'.repeat(40) +
        '&event=push&per_page=100',
    ],
  );
  for (const { options } of calls) {
    assert.equal(options.method, 'GET');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.body, undefined);
    assert.equal(options.headers, undefined);
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.signal, calls[0].options.signal);
  }
  assert.equal(Object.isFrozen(client), true);
  assert.equal(client.request, undefined);
});

test('invalid repository and dot segments are rejected without a request', () => {
  let calls = 0;
  const request = () => calls++;
  for (const repository of ['owner/..', 'owner/.', 'https://example.com/x', 'owner/a/b', '']) {
    assert.throws(() => createClient(repository, request), /repository/);
  }
  const client = createClient('owner/repo', request);
  assert.throws(() => client.tagRef('..'), /segment/);
  assert.throws(() => client.releaseByTag('.'), /segment/);
  assert.equal(calls, 0);
});

test('client encodes dynamic segments and propagates transport errors without retry', async () => {
  const calls = [];
  const failure = Error('offline');
  const client = createClient('owner/repo', async (url) => {
    calls.push(url);
    throw failure;
  });
  await assert.rejects(client.workflowRuns('a/b.yml', 'abc&x=1'), (error) => error === failure);
  assert.deepEqual(calls, [
    'https://api.github.com/repos/owner/repo/actions/workflows/a%2Fb.yml/runs?head_sha=abc%26x%3D1&event=push&per_page=100',
  ]);
});
