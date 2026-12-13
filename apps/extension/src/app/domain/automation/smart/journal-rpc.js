'use strict';

// Durable metadata only. Unconfirmed records must never be silently evicted.
async function smartAttempt(message, sender) {
  // Checkpoint removal is narrowly scoped safety cleanup, never a data-returning operation.
  const cleanup = message.type === 'SMART_CHECKPOINT_CLEAR';
  const revision = await globalThis.privacyAdmission.capture();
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
      globalThis.privacyAdmission.authorize(revision));
  if (!(await allowed())) return { ok: false, reason: 'Обработка данных остановлена.' };
  const protectedMode = revision > 0;
  const snapshot = protectedMode
    ? await globalThis.smartJournalStorage.get(revision)
    : await chrome.storage.local.get([
        'smartAttempts',
        'smartJournalVaultState',
        'smartJournalRevision',
      ]);
  if (
    !protectedMode &&
    (snapshot.smartJournalVaultState !== undefined || snapshot.smartJournalRevision !== undefined)
  )
    return { ok: false, reason: 'Защищённый журнал недоступен.' };
  const stored = protectedMode ? snapshot.data : snapshot.smartAttempts || {};
  const save = async () => {
    if (!(await allowed())) throw Error('Journal access not authorized');
    if (protectedMode)
      await globalThis.smartJournalStorage.set(revision, snapshot.revision, stored);
    else await chrome.storage.local.set({ smartAttempts: stored });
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
  if (['SMART_CHECKPOINT_TAKE', 'SMART_CHECKPOINT_CLEAR'].includes(message.type)) {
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
        settings: automationSettings(cp.settings),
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

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (
    ![
      'SMART_ATTEMPT_CHECK',
      'SMART_ATTEMPT_RESERVE',
      'SMART_ATTEMPT_CONFIRM',
      'SMART_ATTEMPT_REVIEW',
      'SMART_CHECKPOINT_TAKE',
      'SMART_CHECKPOINT_CLEAR',
    ].includes(message?.type) ||
    !sender.tab?.id ||
    sender.frameId !== 0
  )
    return;
  serialized(() => smartAttempt(message, sender)).then(respond, () =>
    respond({
      ok: false,
      reason: 'Smart Task: не удалось сохранить или проверить журнал отправки.',
    }),
  );
  return true;
});

// The Popup receives only the selected chat's review and restore metadata.
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (
    message?.type !== 'SMART_JOURNAL_VIEW' ||
    sender.id !== chrome.runtime.id ||
    (sender.url || '').split('#')[0] !== chrome.runtime.getURL('popup.html') ||
    (sender.frameId !== undefined && sender.frameId !== 0) ||
    (sender.documentLifecycle && sender.documentLifecycle !== 'active')
  )
    return;
  serialized(async () => {
    const revision = message.privacyRevision;
    const allowed = () =>
      !privacyRuntimeStopping && globalThis.privacyAdmission.authorize(revision);
    if (!Number.isSafeInteger(revision) || revision <= 0 || !(await allowed()))
      return { ok: false };
    if (!Number.isInteger(message.tabId) || typeof message.route !== 'string') return { ok: false };
    const tab = await leaseTabs.get(message.tabId);
    const route = chatRoute(tab.url);
    if (!tab.active || route !== message.route) return { ok: false };
    const key = sessionKey(route, tab.id);
    if (!key.startsWith('chat:')) return { ok: true, record: null };
    const { data } = await globalThis.smartJournalStorage.get(revision);
    const record = Object.hasOwn(data, key) ? data[key] : null;
    const checkpoint = record?.checkpoint;
    const current = await leaseTabs.get(message.tabId);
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
                    valid: true,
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
