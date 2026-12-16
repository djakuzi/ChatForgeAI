import { createManagerStorage } from '../../src/app/domain/sessions/repository/manager-storage';
import type { ManagerStorageOptions } from '../../src/app/domain/sessions/repository/manager-storage.type';
import type { ManagerHost } from '../../src/app/domain/sessions/runtime/manager.type';

declare const options: ManagerStorageOptions;
declare const host: ManagerHost;

export async function checkManagerStorageComposition() {
  const storage = createManagerStorage(options);
  const data = await storage.get(1);
  const ids: number[] = await host.drainPrivacyManager();
  await host.resetPrivacyManager();
  await storage.set({ chatHistory: [] }, 1);
  // @ts-expect-error Storage revisions are numeric or null.
  await storage.get('1');
  // @ts-expect-error Only the four manager collections can be changed.
  await storage.set({ managerDataRevision: 1 });
  // @ts-expect-error A manager storage configuration patch requires a numeric limit.
  await storage.set({ managerConfig: { limit: '3', stagger: 0 } });
  // @ts-expect-error Stored manager data does not expose lease tokens.
  data.token;
  const vault = options.vault(async () => true);
  const raw = await vault.get('manager', 'persistent');
  // @ts-expect-error Raw vault data has not been validated.
  const record = raw.data;
  return { ids, record };
}
