import type { ChatContext } from '../../../../core/integrations/chatgpt';
import { sameTurn } from '../turn';
import type { SmartContinuation, SmartContinuationOptions, SmartStatus } from './type';

function explicitWaitingExit(status: SmartStatus): boolean {
  return status !== null && status !== 'NO_STATUS' && status !== 'TASK_WAITING';
}

// Coordinate the pure Smart Task decision with the current pending turn.
// Sending budgets commit only at submission; the observed wait clock and exits also
// survive a protective pause or a stable manual transition.
export function createSmartContinuationService({
  getState,
  recordWaiting,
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
}: SmartContinuationOptions): SmartContinuation {
  function inspect(ctx: ChatContext, response: string, now: number) {
    const { pending, settings, smartState, iterations } = getState();
    if (!pending) {
      stop('Smart Task: не удалось подтвердить ожидающий ход.', 'blocked');
      return;
    }
    const status = readStatus(ctx.turn as HTMLElement, response, settings);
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
      // A stable WAITING starts its wall-clock budget even if no check is sent.
      // Keep the submitted count, not the next planned check.
      if (
        status === 'TASK_WAITING' &&
        decision.action !== 'stop' &&
        decision.nextState.waitingSince !== null
      ) {
        recordWaiting({
          waitingSince: decision.nextState.waitingSince,
          waitChecks: smartState.waitChecks,
        });
      }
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
      // holdSmart discards the pending plan. A recognized non-waiting status
      // still ends the waiting episode, without spending a send/retry budget.
      if (explicitWaitingExit(status)) recordWaiting({ waitingSince: null, waitChecks: 0 });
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
    const normalMessage = continuationPrompt(nextStatus, settings);
    const message =
      pending.automationRecovery && decision.reason === 'continue' && normalMessage
        ? `${normalMessage} Проверь актуальное состояние задачи по предыдущим сообщениям. Продолжай с последнего достигнутого этапа, не повторяя выполненные действия. Если задача завершена, используй установленную метку завершения.`
        : normalMessage;
    if (!message) {
      holdSmart(reasons.unknown_status);
      return;
    }
    setPhase('Smart Task: подготовка отправки', 'preparing');
    send(ctx, message, 'smart-continue');
  }

  function recordManualExit(ctx: ChatContext, response: string, now: number) {
    const { pending, settings } = getState();
    if (
      !pending ||
      !ctx.key ||
      ctx.state !== 'complete' ||
      ctx.busy ||
      !sameTurn(pending, ctx) ||
      pending.readyAt === null ||
      now < pending.readyAt ||
      !response ||
      pending.text !== response
    )
      return;
    if (explicitWaitingExit(readStatus(ctx.turn as HTMLElement, response, settings)))
      recordWaiting({ waitingSince: null, waitChecks: 0 });
  }

  return Object.freeze({ inspect, recordManualExit });
}
