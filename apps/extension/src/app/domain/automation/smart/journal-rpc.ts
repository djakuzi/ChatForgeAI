import { automationSettings, chatRoute, sessionKey } from '../../sessions/model';
import { leaseTabs, locks, serialized } from '../../sessions/runtime/lease-context';
import { validSmartCheckpoint } from '../../settings/settings';
import type {
  JournalHost,
  JournalPlatform,
  JournalRpcCandidate,
  JournalRpcReply,
  JournalTabSender,
} from './journal-rpc.type';
import type { SmartJournalData } from './repository/smart-journal-storage.type';

// The classic privacy runtime owns this mutable stop barrier until its migration.
declare const privacyRuntimeStopping: boolean;
declare const chrome: JournalPlatform;

const journalHost = globalThis as typeof globalThis & JournalHost;
const journalPlatform = chrome;

export function isSmartJournalRequest(raw: unknown): raw is JournalRpcCandidate {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const message = raw as Record<string, unknown>;
  return (
    typeof message.type === 'string' &&
    [
      'SMART_ATTEMPT_CHECK',
      'SMART_ATTEMPT_RESERVE',
      'SMART_ATTEMPT_CONFIRM',
      'SMART_ATTEMPT_REVIEW',
      'SMART_CHECKPOINT_TAKE',
      'SMART_CHECKPOINT_CLEAR',
    ].includes(message.type)
  );
}

