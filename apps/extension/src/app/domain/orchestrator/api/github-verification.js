'use strict';

// JSON is untrusted until the evidence checks below validate the fields in use.
/**
 * @param {unknown} value
 * @returns {Record<string, unknown> | null}
 */
function orchestratorVerificationRecord(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? /** @type {Record<string, unknown>} */ (value)
    : null;
}

/**
 * @param {unknown} repository
 * @param {unknown} input
 * @param {import('../../../../core/integrations/github/type').GitHubRequest} [request]
 * @returns {Promise<import('./github-verification.type').BaselineVerification>}
 */
async function orchestratorVerifyBaseline(repository, input, request = fetch) {
  const repo = orchestratorGitHubRepo(repository);
  const plan = orchestratorReleasePlan(input);
  if (!repo) throw Error('Missing GitHub repository');
  const client = createGitHubRepositoryClient(repo, request);
  const response = await client.latestRelease();
  if (plan.baseTag === null) {
    if (response.status !== 404)
      throw Error('First release requires no existing stable GitHub release');
    const metadata = await client.metadata();
    if (!metadata.ok) throw Error('GitHub repository HTTP ' + metadata.status);
    const info = orchestratorVerificationRecord(await metadata.json());
    if (
      info?.private !== false ||
      typeof info.full_name !== 'string' ||
      info.full_name.toLowerCase() !== repo.toLowerCase()
    )
      throw Error('Cannot verify public GitHub repository identity');
    const releases = await client.releases();
    if (!releases.ok) throw Error('GitHub releases HTTP ' + releases.status);
    const published = await releases.json();
    if (!Array.isArray(published) || published.length)
      throw Error('First release requires an empty release history');
    const tags = await client.tags();
    if (tags.ok) {
      const existing = await tags.json();
      if (!Array.isArray(existing) || existing.length)
        throw Error('First release requires an empty tag history');
    } else {
      const error = tags.status === 409 ? orchestratorVerificationRecord(await tags.json()) : null;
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
  const release = orchestratorVerificationRecord(await response.json());
  if (
    release?.draft !== false ||
    release.prerelease !== false ||
    typeof release.published_at !== 'string' ||
    !Number.isFinite(Date.parse(release.published_at))
  )
    throw Error('GitHub baseline is not a stable published release');
  if (release.tag_name !== plan.baseTag)
    throw Error('GitHub latest release differs from planned baseline: ' + release.tag_name);
  const target = await client.tagRef(plan.targetTag);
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

/**
 * @param {Promise<import('../../../../core/integrations/github/type').GitHubResponse>} pending
 */
async function readGitHubVerificationResponse(pending) {
  const response = await pending;
  if (!response.ok) throw Error('GitHub verification HTTP ' + response.status);
  return orchestratorVerificationRecord(await response.json());
}

/**
 * @param {string} repository
 * @param {string[]} workflows
 * @param {string} revision
 * @param {import('../../../../core/integrations/github/type').GitHubRepositoryClient} client
 * @returns {Promise<import('./github-verification.type').WorkflowEvidence[]>}
 */
function orchestratorCheckWorkflows(repository, workflows, revision, client) {
  return Promise.all(
    workflows.map(async (file) => {
      const data = await readGitHubVerificationResponse(client.workflowRuns(file, revision));
      const runs = data?.workflow_runs;
      if (
        !Array.isArray(runs) ||
        !runs.length ||
        data?.total_count !== runs.length ||
        runs.length > 100
      )
        throw Error('Missing or incomplete CI evidence: ' + file);
      const validated = runs.map((value) => {
        const run = orchestratorVerificationRecord(value);
        if (
          run?.head_sha !== revision ||
          run.event !== 'push' ||
          typeof run.run_number !== 'number' ||
          !Number.isSafeInteger(run.run_number) ||
          typeof run.id !== 'number' ||
          !Number.isSafeInteger(run.id) ||
          typeof run.run_attempt !== 'number' ||
          !Number.isSafeInteger(run.run_attempt)
        )
          throw Error('Missing or incomplete CI evidence: ' + file);
        return {
          runNumber: run.run_number,
          id: run.id,
          attempt: run.run_attempt,
          status: run.status,
          conclusion: run.conclusion,
        };
      });
      const latest = validated.sort((a, b) => b.runNumber - a.runNumber)[0];
      if (latest.status !== 'completed' || latest.conclusion !== 'success')
        throw Error('Required CI workflow not successful: ' + file);
      return {
        file,
        runId: latest.id,
        attempt: latest.attempt,
        url: 'https://github.com/' + repository + '/actions/runs/' + latest.id,
        conclusion: 'success',
      };
    }),
  );
}

/**
 * @param {import('./github-verification.type').GitHubPreflightTask} task
 * @param {import('../../../../core/integrations/github/type').GitHubRequest} [request]
 * @returns {Promise<import('./github-verification.type').PreflightVerification>}
 */
async function orchestratorVerifyPreflight(task, request = fetch) {
  const repository = orchestratorGitHubRepo(task.config.githubRepo);
  const workflows = orchestratorWorkflows(task.config.githubWorkflows, repository);
  const revision = task.approvedRevision;
  if (
    !repository ||
    typeof revision !== 'string' ||
    !/^[a-f0-9]{40}$/.test(revision) ||
    revision !== task.revision
  )
    throw Error('Missing approved GitHub revision for CI preflight');
  const client = createGitHubRepositoryClient(repository, request);
  const checks = await orchestratorCheckWorkflows(repository, workflows, revision, client);
  return { method: 'github', revision, checks, at: Date.now() };
}

/**
 * @param {import('./github-verification.type').GitHubReleaseTask} task
 * @param {import('../../../../core/integrations/github/type').GitHubRequest} [request]
 * @returns {Promise<import('./github-verification.type').ReleaseVerification>}
 */
async function orchestratorVerifyGitHub(task, request = fetch) {
  const repository = orchestratorGitHubRepo(task.config.githubRepo);
  const tag = orchestratorReleaseTag(task.releaseTag);
  const workflows = orchestratorWorkflows(task.config.githubWorkflows, repository);
  if (
    !repository ||
    typeof task.approvedRevision !== 'string' ||
    !/^[a-f0-9]{40}$/.test(task.approvedRevision)
  )
    throw Error('Missing GitHub verification configuration');
  if (task.revision !== task.approvedRevision) throw Error('Unapproved release revision');
  const client = createGitHubRepositoryClient(repository, request);
  const release = await readGitHubVerificationResponse(client.releaseByTag(tag));
  if (
    release?.tag_name !== tag ||
    release.draft !== false ||
    typeof release.published_at !== 'string' ||
    !release.published_at
  )
    throw Error('GitHub release is not published');
  const published = Date.parse(release.published_at);
  if (!Number.isFinite(published) || !Number.isFinite(task.createdAt) || published < task.createdAt)
    throw Error('GitHub release predates this task');
  const ref = await readGitHubVerificationResponse(client.tagRef(tag));
  if (ref?.ref !== 'refs/tags/' + tag) throw Error('GitHub tag reference differs');
  let object = orchestratorVerificationRecord(ref.object);
  for (let depth = 0; object?.type === 'tag' && depth < 5; depth++) {
    if (typeof object.sha !== 'string' || !/^[a-f0-9]{40}$/.test(object.sha))
      throw Error('Invalid GitHub tag object');
    const annotated = await readGitHubVerificationResponse(client.annotatedTag(object.sha));
    if (annotated?.sha !== object.sha) throw Error('GitHub tag object differs');
    object = orchestratorVerificationRecord(annotated.object);
  }
  if (object?.type !== 'commit' || object.sha !== task.approvedRevision)
    throw Error('Published GitHub tag does not match approved commit');
  const checks = await orchestratorCheckWorkflows(repository, workflows, object.sha, client);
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
