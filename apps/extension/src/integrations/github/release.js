'use strict';

async function orchestratorVerifyGitHub(task, request = fetch) {
  const repository = orchestratorGitHubRepo(task.config.githubRepo);
  const tag = orchestratorReleaseTag(task.releaseTag);
  const workflows = orchestratorWorkflows(task.config.githubWorkflows, repository);
  if (!repository || !/^[a-f0-9]{40}$/.test(task.approvedRevision || ''))
    throw Error('Missing GitHub verification configuration');
  if (task.revision !== task.approvedRevision) throw Error('Unapproved release revision');
  const base = 'https://api.github.com/repos/' + repository;
  const signal = AbortSignal.timeout(15000);
  async function get(suffix) {
    const response = await request(base + suffix, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      signal,
    });
    if (!response.ok) throw Error('GitHub verification HTTP ' + response.status);
    return response.json();
  }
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
  const checks = await Promise.all(
    workflows.map(async (file) => {
      const data = await get(
        '/actions/workflows/' +
          encodeURIComponent(file) +
          '/runs?head_sha=' +
          object.sha +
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
            run.head_sha !== object.sha ||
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
