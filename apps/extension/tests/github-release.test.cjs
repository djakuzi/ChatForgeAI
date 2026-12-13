'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const { test } = require('node:test');
const vm = require('node:vm');

const source =
  fs.readFileSync('src/app/domain/orchestrator/release-model.js', 'utf8') +
  '\n' +
  readRuntimeSource('src/core/integrations/github/client.ts') +
  '\n' +
  fs.readFileSync('src/app/domain/orchestrator/api/github-verification.js', 'utf8');
const verify = vm.runInNewContext(source + '\norchestratorVerifyGitHub', { AbortSignal });
const preflight = vm.runInNewContext(source + '\norchestratorVerifyPreflight', { AbortSignal });
const verifyBaseline = vm.runInNewContext(source + '\norchestratorVerifyBaseline', {
  AbortSignal,
});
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
      assert.ok(url === base || url.startsWith(base + '/'));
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

const workflowPath =
  '/actions/workflows/verify.yml/runs?head_sha=' + sha + '&event=push&per_page=100';
const ciTask = { ...task, config: { ...task.config, githubWorkflows: ['verify.yml'] } };
const passedRun = {
  head_sha: sha,
  event: 'push',
  run_number: 1,
  id: 123,
  run_attempt: 1,
  status: 'completed',
  conclusion: 'success',
};

test('required workflow records exact commit and successful run evidence', async () => {
  const { request } = fixture({
    [workflowPath]: { total_count: 1, workflow_runs: [passedRun] },
  });
  const result = await verify(ciTask, request);
  assert.equal(result.checks.length, 1);
  assert.equal(result.checks[0].runId, 123);
  assert.equal(result.checks[0].file, 'verify.yml');
});

test('missing, incomplete, failed or pending CI blocks completion', async () => {
  for (const data of [
    { total_count: 0, workflow_runs: [] },
    { total_count: 2, workflow_runs: [passedRun] },
    { total_count: 1, workflow_runs: [{ ...passedRun, head_sha: tagSha }] },
    {
      total_count: 2,
      workflow_runs: [
        passedRun,
        { ...passedRun, run_number: 2, id: 124, status: 'in_progress', conclusion: null },
      ],
    },
    { total_count: 1, workflow_runs: [{ ...passedRun, conclusion: 'failure' }] },
  ]) {
    await assert.rejects(verify(ciTask, fixture({ [workflowPath]: data }).request), /CI/);
  }
});

test('invalid required workflow filenames and duplicates fail closed', async () => {
  for (const files of [['../verify.yml'], ['verify.yml', 'verify.yml'], ['not-yaml']]) {
    const input = { ...task, config: { ...task.config, githubWorkflows: files } };
    await assert.rejects(verify(input, fixture().request), /workflow/);
  }
});

const baselinePlan = { baseTag: 'v1.0.0', bump: 'minor' };
const stableRelease = {
  tag_name: 'v1.0.0',
  draft: false,
  prerelease: false,
  published_at: '2026-01-02T00:00:00Z',
};

test('SemVer baseline requires GitHub latest stable release and an unused target tag', async () => {
  const { request, calls } = fixture({ '/releases/latest': stableRelease });
  const result = await verifyBaseline('owner/repo', baselinePlan, request);
  assert.equal(result.baseTag, 'v1.0.0');
  assert.equal(result.targetTag, 'v1.1.0');
  assert.deepEqual(calls, ['/releases/latest', '/git/ref/tags/v1.1.0']);
});

test('SemVer baseline rejects stale releases, prereleases and existing target tags', async () => {
  for (const release of [
    { ...stableRelease, tag_name: 'v1.0.1' },
    { ...stableRelease, prerelease: true },
    { ...stableRelease, draft: true },
    { ...stableRelease, published_at: null },
  ]) {
    await assert.rejects(
      verifyBaseline('owner/repo', baselinePlan, fixture({ '/releases/latest': release }).request),
      /baseline/,
    );
  }
  await assert.rejects(
    verifyBaseline(
      'owner/repo',
      baselinePlan,
      fixture({
        '/releases/latest': stableRelease,
        '/git/ref/tags/v1.1.0': { ref: 'refs/tags/v1.1.0' },
      }).request,
    ),
    /already exists/,
  );
  await assert.rejects(verifyBaseline('owner/repo', baselinePlan, fixture().request), /404/);
});

test('preflight checks only approved revision workflows before a release exists', async () => {
  const { request, calls } = fixture({
    [workflowPath]: { total_count: 1, workflow_runs: [passedRun] },
  });
  const result = await preflight({ ...ciTask, releaseTag: null }, request);
  assert.equal(result.revision, sha);
  assert.equal(result.checks[0].runId, 123);
  assert.deepEqual(calls, [workflowPath]);
  await assert.rejects(preflight({ ...ciTask, approvedRevision: tagSha }, request), /approved/);
  await assert.rejects(
    preflight(
      ciTask,
      fixture({
        [workflowPath]: {
          total_count: 1,
          workflow_runs: [{ ...passedRun, status: 'in_progress', conclusion: null }],
        },
      }).request,
    ),
    /CI/,
  );
});

test('first release requires a verified public repository with no tags or releases', async () => {
  const plan = { baseTag: null, initialTag: 'v0.1.0', bump: 'minor' };
  const clean = {
    '': { full_name: 'owner/repo', private: false },
    '/releases?per_page=1': [],
    '/tags?per_page=1': [],
  };
  const verified = await verifyBaseline('owner/repo', plan, fixture(clean).request);
  assert.equal(verified.baseTag, null);
  assert.equal(verified.targetTag, 'v0.1.0');
  const empty = fixture(clean).request;
  const emptyVerified = await verifyBaseline('owner/repo', plan, async (url, options) =>
    url.endsWith('/tags?per_page=1')
      ? { ok: false, status: 409, json: async () => ({ message: 'Git Repository is empty.' }) }
      : empty(url, options),
  );
  assert.equal(emptyVerified.targetTag, 'v0.1.0');
  for (const override of [
    { '/releases/latest': stableRelease },
    { '': { full_name: 'other/repo', private: false } },
    { '/releases?per_page=1': [{ tag_name: 'v0.0.1' }] },
    { '/tags?per_page=1': [{ name: 'v0.0.1' }] },
  ]) {
    await assert.rejects(
      verifyBaseline('owner/repo', plan, fixture({ ...clean, ...override }).request),
    );
  }
  await assert.rejects(
    verifyBaseline(
      'owner/repo',
      plan,
      fixture({ ...clean, '/tags?per_page=1': undefined }).request,
    ),
    /404/,
  );
});

test('malformed GitHub response fields cannot become release or CI evidence', async () => {
  for (const published_at of [20260102, true, {}, ['2026-01-02T00:00:00Z']]) {
    const f = fixture({
      '/releases/tags/v1.0.0': { tag_name: tag, draft: false, published_at },
    });
    await assert.rejects(verify(task, f.request), /not published/);
  }
  for (const run of [null, { ...passedRun, id: '123' }, { ...passedRun, run_attempt: 1.5 }]) {
    const f = fixture({ [workflowPath]: { total_count: 1, workflow_runs: [run] } });
    await assert.rejects(preflight(ciTask, f.request), /CI/);
  }
  const badRef = fixture({
    '/git/ref/tags/v1.0.0': { ref: 'refs/tags/v1.0.0', object: ['commit', sha] },
  });
  await assert.rejects(verify(task, badRef.request), /approved commit/);
  await assert.rejects(verify({ ...task, createdAt: NaN }, fixture().request), /predates/);
});
