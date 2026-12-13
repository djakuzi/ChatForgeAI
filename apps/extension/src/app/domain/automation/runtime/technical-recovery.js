'use strict';

// Own recovery state and budget; the controller owns the run and its DOM context.
/**
 * @param {import('./technical-recovery.type').TechnicalRecoveryOptions} options
 * @returns {import('./technical-recovery.type').TechnicalRecoveryService}
 */
function createTechnicalRecoveryService({
  getState,
  getToken,
  setGeneration,
  isOffline,
  journal,
  sameTurn,
  draft,
  retryControl,
  interrupted,
  authorizeEffect,
  timeExpired,
  clock,
  schedule,
  setPhase,
  stop,
  refresh,
  add,
}) {
  /** @type {import('./type').RecoveryState | null} */
  let recovery = null;
  let recoveryChecks = 0;

  /**
   * @param {import('../../../../core/integrations/chatgpt/type').ChatContext} ctx
   * @param {number} now
   * @param {string | null} barrier
   * @param {import('./type').EffectRequest | null} [permit]
   */
  function inspect(ctx, now, barrier, permit) {
    const {
      settings,
      attempt,
      smartHold,
      generation,
      pending,
      smartStartupPending,
      mode,
      iterations,
    } = getState();
    if (settings.automationMode !== 'smart' || !settings.smartRecoveryEnabled) return false;
    const offline = isOffline();
    // Never recover by sending again while any prior submission is unresolved.
    if (attempt) {
      if (offline) {
        stop('Соединение потеряно во время отправки. Проверьте чат.');
        return true;
      }
      return false;
    }
    if (smartHold) return false;
    if (journal.clearing()) return true;
    if (recovery && (!ctx.thread || !sameTurn(recovery.anchor, ctx))) {
      stop('Диалог изменился во время восстановления. Проверьте чат.');
      return true;
    }
    if (ctx.editor && draft(ctx.editor) && recovery) {
      stop('Обнаружен черновик во время восстановления. Черновик сохранён.');
      return true;
    }
    const retry =
      generation && sameTurn(generation, ctx) && journal.durableRoute(ctx)
        ? retryControl(ctx)
        : null;
    // A visible confirmation, service limit or explicit cancellation always wins.
    if ((barrier && !retry) || (interrupted.has(/** @type {string} */ (ctx.state)) && !retry)) {
      if (!(
        recovery?.retrying &&
        !barrier &&
        ['error', 'failed'].includes(/** @type {string} */ (ctx.state))
      ))
        return false;
    }
    if (recovery?.retrying) {
      if (ctx.state === 'in_progress' || ctx.state === 'complete') {
        add('Повторная генерация подтверждена интерфейсом.', false, 'success');
        recovery = null;
        clock();
      } else {
        if (mode === 'paused') return true;
        if (now >= recovery.dueAt) stop('Повторная генерация не подтверждена. Проверьте чат.');
        else schedule(recovery.dueAt);
        return true;
      }
    }
    const signal = offline
      ? 'Нет соединения'
      : retry
        ? 'Ошибка генерации'
        : !ctx.editor && ctx.state === 'complete' && (pending || generation || smartStartupPending)
          ? 'Редактор временно недоступен'
          : null;
    if (!signal) {
      if (recovery) {
        recovery = null;
        clock();
        if (pending) {
          pending.expires = now + settings.uiTimeout;
          pending.readyAt = null;
        }
        add('Технический сбой устранён.', false, 'success');
      }
      return false;
    }
    // Only resume an identified, unchanged canonical turn with no user draft.
    if (!journal.durableRoute(ctx) || !ctx.key || (ctx.editor && draft(ctx.editor))) return false;
    if (mode === 'paused') return true;
    if (offline && ctx.state === 'in_progress' && !generation) setGeneration(ctx);
    if (recovery && now < recovery.dueAt) {
      schedule(recovery.dueAt);
      return true;
    }
    if (journal.checkpointId() || journal.clearing()) {
      const own = getToken();
      if (!journal.clearing())
        journal.clear().then((ok) => {
          if (getToken() !== own) return;
          if (!ok) stop('Не удалось аннулировать сохранённую сессию.', 'blocked');
          else refresh();
        });
      return true;
    }
    if (recovery && retry && !offline && ctx.editor) {
      if (iterations >= settings.maxIterations) {
        stop('Достигнут лимит автоматических отправок.', 'iteration_limit');
        return true;
      }
      if (timeExpired()) return true;
      if (permit?.kind !== 'retry' || permit.subject !== recovery) {
        authorizeEffect('retry', recovery);
        return true;
      }
      recovery.retrying = true;
      recovery.dueAt = now + settings.uiTimeout;
      add('Повтор генерации через кнопку Retry.', false, 'warning');
      schedule(recovery.dueAt);
      retry.click();
      return true;
    }
    if (recoveryChecks >= settings.smartRecoveryChecks) {
      stop('Исчерпаны проверки восстановления: ' + signal + '.');
      return true;
    }
    const delay =
      Math.min(
        600,
        settings.smartRecoveryDelay * (settings.smartRecoveryBackoff ? 2 ** recoveryChecks : 1),
      ) * 1000;
    recovery = {
      anchor: ctx,
      reason: signal,
      check: ++recoveryChecks,
      dueAt: now + delay,
      retrying: false,
    };
    setPhase('Восстановление', 'recovery');
    add(signal + ': проверка через ' + delay / 1000 + ' сек.', false, 'warning');
    schedule(recovery.dueAt);
    return true;
  }

  /**
   * @param {() => number} now
   * @param {number} delay
   */
  function resume(now, delay) {
    if (recovery && !recovery.retrying) recovery.dueAt = now() + delay * 1000;
  }

  return Object.freeze({
    inspect,
    current: () => recovery,
    checks: () => recoveryChecks,
    clear: () => {
      recovery = null;
    },
    setChecks: (value) => {
      recoveryChecks = value;
    },
    resume,
  });
}
