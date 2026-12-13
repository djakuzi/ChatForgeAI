'use strict';

// Preserve the content-script RPC boundary and the shared manual-review lease.
/**
 * @param {import('./controller-commands.type').ControllerCommandsOptions} options
 * @returns {import('./controller-commands.type').ControllerCommands}
 */
function createControllerCommands({
  run,
  leaseState,
  runtime,
  privacy,
  isPrivacyHalted,
  createId,
  context,
  durableSmartRoute,
  sameTurn,
  blocked,
  keyFor,
  smartJournal,
  releaseLease,
  prepareDraft,
  path,
  begin,
  stop,
  pause,
  resume,
  timeExpired,
  snapshot,
  status,
  instanceId,
  getReportSequence,
  report,
  log,
}) {
  /** @param {import('./controller-commands.type').CommandCandidate} message */
  async function reviewSmartAttempt(message) {
    if (
      isPrivacyHalted() ||
      run.mode !== 'stopped' ||
      leaseState.token ||
      message.acknowledged !== true
    )
      return { ok: false, reason: 'Smart Task: остановите запуск и подтвердите ручную проверку.' };
    const before = context();
    if (!durableSmartRoute(before) || before.route.path !== message.expectedRoute)
      return { ok: false, reason: 'Smart Task: не удалось подтвердить текущий чат.' };
    const own = createId();
    leaseState.token = own;
    try {
      const lease =
        /** @type {import('./orchestrator-bridge.type').LeaseResult | null | undefined} */ (
          await runtime.sendMessage({
            type: 'LOCK_ACQUIRE',
            key: keyFor(before.route),
            token: own,
          })
        );
      if (!lease?.ok) return { ok: false, reason: lease?.reason };
      if (!(await privacy.check())) return { ok: false, reason: 'Обработка данных остановлена.' };
      const fresh = context();
      if (
        !durableSmartRoute(fresh) ||
        !sameTurn(before, fresh) ||
        fresh.state !== 'complete' ||
        blocked(fresh) ||
        fresh.busy
      )
        return { ok: false, reason: 'Smart Task: чат изменился или требует внимания.' };
      const result = await smartJournal('SMART_ATTEMPT_REVIEW', own, fresh, null, {
        acknowledged: true,
        expectedAttemptId: /** @type {string | null} */ (message.expectedAttemptId),
      });
      if (!isPrivacyHalted() && result?.ok && sameTurn(fresh, context())) {
        run.attemptUncertain = false;
        run.reason = 'Smart Task: попытка проверена вручную. Повтор того же хода запрещён.';
        report();
      }
      return result;
    } catch {
      return { ok: false, reason: 'Smart Task: не удалось завершить ручную проверку.' };
    } finally {
      if (leaseState.token === own) leaseState.token = null;
      releaseLease(own);
    }
  }

  /**
   * @param {import('./controller-commands.type').CommandCandidate | null | undefined} m
   * @param {import('./orchestrator-bridge.type').ContentSender} sender
   * @param {import('./controller-commands.type').CommandRespond} respond
   */
  function handleCommand(m, sender, respond) {
    if (m?.type === 'LEASE_PING') {
      respond({
        alive:
          (run.token === m.token && run.mode !== 'stopped') ||
          (leaseState.token !== null && leaseState.token === m.token),
      });
      return;
    }
    if (m?.type === 'PRIVACY_STOP') {
      if (sender.id !== runtime.id || sender.url !== runtime.getURL('background.js') || sender.tab)
        return;
      privacy.halt();
      // A draft/port operation owns its lease until its finally block completes.
      respond({ ok: run.mode === 'stopped' && leaseState.token === null });
      return;
    }
    if (isPrivacyHalted()) {
      respond({
        ok: false,
        mode: 'stopped',
        rejected: true,
        reason: 'Обработка данных остановлена.',
      });
      return;
    }
    if (m?.type === 'ORCHESTRATOR_PREPARE_DRAFT') {
      if (sender.id !== runtime.id || sender.url !== runtime.getURL('orchestrator.html')) {
        respond({ ok: false, reason: 'Недопустимый источник команды.' });
        return;
      }
      prepareDraft(m).then(respond, () =>
        respond({ ok: false, reason: 'Не удалось проверить чат. Проверьте поле ввода вручную.' }),
      );
      return true;
    }
    if (m?.type === 'SMART_REVIEW_ATTEMPT') {
      if (sender.id !== runtime.id || sender.url !== runtime.getURL('popup.html')) {
        respond({ ok: false, reason: 'Недопустимый источник команды.' });
        return;
      }
      reviewSmartAttempt(m).then(respond);
      return true;
    }
    if (m?.type === 'SESSION_STATUS') {
      if (run.mode !== 'stopped') timeExpired();
      report();
      respond({ ...snapshot(), instanceId, reportSequence: getReportSequence() });
      return;
    }
    if (m?.type === 'STATUS') {
      respond(status(m));
      return;
    }
    if (
      ['START', 'PAUSE', 'RESUME'].includes(m?.type ?? '') &&
      m?.expectedRoute &&
      m.expectedRoute !== path().path
    ) {
      respond({ ...status(), rejected: true, reason: 'Чат изменился до выполнения команды.' });
      return;
    }
    if (m?.type === 'SMART_RESTORE') {
      if (
        sender.id !== runtime.id ||
        sender.url !== runtime.getURL('popup.html') ||
        typeof m.expectedAttemptId !== 'string' ||
        !m.expectedAttemptId ||
        m.expectedAttemptId.length > 100 ||
        m.expectedRoute !== path().path
      ) {
        respond({ ...status(), rejected: true, reason: 'Недопустимый запрос восстановления.' });
        return;
      }
      begin(null, m.expectedAttemptId).then(respond, () => {
        stop('Не удалось восстановить сессию.');
        respond(status());
      });
      return true;
    }
    if (m?.type === 'START') {
      begin(m.settings).then(respond, () => {
        stop('Не удалось запустить автоматизацию.');
        respond(status());
      });
      return true;
    }
    if (m?.type === 'STOP') {
      if (leaseState.token) {
        respond({ ...status(), rejected: true, reason: 'Остановите передачу в оркестраторе.' });
        return;
      }
      stop('Остановлено пользователем', 'user_stop');
      respond(status());
      return;
    }
    if (m?.type === 'PAUSE') {
      respond(pause());
      return;
    }
    if (m?.type === 'RESUME') {
      respond(resume());
      return;
    }
    if (m?.type === 'CLEAR_LOG') {
      log.clear();
      respond(status());
    }
  }

  /**
   * @param {unknown} message
   * @param {import('./orchestrator-bridge.type').ContentSender} sender
   * @param {import('./controller-commands.type').CommandRespond} respond
   */
  function receive(message, sender, respond) {
    const m =
      /** @type {import('./controller-commands.type').CommandCandidate | null | undefined} */ (
        message
      );
    if (['LEASE_PING', 'PRIVACY_STOP'].includes(m?.type ?? ''))
      return handleCommand(m, sender, respond);
    if (
      ![
        'STATUS',
        'SESSION_STATUS',
        'START',
        'PAUSE',
        'RESUME',
        'STOP',
        'CLEAR_LOG',
        'SMART_RESTORE',
        'SMART_REVIEW_ATTEMPT',
        'ORCHESTRATOR_PREPARE_DRAFT',
      ].includes(m?.type ?? '')
    )
      return;
    const deny = () =>
      respond({
        ok: false,
        mode: 'stopped',
        rejected: true,
        reason: 'Обработка данных остановлена.',
      });
    privacy.check().then((allowed) => {
      if (!allowed || isPrivacyHalted()) deny();
      else handleCommand(m, sender, respond);
    }, deny);
    return true;
  }

  return Object.freeze({ receive });
}
