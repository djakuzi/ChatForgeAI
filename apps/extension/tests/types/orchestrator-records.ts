import {
  orchestratorStoreApi,
  protectedOrchestratorStoreApi,
} from '../../src/app/domain/orchestrator/repository/orchestrator';
import { createOrchestratorRecords } from '../../src/app/domain/orchestrator/repository/orchestrator-records';
import type {
  OrchestratorRecordsOptions,
  RecordsReadTransaction,
} from '../../src/app/domain/orchestrator/repository/orchestrator-records.type';
import type { OrchestratorRepository } from '../../src/app/domain/orchestrator/repository/orchestrator.type';

declare const options: OrchestratorRecordsOptions;
declare const tx: RecordsReadTransaction;
declare const db: IDBDatabase;

export async function checkRecordsContracts() {
  const records = createOrchestratorRecords(options);
  const api: OrchestratorRepository = protectedOrchestratorStoreApi(
    records,
    1,
    options.admission.authorize,
  );
  const legacy: OrchestratorRepository = orchestratorStoreApi(db);
  const ids = await records.read(1, (reader) => reader.projectIds());
  const raw = await records.read(1, (reader) => reader.get('task', 'task'));
  // @ts-expect-error Decrypted data is not a validated task.
  raw.state;
  // @ts-expect-error Read transactions cannot modify records.
  await tx.put('project', 'project', {});
  // @ts-expect-error Only known record namespaces are accepted.
  await tx.get('control', 'root');
  // @ts-expect-error Consent revision must be numeric.
  await records.read('1', (reader) => reader.projectIds());
  // @ts-expect-error The public API does not expose storage transactions.
  api.write;
  return { ids, legacy };
}