// Durable metadata only. Unconfirmed records must never be silently evicted.
export async function smartAttempt(
  message: JournalRpcCandidate,
  sender: JournalTabSender,
): Promise<JournalRpcReply> {
  if (typeof message.token !== 'string')
    return { ok: false, reason: 'Smart Task: блокировка чата потеряна.' };
  // Checkpoint removal is narrowly scoped safety cleanup, never a data-returning operation.
  const cleanup = message.type === 'SMART_CHECKPOINT_CLEAR';
  const revision = await journalHost.privacyAdmission.capture();
  if (!cleanup && (privacyRuntimeStopping || revision === null))
    return { ok: false, reason: 'Обработка данных остановлена.' };
  const route = chatRoute(sender.url || sender.tab.url);
  const key = sessionKey(route, sender.tab.id);
  if (!route || !key.startsWith('chat:') || key.length > 500 || message.key !== key)
    return { ok: false, reason: 'Smart Task: дождитесь постоянного адреса чата.' };
  const lease = (await locks())[key];
  if (
    lease?.tabId !== sender.tab.id ||
    lease.token !== message.token ||
    (!cleanup && lease.privacyRevision !== revision)
  )
    return { ok: false, reason: 'Smart Task: блокировка чата потеряна.' };
  // Denied consent never permits decrypting a checkpoint. Only the unpublished legacy
  // preview may perform its old narrowly scoped cleanup, and never after vault cutover.
  const previewCleanup =
    cleanup && lease.privacyRevision === 0 && (revision === null || revision === 0);
  const allowed = () =>
    previewCleanup ||
    (!privacyRuntimeStopping &&
      revision !== null &&
      lease.privacyRevision === revision &&
      journalHost.privacyAdmission.authorize(revision));
  if (!(await allowed())) return { ok: false, reason: 'Обработка данных остановлена.' };
  const protectedRevision = revision !== null && revision > 0 ? revision : null;
  const protectedMode = protectedRevision !== null;
  const snapshot =
    protectedRevision !== null
      ? await journalHost.smartJournalStorage.get(protectedRevision)
      : null;
  if (protectedMode && !snapshot) return { ok: false, reason: 'Защищённый журнал недоступен.' };
  const legacy = protectedMode
    ? null
    : await journalPlatform.storage.local.get([
        'smartAttempts',
        'smartJournalVaultState',
        'smartJournalRevision',
      ]);
  if (
    legacy &&
    (legacy.smartJournalVaultState !== undefined || legacy.smartJournalRevision !== undefined)
  )
    return { ok: false, reason: 'Защищённый журнал недоступен.' };
  // Preview compatibility only; protected records are checked by the repository.
  const stored = snapshot ? snapshot.data : ((legacy?.smartAttempts || {}) as SmartJournalData);
  const save = async () => {
    if (!(await allowed())) throw Error('Journal access not authorized');
    if (protectedRevision !== null) {
      if (!snapshot) throw Error('Protected journal missing');
      await journalHost.smartJournalStorage.set(protectedRevision, snapshot.revision, stored);
    } else await journalPlatform.storage.local.set({ smartAttempts: stored });
  };
  const record = Object.hasOwn(stored, key) ? stored[key] : null;
  if (record && !['reserved', 'confirmed', 'reviewed'].includes(record.state))
    return { ok: false, reason: 'Smart Task: неизвестное состояние журнала отправки.' };
  if (message.type === 'SMART_ATTEMPT_CHECK') {
    if (record?.state === 'reserved')
      return {
        ok: false,
        uncertain: true,
        reason: 'Smart Task: предыдущая отправка не подтверждена. Проверьте чат вручную.',
      };
    if (message.discardCheckpoint && record?.checkpoint) {
      if (!(await allowed())) return { ok: false, reason: 'Обработка данных остановлена.' };
      delete record.checkpoint;
      delete record.checkpointPrivacyRevision;
      await save();
    }
    return { ok: true };
  }
  if (message.type === 'SMART_CHECKPOINT_TAKE' || message.type === 'SMART_CHECKPOINT_CLEAR') {
    if (record?.state !== 'confirmed' || record.attemptId !== message.expectedAttemptId)
      return { ok: false, reason: 'Сохранённая сессия изменилась.' };
    const checkpoint = record.checkpoint;
    if (message.type === 'SMART_CHECKPOINT_TAKE') {
      if (
        (protectedMode && record.checkpointPrivacyRevision !== revision) ||
        !validSmartCheckpoint(checkpoint) ||
        checkpoint.route !== route ||
        checkpoint.turnKey !== message.turnKey ||
        (checkpoint.deadlineAt !== null && Date.now() >= checkpoint.deadlineAt)
      )
        return { ok: false, reason: 'Сохранённый ход изменился или срок запуска истёк.' };
    }
    if (!(await allowed())) return { ok: false, reason: 'Обработка данных остановлена.' };
    delete record.checkpoint;
    delete record.checkpointPrivacyRevision;
    await save();
    return { ok: true, ...(message.type === 'SMART_CHECKPOINT_TAKE' ? { checkpoint } : {}) };
  }
  if (message.type === 'SMART_ATTEMPT_REVIEW') {
    if (message.acknowledged !== true) return { ok: false };
    const expected = record?.state === 'reserved' ? record.attemptId : null;
    if (message.expectedAttemptId !== expected)
      return { ok: false, reason: 'Smart Task: попытка изменилась. Проверьте чат заново.' };
    if (record?.state === 'reserved') {
      if (!(await allowed())) return { ok: false, reason: 'Обработка данных остановлена.' };
      stored[key] = { ...record, state: 'reviewed' };
      await save();
    }
    return { ok: true };
  }
  if (
    typeof message.attemptId !== 'string' ||
    !message.attemptId ||
    message.attemptId.length > 100 ||
    typeof message.turnKey !== 'string' ||
    !message.turnKey ||
    message.turnKey.length > 500
  )
    return { ok: false, reason: 'Smart Task: не удалось определить попытку отправки.' };
  if (message.type === 'SMART_ATTEMPT_CONFIRM') {
    if (
      record?.state !== 'reserved' ||
      record.attemptId !== message.attemptId ||
      record.turnKey !== message.turnKey
    )
      return { ok: false, reason: 'Smart Task: запись отправки изменилась.' };
    stored[key] = { ...record, state: 'confirmed' };
    const cp = message.checkpoint;
    if (cp && validSmartCheckpoint(cp) && cp.route === route && cp.turnKey !== record.turnKey) {
      if (protectedMode) stored[key].checkpointPrivacyRevision = revision;
      stored[key].checkpoint = {
        version: 1,
        route,
        turnKey: cp.turnKey,
        settings: automationSettings(cp.settings, undefined),
        startedAt: cp.startedAt,
        deadlineAt: cp.deadlineAt,
        iterations: cp.iterations,
        recoveryChecks: cp.recoveryChecks,
        smartState: {
          waitingSince: cp.smartState.waitingSince,
          waitChecks: cp.smartState.waitChecks,
          errorRetries: cp.smartState.errorRetries,
          clarifications: cp.smartState.clarifications,
        },
      };
    }
  } else {
    if (record?.state === 'reserved' || record?.turnKey === message.turnKey)
      return {
        ok: false,
        uncertain: record.state === 'reserved',
        reason: 'Smart Task: повторная отправка заблокирована.',
      };
    if (!record && Object.keys(stored).length >= 200) {
      const oldest = Object.entries(stored)
        .filter(([, item]) => ['confirmed', 'reviewed'].includes(item.state))
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!oldest)
        return { ok: false, reason: 'Smart Task: журнал неподтверждённых отправок заполнен.' };
      delete stored[oldest[0]];
    }
    stored[key] = {
      attemptId: message.attemptId,
      turnKey: message.turnKey,
      state: 'reserved',
      at: Date.now(),
    };
  }
  if (!(await allowed())) return { ok: false, reason: 'Обработка данных остановлена.' };
  await save();
  return { ok: true };
}

