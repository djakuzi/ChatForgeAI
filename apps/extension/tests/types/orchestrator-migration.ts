import { createOrchestratorLegacySource } from '../../src/app/domain/orchestrator/migration/orchestrator-legacy-source';
import { createOrchestratorMigration } from '../../src/app/domain/orchestrator/migration/orchestrator-migration';
import { createOrchestratorMigrationCoordinator } from '../../src/app/domain/orchestrator/migration/orchestrator-migration-coordinator';
import type {
  LegacyMigrationOptions,
  LegacySourceOptions,
  MigrationCoordinatorOptions,
  MigrationPosition,
  MigrationVault,
} from '../../src/app/domain/orchestrator/migration/migration.type';

declare const sourceOptions: LegacySourceOptions;
declare const options: MigrationCoordinatorOptions;
declare const legacyOptions: LegacyMigrationOptions;
declare const vault: MigrationVault;
declare const position: MigrationPosition;

export async function checkMigrationContracts() {
  const source = createOrchestratorLegacySource(sourceOptions);
  // @ts-expect-error Source pages cannot address migration metadata.
  await source.page('migration');
  const coordinator = createOrchestratorMigrationCoordinator(options);
  const legacy = createOrchestratorMigration(legacyOptions);
  const status = await coordinator.advance(1);
  await legacy.migrate(1);
  const raw = await vault.get('orchestrator-control', 'root');
  // @ts-expect-error Decrypted root is not yet validated.
  raw.generation;
  // @ts-expect-error Consent revisions are numeric.
  await coordinator.advance('1');
  // @ts-expect-error Only the three legacy stores are migration sources.
  await options.source(1).page('migration');
  // @ts-expect-error Copy phase is bounded.
  const invalid: MigrationPosition = { ...position, phase: 4 };
  if (status.ready) {
    // @ts-expect-error Ready status cannot still be copying.
    const copying: 'copying' = status.phase;
    void copying;
  }
  return invalid;
}
