'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

const source =
  fs.readFileSync('src/core/orchestrator/model.js', 'utf8') +
  '\n' +
  fs.readFileSync('src/integrations/github/release.js', 'utf8');
const verify = vm.runInNewContext(source + '\norchestratorVerifyGitHub', { AbortSignal });
const sha = 'a'.repeat(40);
const tagSha = 'b'.repeat(40);
const tag = 'v1.0.0';
const task = {
  config: { githubRepo: 'owner/repo' },
  releaseTag: tag,
  revision: sha,
  approvedRevision: sha,
  createdAt: Date.parse('2026-01-01T00:00:00Z'),
};

function fixture(overrides = {}) {
  const calls = [];
  const base = 'https://api.github.com/repos/owner/repo';
  const responses = {
    '/releases/tags/v1.0.0': {
      tag_name: tag,
      draft: false,
      published_at: '2026-01-02T00:00:00Z',
    },
    '/git/ref/tags/v1.0.0': {
      ref: 'refs/tags/v1.0.0',
      object: { type: 'tag', sha: tagSha },
    },
    ['/git/tags/' + tagSha]: { sha: tagSha, object: { type: 'commit', sha } },
    ...overrides,
  };
  return {
    calls,
    request: async (url, options) => {
      assert.ok(url.startsWith(base + '/'));
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'error');
      const key = url.slice(base.length);
      calls.push(key);
      const data = responses[key];
      return { ok: Boolean(data), status: data ? 200 : 404, json: async () => data };
    },
  };
}

test('published annotated tag resolves to the exact approved revision', async () => {
  const { calls, request } = fixture();
  const result = await verify(task, request);
  assert.equal(result.method, 'github');
  assert.equal(result.revision, sha);
  assert.equal(result.tag, tag);
  assert.equal(calls.length, 3);
});

test('lightweight tag is accepted without requesting an annotated object', async () => {
  const { calls, request } = fixture({
    '/git/ref/tags/v1.0.0': { ref: 'refs/tags/v1.0.0', object: { type: 'commit', sha } },
  });
  assert.equal((await verify(task, request)).revision, sha);
  assert.equal(calls.length, 2);
});

test('wrong commit, unpublished release and network errors do not verify', async () => {
  const wrong = fixture({
    ['/git/tags/' + tagSha]: {
      sha: tagSha,
      object: { type: 'commit', sha: 'c'.repeat(40) },
    },
  });
  await assert.rejects(verify(task, wrong.request), /approved commit/);
  const draft = fixture({
    '/releases/tags/v1.0.0': { tag_name: tag, draft: true, published_at: null },
  });
  await assert.rejects(verify(task, draft.request), /not published/);
  await assert.rejects(verify(task, fixture({ '/releases/tags/v1.0.0': null }).request), /404/);
});

test('old releases and unsafe repository or tag paths are rejected', async () => {
  const { request } = fixture({
    '/releases/tags/v1.0.0': {
      tag_name: tag,
      draft: false,
      published_at: '2025-01-01T00:00:00Z',
    },
  });
  await assert.rejects(verify(task, request), /predates/);
  await assert.rejects(verify({ ...task, releaseTag: '../other' }, request), /tag/);
  await assert.rejects(
    verify({ ...task, config: { githubRepo: 'owner/..' } }, request),
    /repository/,
  );
});