journalPlatform.runtime.onMessage.addListener((message, sender, respond) => {
  const tabId = sender.tab?.id;
  if (
    !isSmartJournalRequest(message) ||
    typeof tabId !== 'number' ||
    !Number.isInteger(tabId) ||
    !tabId ||
    sender.frameId !== 0
  )
    return;
  const tabSender = sender as JournalTabSender;
  serialized(() => smartAttempt(message, tabSender)).then(respond, () =>
    respond({
      ok: false,
      reason: 'Smart Task: не удалось сохранить или проверить журнал отправки.',
    }),
  );
  return true;
});

// The Popup receives only the selected chat's review and restore metadata.
journalPlatform.runtime.onMessage.addListener((raw, sender, respond) => {
  const message =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;
  if (
    message?.type !== 'SMART_JOURNAL_VIEW' ||
    sender.id !== journalPlatform.runtime.id ||
    (sender.url || '').split('#')[0] !== journalPlatform.runtime.getURL('popup.html') ||
    (sender.frameId !== undefined && sender.frameId !== 0) ||
    (sender.documentLifecycle && sender.documentLifecycle !== 'active')
  )
    return;
  serialized<JournalRpcReply>(async () => {
    const revision = message.privacyRevision;
    if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision <= 0)
      return { ok: false };
    const allowed = () =>
      !privacyRuntimeStopping && journalHost.privacyAdmission.authorize(revision);
    if (!(await allowed())) return { ok: false };
    const tabId = message.tabId;
    if (typeof tabId !== 'number' || !Number.isInteger(tabId) || typeof message.route !== 'string')
      return { ok: false };
    const tab = await leaseTabs.get(tabId);
    const route = chatRoute(tab.url);
    if (!tab.active || route !== message.route || typeof tab.id !== 'number') return { ok: false };
    const key = sessionKey(route, tab.id);
    if (!key.startsWith('chat:')) return { ok: true, record: null };
    const { data } = await journalHost.smartJournalStorage.get(revision);
    const record = Object.hasOwn(data, key) ? data[key] : null;
    const checkpoint = record?.checkpoint;
    const current = await leaseTabs.get(tabId);
    if (!current.active || chatRoute(current.url) !== route || !(await allowed()))
      return { ok: false };
    return {
      ok: true,
      record: record
        ? {
            state: record.state,
            attemptId: record.attemptId,
            checkpoint:
              record.state === 'confirmed' &&
              record.checkpointPrivacyRevision === revision &&
              validSmartCheckpoint(checkpoint) &&
              checkpoint.route === route
                ? {
                    valid: true as const,
                    route,
                    turnKey: checkpoint.turnKey,
                    deadlineAt: checkpoint.deadlineAt,
                  }
                : null,
          }
        : null,
    };
  }).then(respond, () => respond({ ok: false }));
  return true;
});
