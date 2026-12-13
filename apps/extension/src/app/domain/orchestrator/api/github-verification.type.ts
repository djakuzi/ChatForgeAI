// Only the public identifiers needed by verification are part of this input.
export type GitHubPreflightTask = {
  config: { githubRepo?: unknown; githubWorkflows?: unknown };
  revision: string | null;
  approvedRevision: string | null;
};

export type GitHubReleaseTask = GitHubPreflightTask & {
  releaseTag: string | null;
  createdAt: number;
};

export type WorkflowEvidence = {
  file: string;
  runId: number;
  attempt: number;
  url: string;
  conclusion: 'success';
};

export type BaselineVerification = {
  method: 'github';
  targetTag: string;
  at: number;
} & ({ baseTag: null; publishedAt: null } | { baseTag: string; publishedAt: string });

export type PreflightVerification = {
  method: 'github';
  revision: string;
  checks: WorkflowEvidence[];
  at: number;
};

export type ReleaseVerification = PreflightVerification & {
  evidence: string;
  tag: string;
  publishedAt: string;
};
