// HTTP transport returns untrusted JSON. Application policy owns its validation.
export type GitHubResponse = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

export type GitHubReadOptions = Readonly<{
  method: 'GET';
  credentials: 'omit';
  redirect: 'error';
  cache: 'no-store';
  signal: AbortSignal;
}>;

export type GitHubRequest = (url: string, options: GitHubReadOptions) => Promise<GitHubResponse>;

export type GitHubRepositoryClient = Readonly<{
  latestRelease: () => Promise<GitHubResponse>;
  metadata: () => Promise<GitHubResponse>;
  releases: () => Promise<GitHubResponse>;
  tags: () => Promise<GitHubResponse>;
  tagRef: (tag: string) => Promise<GitHubResponse>;
  releaseByTag: (tag: string) => Promise<GitHubResponse>;
  annotatedTag: (sha: string) => Promise<GitHubResponse>;
  workflowRuns: (file: string, revision: string) => Promise<GitHubResponse>;
}>;
