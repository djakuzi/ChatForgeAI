import {
  orchestratorVerifyBaseline,
  orchestratorVerifyGitHub,
  orchestratorVerifyPreflight,
} from '../../src/app/domain/orchestrator/api/github-verification';
import { orchestratorReleasePlan } from '../../src/app/domain/orchestrator/release-model';
import type { ReleasePlan } from '../../src/app/domain/orchestrator/release-model.type';
import type {
  GitHubReleaseTask,
  ReleaseVerification,
  WorkflowEvidence,
} from '../../src/app/domain/orchestrator/api/github-verification.type';
import type { GitHubRequest } from '../../src/core/integrations/github/type';

declare const task: GitHubReleaseTask;
declare const request: GitHubRequest;
declare const input: unknown;

export async function checkReleaseContracts() {
  const plan: ReleasePlan = orchestratorReleasePlan(input);
  const baseline = await orchestratorVerifyBaseline('owner/repo', plan, request);
  const preflight = await orchestratorVerifyPreflight(task, request);
  const release: ReleaseVerification = await orchestratorVerifyGitHub(task, request);
  const checks: WorkflowEvidence[] = release.checks;
  if (plan.baseTag === null) {
    const initial: string = plan.initialTag;
    void initial;
  }
  // @ts-expect-error First release requires an explicit initial tag.
  const invalid: ReleasePlan = { baseTag: null, bump: 'minor', targetTag: 'v1.0.0' };
  // @ts-expect-error Only stable SemVer bump kinds are supported.
  const bump: ReleasePlan['bump'] = 'prerelease';
  // @ts-expect-error CI evidence may only represent successful runs.
  const conclusion: WorkflowEvidence['conclusion'] = 'failure';
  // @ts-expect-error Preflight is not published release evidence.
  const publication: ReleaseVerification = preflight;
  // @ts-expect-error The release timestamp is nullable for a first-release baseline.
  const publishedAt: string = baseline.publishedAt;
  return { checks, invalid, bump, conclusion, publication, publishedAt };
}
