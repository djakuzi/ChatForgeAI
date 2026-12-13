'use strict';

// A read-only client for one public GitHub repository. No application models or task data.
/**
 * @param {string} repository
 * @param {import('./type').GitHubRequest} [request]
 * @returns {import('./type').GitHubRepositoryClient}
 */
function createGitHubRepositoryClient(repository, request = fetch) {
  if (
    typeof repository !== 'string' ||
    !/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(repository) ||
    ['.', '..'].includes(repository.split('/')[1]) ||
    repository.length > 200
  )
    throw Error('Invalid GitHub repository');

  const base = 'https://api.github.com/repos/' + repository;
  const signal = AbortSignal.timeout(15000);
  /** @param {string} suffix */
  const get = (suffix) =>
    request(base + suffix, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      signal,
    });

  /** @param {string} value */
  function segment(value) {
    if (typeof value !== 'string' || !value || value === '.' || value === '..')
      throw Error('Invalid GitHub path segment');
    return encodeURIComponent(value);
  }

  return Object.freeze({
    latestRelease: () => get('/releases/latest'),
    metadata: () => get(''),
    releases: () => get('/releases?per_page=1'),
    tags: () => get('/tags?per_page=1'),
    tagRef: (tag) => get('/git/ref/tags/' + segment(tag)),
    releaseByTag: (tag) => get('/releases/tags/' + segment(tag)),
    annotatedTag: (sha) => get('/git/tags/' + segment(sha)),
    workflowRuns: (file, revision) =>
      get(
        '/actions/workflows/' +
          segment(file) +
          '/runs?head_sha=' +
          segment(revision) +
          '&event=push&per_page=100',
      ),
  });
}
