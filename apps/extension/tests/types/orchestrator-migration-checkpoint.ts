import { createOrchestratorLegacySource } from '../../src/app/domain/orchestrator/migration/orchestrator-legacy-source';
import { createOrchestratorMigrationCheckpoint } from '../../src/app/domain/orchestrator/migration/orchestrator-migration-checkpoint';
import type {
  LegacySourceOptions,
  MigrationCheckpointOptions,
  MigrationPosition,
  PageProof,
} from '../../src/app/domain/orchestrator/migration/migration.type';

declare const options: MigrationCheckpointOptions;
declare const sourceOptions: LegacySourceOptions;
declare const position: MigrationPosition;
declare const proof: PageProof;

export async function checkMigrationCheckpointContracts() {
  const checkpoint = createOrchestratorMigrationCheckpoint(options);
  const source = createOrchestratorLegacySource(sourceOptions);
  const page = await source.page('projects', position.after);
  const next = await checkpoint.append(1, position, {
    ...page,
    kind: 'projects',
    after: position.after,
  });
  const verification = await checkpoint.loadVerification(1);
  const check = async () => {};
  const digest = async () => 'hash';
  const wrongDigest = async () => 1;
  const receipt: number = await source.clearPage(proof, check, digest);
  // @ts-expect-error Copy position does not contain verification evidence.
  await checkpoint.verifyNext(1, position);
  // @ts-expect-error Source cleanup requires a page proof, not a cursor.
  await source.clearPage(position, check, digest);
  // @ts-expect-error Hash callbacks must resolve to text.
  await source.clearPage(proof, check, wrongDigest);
  // @ts-expect-error Verification checkpoint cannot serve as a cleanup position.
  await checkpoint.cleanupNext(1, verification);
  // @ts-expect-error Source rows do not imply a validated task state.
  const state: string = page.rows[0].state;
  return { next, receipt, state };
}
