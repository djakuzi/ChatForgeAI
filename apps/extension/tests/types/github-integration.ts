import { createGitHubRepositoryClient } from '../../src/core/integrations/github/index';
import type {
  GitHubReadOptions,
  GitHubRepositoryClient,
  GitHubRequest,
} from '../../src/core/integrations/github/type';

declare const request: GitHubRequest;
declare const options: GitHubReadOptions;

export async function checkGitHubIntegration() {
  const client: GitHubRepositoryClient = createGitHubRepositoryClient('owner/repo', request);
  const response = await client.latestRelease();
  const status: number = response.status;
  const data: unknown = await response.json();
  await client.metadata();
  await client.releases();
  await client.tags();
  await client.tagRef('v1.0.0');
  await client.releaseByTag('v1.0.0');
  await client.annotatedTag('a'.repeat(40));
  await client.workflowRuns('verify.yml', 'a'.repeat(40));
  // @ts-expect-error Raw JSON is not validated release evidence.
  const tag: string = data.tag_name;
  // @ts-expect-error Arbitrary request paths are not part of the client API.
  client.get('/other');
  // @ts-expect-error GitHub transport is read-only.
  const write: GitHubReadOptions = { ...options, method: 'POST' };
  // @ts-expect-error Workflow runs require the commit revision.
  await client.workflowRuns('verify.yml');
  // @ts-expect-error The client does not expose release publication.
  client.publishRelease('v1.0.0');
  return { status, tag, write };
}
