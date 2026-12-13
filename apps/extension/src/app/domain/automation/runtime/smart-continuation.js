'use strict';

// Coordinate the pure Smart Task decision with the current pending turn.
// The controller commits nextState only when the message is submitted.
/**
 * @param {import('./type').SmartContinuationOptions} options
 * @returns {import('./type').SmartContinuation}
 */
function createSmartContinuationService({
  getState,
  readStatus,
  decide,
  marker,
  continuationPrompt,
  add,
  stop,
  holdSmart,
  setPhase,
  schedule,
  send,
}) {
  /**
   * @param {import('../../../../core/integrations/chatgpt/type').ChatContext} ctx
   * @param {string} response
   * @param {number} now
   */
  function inspect(ctx, response, now) {
    const { pending, settings, smartState, iterations } = getState();
    if (!pending) {
      stop('Smart Task: не удалось подтвердить ожидающий ход.', 'blocked');
      return;
    }
    const status = readStatus(/** @type {HTMLElement} */ (ctx.turn), response, settings);
    if (
      !pending.smartPlan ||
      pending.smartPlan.status !== status ||
      (status !== 'TASK_WAITING' && pending.smartPlan.response !== response)
    ) {
      const state =
        status === 'TASK_WAITING' && pending.smartWaitingSince !== undefined
          ? { ...smartState, waitingSince: smartState.waitingSince ?? pending.smartWaitingSince }
          : smartState;
      if (status === 'TASK_WAITING') pending.smartWaitingSince ??= now;
      const decision = decide(status, state, {
        now,
        iterations,
        maxIterations: settings.maxIterations,
        settings,
        response,
      });
      pending.smartPlan = { status, response, decision, dueAt: now + decision.delay };
      add(
        'Smart Task: ' +
          (status === 'NO_STATUS'
            ? 'ответ без маркера'
            : status === 'DISABLED_SAFETY'
              ? 'отключённый защитный статус'
              : status
                ? marker(status, settings)
                : 'статус не распознан'),
        true,
      );
    }
    const { decision, dueAt } = pending.smartPlan;
    const reasons = {
      completed: `Smart Task: задача завершена (${settings.smartCompletedMarker}).`,
      blocked: 'Smart Task: задача заблокирована. Проверьте ответ.',
      confirmation: 'Smart Task: требуется явное подтверждение пользователя.',
      input: 'Smart Task: необходимы данные пользователя.',
      iteration_limit: 'Достигнут лимит автоматических отправок.',
      wait_limit: 'Smart Task: достигнут лимит ожидания события.',
      retry_limit: 'Smart Task: исчерпаны попытки восстановления.',
      unknown_status: 'Smart Task: не удалось уточнить статус задачи.',
      response_loop: 'Smart Task: обнаружены повторяющиеся ответы. Проверьте прогресс задачи.',
      disabled_safety: 'Smart Task: ответ требует вмешательства пользователя. Проверьте чат.',
    };
    if (decision.action === 'stop') {
      stop(reasons[decision.reason], decision.reason);
      return;
    }
    if (decision.action === 'pause') {
      holdSmart(reasons[decision.reason]);
      return;
    }
    if (decision.action === 'wait') {
      if (now - decision.nextState.waitingSince >= settings.smartWaitMinutes * 60000) {
        holdSmart(reasons.wait_limit);
        return;
      }
      if (now < dueAt) {
        setPhase('Smart Task: ожидание события', 'waiting');
        schedule(dueAt);
        return;
      }
    }
    if (!ctx.editor) {
      if (now >= pending.expires) stop('Поле ввода не появилось после ответа.');
      else schedule(pending.expires);
      return;
    }
    const nextStatus =
      decision.reason === 'continue' ? 'TASK_CONTINUE' : status === 'NO_STATUS' ? null : status;
    const message = continuationPrompt(nextStatus, settings);
    if (!message) {
      holdSmart(reasons.unknown_status);
      return;
    }
    setPhase('Smart Task: подготовка отправки', 'preparing');
    send(ctx, message, 'smart-continue');
  }

  return Object.freeze({ inspect });
}
