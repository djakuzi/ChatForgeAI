import { managerConfig } from '../model';
import {
  isAlive,
  leasePlatform,
  leaseStorage,
  leaseTabs,
  locks,
  serialized,
} from './lease-context';
import type { LeaseHost } from './lease.type';

// The classic privacy runtime owns this mutable stop barrier until its migration.
declare const privacyRuntimeStopping: boolean;

const leaseHost = globalThis as typeof globalThis & LeaseHost;

leasePlatform.runtime.onMessage.addListener((raw, sender, respond) => {
  const message =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  const tabId = sender.tab?.id;
  if (
    !message ||
    (message.type !== 'LOCK_ACQUIRE' &&
      message.type !== 'LOCK_MOVE' &&
      message.type !== 'LOCK_RELEASE') ||
    typeof tabId !== 'number' ||
    !Number.isInteger(tabId) ||
    !tabId ||
    sender.frameId !== 0
  )
    return;
  serialized(async () => {
    const token = message.token;
    if (typeof token !== 'string') return { ok: false };
    const cleanup = message.type === 'LOCK_RELEASE';
    const revision = cleanup ? null : await leaseHost.privacyAdmission.capture();
    if (!cleanup && (privacyRuntimeStopping || revision === null))
      return { ok: false, reason: 'Обработка данных остановлена.' };
    const all = await locks();
    if (message.type === 'LOCK_RELEASE') {
      let changed = false;
      for (const [key, lease] of Object.entries(all)) {
        if (lease.tabId === tabId && lease.token === token) {
          delete all[key];
          changed = true;
        }
      }
      if (changed) await leaseStorage.write(all);
      return { ok: true };
    }
    if (revision === null) return { ok: false, reason: 'Обработка данных остановлена.' };
    if (
      message.type === 'LOCK_MOVE' &&
      !Object.values(all).some(
        (lease) =>
          lease.tabId === tabId && lease.token === token && lease.privacyRevision === revision,
      )
    )
      return { ok: false, reason: 'Блокировка чата больше не актуальна.' };
    if (typeof message.key !== 'string' || !message.key || message.key.length > 500)
      return { ok: false };
    const current = all[message.key];
    if (
      Object.values(all).some(
        (lease) =>
          lease.tabId === tabId && lease.token === token && lease.privacyRevision !== revision,
      )
    )
      return { ok: false, reason: 'Блокировка чата больше не актуальна.' };
    if (current && !(current.tabId === tabId && current.token === token)) {
      if (await isAlive(current.tabId, current.token))
        return { ok: false, reason: 'Этот чат уже запущен в другой вкладке' };
      delete all[message.key];
    }
    if (message.type === 'LOCK_ACQUIRE') {
      const config = managerConfig((await leaseHost.managerStorage.get(revision)).managerConfig);
      if (!all[message.key] && Object.keys(all).length >= config.limit) {
        for (const [key, lease] of Object.entries(all))
          if (!(await isAlive(lease.tabId, lease.token))) delete all[key];
        if (Object.keys(all).length >= config.limit)
          return {
            ok: false,
            reason: 'Достигнут лимит активных чатов. Остановите один из запусков.',
          };
      }
    }
    if (message.type === 'LOCK_MOVE')
      for (const [key, lease] of Object.entries(all))
        if (lease.tabId === tabId && lease.token === token) delete all[key];
    if (privacyRuntimeStopping || !(await leaseHost.privacyAdmission.authorize(revision)))
      return { ok: false, reason: 'Обработка данных остановлена.' };
    all[message.key] = { tabId, token, privacyRevision: revision };
    await leaseStorage.write(all);
    return { ok: true };
  }).then(respond, () => respond({ ok: false, reason: 'Не удалось проверить блокировку чата' }));
  return true;
});
leaseTabs.onRemoved((tabId) =>
  serialized(async () => {
    const all = await locks();
    let changed = false;
    for (const [key, lease] of Object.entries(all)) {
      if (lease.tabId === tabId) {
        delete all[key];
        changed = true;
      }
    }
    if (changed) await leaseStorage.write(all);
  }),
);
