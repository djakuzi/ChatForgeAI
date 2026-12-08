'use strict';

async function orchestratorVerifyBaseline(repository, input, request = fetch) {
  const repo = orchestratorGitHubRepo(repository);
  const plan = orchestratorReleasePlan(input);
  if (!repo) throw Error('Missing GitHub repository');
  const base = 'https://api.github.com/repos/' + repo;
  const options = {
    method: 'GET',
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  };
  const response = await request(base + '/releases/latest', options);
  if (plan.baseTag === null) {
    if (response.status !== 404)
      throw Error('First release requires no existing stable GitHub release');
    const metadata = await request(base, options);
    if (!metadata.ok) throw Error('GitHub repository HTTP ' + metadata.status);
    const info = await metadata.json();
    if (info.private !== false || info.full_name?.toLowerCase() !== repo.toLowerCase())
      throw Error('Cannot verify public GitHub repository identity');
    const releases = await request(base + '/releases?per_page=1', options);
    if (!releases.ok) throw Error('GitHub releases HTTP ' + releases.status);
    const published = await releases.json();
    if (!Array.isArray(published) || published.length)
      throw Error('First release requires an empty release history');
    const tags = await request(base + '/tags?per_page=1', options);
    if (tags.ok) {
      const existing = await tags.json();
      if (!Array.isArray(existing) || existing.length)
        throw Error('First release requires an empty tag history');
    } else {
      const error = tags.status === 409 ? await tags.json() : null;
      if (error?.message !== 'Git Repository is empty.')
        throw Error('GitHub tags HTTP ' + tags.status);
    }
    return {
      method: 'github',
      baseTag: null,
      targetTag: plan.targetTag,
      publishedAt: null,
      at: Date.now(),
    };
  }
  if (!response.ok) throw Error('GitHub baseline HTTP ' + response.status);
  const release = await response.json();
  if (
    release.draft !== false ||
    release.prerelease !== false ||
    !Number.isFinite(Date.parse(release.published_at))
  )
    throw Error('GitHub baseline is not a stable published release');
  if (release.tag_name !== plan.baseTag)
    throw Error('GitHub latest release differs from planned baseline: ' + release.tag_name);
  const target = await request(
    base + '/git/ref/tags/' + encodeURIComponent(plan.targetTag),
    options,
  );
  if (target.ok) throw Error('Planned release tag already exists');
  if (target.status !== 404) throw Error('GitHub target tag HTTP ' + target.status);
  return {
    method: 'github',
    baseTag: plan.baseTag,
    targetTag: plan.targetTag,
    publishedAt: release.published_at,
    at: Date.now(),
  };
}

function orchestratorGitHubReader(repository, request) {
  const base = 'https://api.github.com/repos/' + repository;
  const signal = AbortSignal.timeout(15000);
  return async function get(suffix) {
    const response = await request(base + suffix, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      signal,
    });
    if (!response.ok) throw Error('GitHub verification HTTP ' + response.status);
    return response.json();
  };
}

function orchestratorCheckWorkflows(repository, workflows, revision, get) {
  return Promise.all(
    workflows.map(async (file) => {
      const data = await get(
        '/actions/workflows/' +
          encodeURIComponent(file) +
          '/runs?head_sha=' +
          revision +
          '&event=push&per_page=100',
      );
      const runs = data.workflow_runs;
      if (
        !Array.isArray(runs) ||
        !runs.length ||
        data.total_count !== runs.length ||
        runs.length > 100 ||
        runs.some(
          (run) =>
            run.head_sha !== revision ||
            run.event !== 'push' ||
            !Number.isSafeInteger(run.run_number) ||
            !Number.isSafeInteger(run.id) ||
            !Number.isSafeInteger(run.run_attempt),
        )
      )
        throw Error('Missing or incomplete CI evidence: ' + file);
      const latest = [...runs].sort((a, b) => b.run_number - a.run_number)[0];
      if (latest.status !== 'completed' || latest.conclusion !== 'success')
        throw Error('Required CI workflow not successful: ' + file);
      return {
        file,
        runId: latest.id,
        attempt: latest.run_attempt,
        url: 'https://github.com/' + repository + '/actions/runs/' + latest.id,
        conclusion: latest.conclusion,
      };
    }),
  );
}

async function orchestratorVerifyPreflight(task, request = fetch) {
  const repository = orchestratorGitHubRepo(task.config.githubRepo);
  const workflows = orchestratorWorkflows(task.config.githubWorkflows, repository);
  const revision = task.approvedRevision;
  if (!repository || !/^[a-f0-9]{40}$/.test(revision || '') || revision !== task.revision)
    throw Error('Missing approved GitHub revision for CI preflight');
  const get = orchestratorGitHubReader(repository, request);
  const checks = await orchestratorCheckWorkflows(repository, workflows, revision, get);
  return { method: 'github', revision, checks, at: Date.now() };
}

async function orchestratorVerifyGitHub(task, request = fetch) {
  const repository = orchestratorGitHubRepo(task.config.githubRepo);
  const tag = orchestratorReleaseTag(task.releaseTag);
  const workflows = orchestratorWorkflows(task.config.githubWorkflows, repository);
  if (!repository || !/^[a-f0-9]{40}$/.test(task.approvedRevision || ''))
    throw Error('Missing GitHub verification configuration');
  if (task.revision !== task.approvedRevision) throw Error('Unapproved release revision');
  const get = orchestratorGitHubReader(repository, request);
  const release = await get('/releases/tags/' + encodeURIComponent(tag));
  if (release.tag_name !== tag || release.draft !== false || !release.published_at)
    throw Error('GitHub release is not published');
  const published = Date.parse(release.published_at);
  if (!Number.isFinite(published) || published < task.createdAt)
    throw Error('GitHub release predates this task');
  const ref = await get('/git/ref/tags/' + encodeURIComponent(tag));
  if (ref.ref !== 'refs/tags/' + tag) throw Error('GitHub tag reference differs');
  let object = ref.object;
  for (let depth = 0; object?.type === 'tag' && depth < 5; depth++) {
    if (!/^[a-f0-9]{40}$/.test(object.sha)) throw Error('Invalid GitHub tag object');
    const annotated = await get('/git/tags/' + object.sha);
    if (annotated.sha !== object.sha) throw Error('GitHub tag object differs');
    object = annotated.object;
  }
  if (object?.type !== 'commit' || object.sha !== task.approvedRevision)
    throw Error('Published GitHub tag does not match approved commit');
  const checks = await orchestratorCheckWorkflows(repository, workflows, object.sha, get);
  return {
    method: 'github',
    checks,
    evidence: 'https://github.com/' + repository + '/releases/tag/' + encodeURIComponent(tag),
    revision: object.sha,
    tag,
    publishedAt: release.published_at,
    at: Date.now(),
  };
}
