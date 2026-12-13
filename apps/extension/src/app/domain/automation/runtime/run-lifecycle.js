'use strict';

/**
 * @param {import('./type').AutomationSettings} defaults
 * @param {() => import('./type').SmartState} smartTaskInitialState
 * @returns {import('./type').AutomationRunState}
 */
function createAutomationRunState(defaults, smartTaskInitialState) {
  return {
    mode: 'stopped',
    reason: 'Запуск ещё не выполнялся',
    phase: 'Остановлено',
    stateCode: 'ready',
    stopCode: null,
    startedAt: null,
    endedAt: null,
    deadlineAt: null,
    iterations: 0,
    settings: { ...defaults },
    smartStartupPending: false,
    restoredTurn: null,
    smartState: smartTaskInitialState(),
    smartHold: false,
    token: null,
    route: null,
    boundPath: null,
    unsubscribe: null,
    creation: null,
    verified: false,
    attemptUncertain: false,
  };
}

// Coordinate run transitions. The same explicit state is read by runtime collaborators.
/**
 * @template TStatus
 * @param {import('./type').RunLifecycleOptions<TStatus>} options
 * @returns {import('./type').RunLifecycle<TStatus>}
 */
function createRunLifecycleService({
  run,
  defaults,
  smartTaskInitialState,
  validateSettings,
  validSmartCheckpoint,
  isPrivacyHalted,
  getDraftLease,
  getHostname,
  createId,
  now,
  context,
  allowed,
  draft,
  blocked,
  sameTurn,
  privacy,
  journalService,
  durableSmartRoute,
  smartJournal,
  clearCheckpoint,
  navigationService,
  generationService,
  recoveryService,
  submissionService,
  releaseAttempt,
  cancelEffectCheck,
  timers,
  armDeadline,
  timeExpired,
  clock,
  keyFor,
  sendMessage,
  releaseLease,
  observe,
  setPhase,
  log,
  add,
  report,
  refresh,
  status,
}) {
  /**
   * @param {string} [why]
   * @param {import('./type').StopCode} [code]
   */
  function stop(why = 'Остановлено пользователем', code = 'error') {
    if (run.mode === 'stopped') return;
    cancelEffectCheck();
    const old = run.token;
    // Keep an eligible checkpoint on pagehide only; all intentional stops invalidate it.
    const clearing = code !== 'page_closed' ? clearCheckpoint() : journalService.clearing();
    journalService.reset();
    run.restoredTurn = null;
    navigationService.reset();
    run.mode = 'stopped';
    run.reason = why;
    run.stopCode = code;
    run.endedAt = now();
    timers.clearDeadline();
    setPhase(
      'Остановлено',
      code === 'completed'
        ? 'completed'
        : ['time_limit', 'iteration_limit'].includes(code)
          ? 'limit'
          : ['user_stop', 'manual_stop', 'navigation', 'page_closed'].includes(code)
            ? 'stopped'
            : code === 'blocked'
              ? 'attention'
              : 'error',
    );
    run.unsubscribe?.();
    run.unsubscribe = null;
    clock();
    generationService.reset();
    run.creation = null;
    run.smartStartupPending = false;
    recoveryService.clear();
    run.smartHold = false;
    const attempt = submissionService.current();
    run.attemptUncertain = Boolean(attempt?.phase === 'submitted' || attempt?.reservationStarted);
    releaseAttempt();
    add(
      why,
      false,
      code === 'completed' ? 'success' : run.stateCode === 'stopped' ? 'info' : 'warning',
    );
    if (old) {
      if (clearing) clearing.finally(() => releaseLease(old));
      else releaseLease(old);
    }
    run.token = null;
    run.route = null;
    run.boundPath = null;
    report();
  }

  /**
   * @param {Partial<import('./type').AutomationSettings> | null | undefined} s
   * @param {string | null} [restoreId]
   */
  async function begin(s, restoreId = null) {
    if (isPrivacyHalted() || run.mode !== 'stopped' || getDraftLease()) return status();
    run.startedAt = run.endedAt = run.deadlineAt = null;
    recoveryService.setChecks(0);
    run.settings = restoreId ? { ...defaults, automationMode: 'smart' } : { ...defaults, ...s };
    journalService.reset();
    run.restoredTurn = null;
    run.stateCode = 'attention';
    run.stopCode = null;
    const err = validateSettings(run.settings);
    if (err) {
      run.reason = err;
      return status();
    }
    if (run.settings.automationMode === 'smart' && run.attemptUncertain) {
      run.reason = 'Проверьте неподтверждённую отправку вручную перед новым запуском.';
      return status();
    }
    const ctx = context();
    if (restoreId && (!durableSmartRoute(ctx) || ctx.state !== 'complete' || ctx.busy)) {
      run.reason = 'Для восстановления нужен тот же завершённый ход. Проверьте чат.';
      return status();
    }
    if (getHostname() !== 'chatgpt.com' || !allowed(ctx.route.path)) {
      run.reason = 'Откройте поддерживаемый чат на chatgpt.com.';
      return status();
    }
    if (!ctx.editor || draft(ctx.editor) || (ctx.route.id && !ctx.thread) || blocked(ctx)) {
      run.reason = 'Проверка чата не пройдена. Посмотрите подробности ниже.';
      return status();
    }
    run.token = createId();
    const own = run.token;
    run.mode = 'starting';
    setPhase('Проверка', 'preparing');
    run.reason = null;
    run.startedAt = now();
    run.endedAt = null;
    run.deadlineAt = run.settings.maxRunMinutes
      ? run.startedAt + run.settings.maxRunMinutes * 60000
      : null;
    armDeadline();
    run.route = ctx.route;
    run.boundPath = run.route.path;
    run.iterations = 0;
    run.verified = false;
    run.attemptUncertain = false;
    log.clear();
    report();
    let lease;
    try {
      lease = await sendMessage({
        type: 'LOCK_ACQUIRE',
        key: keyFor(run.route),
        token: own,
      });
    } catch {
      lease = { ok: false };
    }
    if (run.token !== own || run.mode !== 'starting') {
      if (lease?.ok) releaseLease(own);
      return status();
    }
    if (timeExpired()) return status();
    if (!lease?.ok) {
      stop(lease?.reason || 'Не удалось получить блокировку чата.');
      return status();
    }
    /** @type {import('./type').SmartCheckpoint | null} */
    let checkpoint = null;
    if (
      run.settings.automationMode === 'smart' &&
      ctx.route.id &&
      !ctx.route.id.startsWith('local-chatgpt:')
    ) {
      const journal = restoreId
        ? await smartJournal('SMART_CHECKPOINT_TAKE', own, ctx, null, {
            expectedAttemptId: restoreId,
            turnKey: ctx.key,
          })
        : await smartJournal('SMART_ATTEMPT_CHECK', own, ctx, null, { discardCheckpoint: true });
      if (run.token !== own || run.mode !== 'starting') return status();
      if (!journal?.ok) {
        stop(journal?.reason || 'Smart Task: не удалось проверить журнал отправки.');
        run.attemptUncertain = Boolean(journal?.uncertain);
        return status();
      }
      if (restoreId) {
        const saved = journal.checkpoint;
        if (
          !validSmartCheckpoint(saved) ||
          saved.route !== ctx.route.path ||
          saved.turnKey !== ctx.key
        ) {
          stop('Сохранённая сессия недействительна.', 'blocked');
          return status();
        }
        checkpoint = saved;
        run.settings = { ...defaults, ...checkpoint.settings };
        run.startedAt = checkpoint.startedAt;
        run.deadlineAt = checkpoint.deadlineAt;
        run.iterations = checkpoint.iterations;
        armDeadline();
      }
    }
    if (!(await privacy.check()) || run.token !== own || run.mode !== 'starting') return status();
    if (timeExpired()) return status();
    // Re-check after the asynchronous lock acquisition and journal check.
    const fresh = context();
    if (
      fresh.route.path !== run.route.path ||
      !fresh.editor ||
      draft(fresh.editor) ||
      blocked(fresh) ||
      (run.route.id && !fresh.thread) ||
      (checkpoint && (!sameTurn(ctx, fresh) || fresh.state !== 'complete' || fresh.busy))
    ) {
      stop('Чат изменился во время запуска. Проверьте его и запустите снова.');
      return status();
    }
    run.mode = checkpoint ? 'paused' : 'running';
    run.smartStartupPending =
      !checkpoint && run.settings.automationMode === 'smart' && run.settings.smartStartEnabled;
    // With pre-existing instructions, explicitly START from the current completed turn.
    // Classic still waits for a new generation.
    if (
      run.settings.automationMode === 'smart' &&
      !run.smartStartupPending &&
      fresh.route.id &&
      fresh.key &&
      fresh.state === 'complete' &&
      !fresh.busy
    )
      generationService.queueCompleted(fresh, now());
    run.smartState = checkpoint ? { ...checkpoint.smartState } : smartTaskInitialState();
    recoveryService.clear();
    recoveryService.setChecks(checkpoint?.recoveryChecks || 0);
    run.smartHold = false;
    run.restoredTurn = checkpoint ? fresh : null;
    if (checkpoint) {
      generationService.setPending(null);
      run.verified = true;
      setPhase('Пауза', 'paused');
      run.reason = 'Сессия восстановлена. Проверьте ответ и нажмите «Продолжить».';
    } else setPhase('Ожидание генерации', 'awaiting');
    run.unsubscribe = observe(() => stop('Страница закрыта или перезагружена.', 'page_closed'));
    add(
      checkpoint
        ? /** @type {string} */ (run.reason)
        : run.smartStartupPending
          ? 'Запуск Smart Task. Подготовка инструкций.'
          : 'Запуск. Ожидание генерации.',
    );
    refresh();
    return status();
  }

  /** @param {string} why */
  function holdSmart(why) {
    cancelEffectCheck();
    clearCheckpoint();
    run.smartHold = true;
    run.mode = 'paused';
    run.reason = why;
    generationService.setPending(null);
    clock();
    setPhase('Пауза: требуется внимание', 'attention');
    add(why, false, 'warning');
  }

  function pause() {
    if (run.mode !== 'running') return status();
    cancelEffectCheck();
    run.mode = 'paused';
    const attempt = submissionService.current();
    if (attempt?.phase === 'editing') {
      if (attempt.reservationStarted) {
        stop('Smart Task: пауза во время записи попытки. Проверьте отправку перед запуском.');
        return status();
      }
      generationService.setPending(attempt.waiting);
      releaseAttempt();
    }
    clock();
    setPhase('Пауза', 'paused');
    add('Пауза.');
    refresh();
    return status();
  }
  function resume() {
    if (run.mode !== 'paused' || timeExpired()) return status();
    if (run.smartHold && !generationService.hasWork()) return status();
    if (run.restoredTurn) {
      const ctx = context();
      if (
        !sameTurn(run.restoredTurn, ctx) ||
        ctx.state !== 'complete' ||
        ctx.busy ||
        blocked(ctx) ||
        !ctx.editor ||
        draft(ctx.editor)
      ) {
        stop('Восстановленный ход изменился. Проверьте чат.', 'blocked');
        return status();
      }
      generationService.queueCompleted(ctx, now());
      run.restoredTurn = null;
    }
    run.smartHold = false;
    run.reason = null;
    run.mode = 'running';
    generationService.resetDelay();
    recoveryService.resume(now, run.settings.smartRecoveryDelay);
    add('Работа возобновлена.');
    refresh();
    return status();
  }

  return Object.freeze({ begin, stop, pause, resume, holdSmart });
}
