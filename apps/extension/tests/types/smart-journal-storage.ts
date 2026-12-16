import { createSmartJournalStorage } from '../../src/app/domain/automation/smart/repository/smart-journal-storage';
import type { SmartJournalStorageOptions } from '../../src/app/domain/automation/smart/repository/smart-journal-storage.type';

export async function checkJournalStorage(options: SmartJournalStorageOptions) {
  const store = createSmartJournalStorage(options);
  const record = await store.get(1);
  await store.set(1, record.revision, record.data);
  // @ts-expect-error Consent revision is numeric.
  await store.get('1');
  // @ts-expect-error CAS requires the previous numeric revision.
  await store.set(1, undefined, record.data);
  // @ts-expect-error Unknown attempt states are not journal entries.
  record.data['chat:x'].state = 'pending';
  // @ts-expect-error Attempt identity is a string.
  record.data['chat:x'].attemptId = 1;
  // @ts-expect-error A stored checkpoint is unknown until validated.
  const checkpoint: { route: string } = record.data['chat:x'].checkpoint;
  return checkpoint;
}
