import type { ChatContext } from '../../../../core/integrations/chatgpt';
import type { SubmissionOptions, SubmissionService } from './submission.type';
import type { EffectRequest, SubmissionAttempt } from './type';

// Own the active attempt and composer interaction. Run state and counters stay in the controller.
export function createSubmissionService({
  getSettings,
  takePending,
  isRunning,
  createId,
  now,
  defer,
  context,
  sameTurn,
  blocked,
  draft,
  text,
  readFinalResponse,
  readSmartTaskStatus,
  all,
  sendSelector,
  composer,
  durableSmartRoute,
  reserveSmart,
  confirmSmart,
  authorizeEffect,
  recordSubmission,
  recordConfirmation,
  setManual,
  timeExpired,
  schedule,
  clock,
  setPhase,
  add,
  holdSmart,
  stop,
  refresh,
}: SubmissionOptions): SubmissionService {
  let attempt: SubmissionAttempt | null = null;

  function releaseAttempt() {
    const owned = attempt;
    attempt = null;
    composer.release(owned, owned?.message);
  }

  function send(
    ctx: ChatContext,
    message = getSettings().message,
    kind: SubmissionAttempt['kind'] = 'continuation',
  ) {
    if (timeExpired()) return;
    const settings = getSettings();
    if (!ctx.editor || (draft(ctx.editor) && settings.clearDraftBeforeSend === false)) {
      stop('В поле есть черновик или поле недоступно. Проверьте чат.');
      return;
    }
    if (settings.automationMode === 'smart' && !durableSmartRoute(ctx)) {
      stop('Smart Task: дождитесь постоянного адреса и идентификатора чата.');
      return;
    }
    const initialDraft = text(ctx.editor);
    const waiting = takePending();
    attempt = {
      ...ctx,
      editor: ctx.editor,
      waiting,
      message,
      kind,
      attemptId: createId(),
      phase: 'editing',
      expires: now() + settings.uiTimeout,
      inserted: false,
      userEdited: false,
    };
    ctx.editor.focus({ preventScroll: true });
    const current = context();
    if (
      !sameTurn(attempt, current) ||
      current.editor !== ctx.editor ||
      current.state !== 'complete' ||
      current.busy ||
      blocked(current) ||
      text(ctx.editor) !== initialDraft ||
      (draft(ctx.editor) && settings.clearDraftBeforeSend === false)
    ) {
      stop('Форма или диалог изменились перед вводом.');
      return;
    }
    const replaceDraft = draft(ctx.editor);
    const result = composer.insert(ctx.editor, attempt.message, replaceDraft);
    if (replaceDraft && result.inserted) add('Черновик автоматически заменён.', false);
    attempt.inserted = result.inserted;
    if (!result.inserted) {
      stop(
        result.reason === 'focus'
          ? 'Не удалось установить фокус в редакторе.'
          : 'Редактор не принял сообщение. Проверьте поле ввода.',
      );
      return;
    }
    defer(refresh);
  }
  function advance(ctx: ChatContext, now: number, permit?: EffectRequest | null) {
    if (!attempt) return false;
    const settings = getSettings();
    if (attempt.phase === 'submitted') {
      if (
        ctx.state === 'in_progress' ||
        (ctx.key && ctx.key !== attempt.key) ||
        attempt.confirming
      ) {
        if (attempt.reserved && !attempt.confirmed) {
          if (now >= attempt.expires) {
            stop('Smart Task: истёк срок сохранения подтверждения отправки.');
            return true;
          }
          if (!attempt.confirming) confirmSmart(attempt, ctx);
          schedule(attempt.expires);
          return true;
        }
        const iterations = recordConfirmation();
        add(
          `Отправка подтверждена интерфейсом: ${iterations}/${settings.maxIterations}.`,
          false,
          'success',
        );
        setManual({ path: ctx.route.path, key: attempt.key, expires: now + settings.uiTimeout });
        releaseAttempt();
        clock();
        return false;
      }
    } else {
      const planned = attempt.waiting?.smartPlan?.decision;
      if (
        planned?.action === 'wait' &&
        now - planned.nextState.waitingSince >= settings.smartWaitMinutes * 60000
      ) {
        // A reservation may already exist in the journal. Keep the attempt
        // visible to stop() so its uncertainty cannot be silently discarded.
        if (attempt.reservationStarted) {
          stop('Smart Task: лимит ожидания истёк после записи попытки. Проверьте отправку.');
        } else {
          releaseAttempt();
          holdSmart('Smart Task: достигнут лимит ожидания события.');
        }
        return true;
      }
      if (
        !isRunning() ||
        !sameTurn(attempt, ctx) ||
        ctx.editor !== attempt.editor ||
        ctx.state !== 'complete' ||
        ctx.busy ||
        attempt.userEdited ||
        text(ctx.editor) !== attempt.message ||
        (attempt.waiting?.smartPlan &&
          (readFinalResponse(ctx.turn as HTMLElement) !== attempt.waiting.text ||
            readSmartTaskStatus(ctx.turn as HTMLElement, attempt.waiting.text, settings) !==
              attempt.waiting.smartPlan.status))
      ) {
        stop('Поле ввода или состояние диалога изменилось перед отправкой.');
        return true;
      }
      const buttons = all(ctx.form as HTMLElement, sendSelector).filter(
        (b) => b.matches(':enabled') && !b.closest('[aria-disabled="true"]'),
      );
      if (buttons.length === 1) {
        if (timeExpired()) return true;
        if (now >= attempt.expires) {
          stop('Истёк срок подготовки отправки.');
          return true;
        }
        if (settings.automationMode === 'smart' && !attempt.reserved) {
          if (!attempt.reservationStarted) reserveSmart(attempt);
          schedule(attempt.expires);
          return true;
        }
        if (permit?.kind !== 'submit' || permit.subject !== attempt) {
          authorizeEffect('submit', attempt);
          schedule(attempt.expires);
          return true;
        }
        attempt.phase = 'submitted';
        recordSubmission(attempt);
        attempt.expires = now + settings.uiTimeout;
        setPhase('Подтверждение отправки', 'sending');
        add('Сообщение передано интерфейсу; ожидаем подтверждение.', true);
        buttons[0].click();
      }
    }
    if (now >= attempt.expires)
      stop(
        attempt.phase === 'submitted'
          ? 'Отправка не подтверждена. Проверьте чат перед повторным запуском.'
          : 'Кнопка отправки недоступна.',
      );
    else schedule(attempt.expires);
    return true;
  }

  return Object.freeze({ send, advance, release: releaseAttempt, current: () => attempt });
}
