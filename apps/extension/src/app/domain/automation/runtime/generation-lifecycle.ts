import type { ChatContext } from '../../../../core/integrations/chatgpt';
import type {
  GenerationLifecycle,
  GenerationLifecycleOptions,
  ManualEvidence,
  PendingTurn,
} from './type';

// Own observed generation, pending completed turn, and manual submission evidence.
export function createGenerationLifecycleService({
  getRun,
  getSettings,
  sameTurn,
  readFinalResponse,
  continuationStopReason,
  matchesStop,
  smartTaskStartPrompt,
  continueSmart,
  send,
  clock,
  schedule,
  setPhase,
  stop,
  add,
}: GenerationLifecycleOptions): GenerationLifecycle {
  let generation: ChatContext | null = null;
  let pending: PendingTurn | null = null;
  let manual: ManualEvidence | null = null;
  let gap: { anchor: ChatContext; expires: number } | null = null;

  function identityDetails(anchor: ChatContext, ctx: ChatContext) {
    const key = !ctx.key ? 'отсутствует' : anchor.key === ctx.key ? 'совпадает' : 'отличается';
    const state =
      ctx.state === 'complete' || ctx.state === 'in_progress' ? ctx.state : 'не определено';
    const prompt =
      !anchor.acceptedPromptId || !ctx.acceptedPromptId
        ? 'нет однозначного ID'
        : anchor.acceptedPromptId === ctx.acceptedPromptId
          ? 'совпадает'
          : 'отличается';
    const mounted =
      !anchor.key || !ctx.mountedTurnKeys
        ? 'неизвестно'
        : ctx.mountedTurnKeys.includes(anchor.key)
          ? 'да'
          : 'нет';
    const canonical = ctx.key && ctx.key === ctx.acceptedPromptId ? 'да' : 'нет';
    return (
      'ключ ' +
      key +
      ', состояние ' +
      state +
      ', принятый запрос: ' +
      prompt +
      ', исходный ключ в DOM: ' +
      mounted +
      ', новый ключ равен ID запроса: ' +
      canonical +
      '.'
    );
  }

  // Accept a single canonical completion of the same accepted user message.
  // Never use this exception for pending, submission, retry or checkpoint identity.
  function canonicalCompletion(anchor: ChatContext, ctx: ChatContext): boolean {
    return Boolean(
      anchor.state === 'in_progress' &&
      ctx.state === 'complete' &&
      !ctx.busy &&
      anchor.route.path === ctx.route.path &&
      anchor.id &&
      anchor.id === ctx.id &&
      anchor.id === anchor.route.id &&
      ctx.id === ctx.route.id &&
      anchor.key &&
      ctx.key &&
      anchor.key !== ctx.key &&
      anchor.acceptedPromptId &&
      anchor.acceptedPromptId === ctx.acceptedPromptId &&
      ctx.key === ctx.acceptedPromptId &&
      ctx.mountedTurnKeys &&
      !ctx.mountedTurnKeys.includes(anchor.key) &&
      ctx.thread &&
      ctx.turn,
    );
  }

  // A virtualized transcript may briefly expose an older turn or no turn.
  // Never adopt a different logical turn or dispatch against it.
  function reconcile(ctx: ChatContext, now: number): boolean {
    const anchor = generation || pending;
    if (!anchor) {
      gap = null;
      return false;
    }
    const { mode, settings } = getRun();
    const wrongConversation =
      anchor.route.path !== ctx.route.path ||
      (anchor.id && ctx.id && !sameTurn({ ...anchor, key: ctx.key }, ctx));
    if (wrongConversation) {
      add('Контекст наблюдения: изменился маршрут или идентификатор диалога.', false, 'warning');
      stop('Диалог изменился во время наблюдения.', 'navigation');
      return true;
    }
    if (generation === anchor && !pending && canonicalCompletion(anchor, ctx)) {
      generation = ctx;
      gap = null;
      clock();
      add('Ключ генерации заменён подтверждённым ID того же принятого запроса.');
      return false;
    }
    const promptConflict = Boolean(
      anchor.acceptedPromptId &&
      ctx.acceptedPromptId &&
      anchor.acceptedPromptId !== ctx.acceptedPromptId,
    );
    const matched =
      ctx.key &&
      !promptConflict &&
      sameTurn(anchor, ctx) &&
      (ctx.state === 'complete' || (!pending && ctx.state === 'in_progress')) &&
      (!pending || !ctx.busy);
    if (matched) {
      if (gap?.anchor === anchor) {
        gap = null;
        clock();
        if (pending) {
          pending.readyAt = null;
          pending.expires = now + settings.uiTimeout;
        }
        add('Исходный ход снова доступен; проверяем ответ заново.');
      }
      // Capture evidence that appears after the initial streaming observation,
      // but never overwrite an already accepted message identity.
      if (
        generation === anchor &&
        !anchor.acceptedPromptId &&
        ctx.acceptedPromptId &&
        ctx.state === 'in_progress'
      )
        generation = { ...anchor, acceptedPromptId: ctx.acceptedPromptId };
      return false;
    }
    if (gap?.anchor !== anchor) {
      gap = { anchor, expires: now + settings.uiTimeout };
      add(
        'Контекст наблюдения временно не подтверждён: ' + identityDetails(anchor, ctx),
        false,
        'warning',
      );
    }
    if (now >= gap.expires) {
      add('Итог проверки контекста: ' + identityDetails(anchor, ctx), false, 'warning');
      stop(
        generation
          ? 'Ход диалога изменился во время генерации: исходный ход не восстановился.'
          : 'Не удалось подтвердить завершённый ответ: исходный ход не восстановился.',
      );
      return true;
    }
    setPhase(
      mode === 'paused' ? 'Пауза' : 'Повторная проверка текущего хода',
      mode === 'paused' ? 'paused' : 'awaiting',
    );
    // Re-check even when only layout changed and no observed attribute fired.
    schedule(Math.min(gap.expires, now + 250));
    return true;
  }

  function queueCompleted(ctx: ChatContext, now: number) {
    gap = null;
    pending = { ...ctx, text: '', readyAt: null, expires: now + getSettings().uiTimeout };
  }

  function inspect(ctx: ChatContext, now: number) {
    if (reconcile(ctx, now)) return;
    const { mode, settings, iterations, smartStartupPending } = getRun();
    if (ctx.key && ctx.state === 'in_progress') {
      if (!generation || !sameTurn(generation, ctx)) {
        generation = ctx;
        add(
          'Началась генерация. Принятый запрос: ' +
            (ctx.acceptedPromptId ? 'определён' : 'не определён') +
            '; ключ равен ID запроса: ' +
            (ctx.key === ctx.acceptedPromptId ? 'да' : 'нет') +
            '.',
          true,
        );
      }
      pending = null;
      clock();
      setPhase(
        mode === 'paused' ? 'Пауза' : 'Генерация',
        mode === 'paused' ? 'paused' : 'generating',
      );
      return;
    }
    if (
      ctx.state === 'complete' &&
      !ctx.busy &&
      (generation ||
        (manual?.path === ctx.route.path && now < manual.expires && ctx.key !== manual.key))
    ) {
      generation = manual = null;
      queueCompleted(ctx, now);
      add('Генерация завершена.', true);
    }
    if (
      smartStartupPending &&
      !pending &&
      !manual &&
      !generation &&
      ctx.route.id &&
      ctx.key &&
      ctx.state === 'complete' &&
      !ctx.busy
    ) {
      queueCompleted(ctx, now);
    }
    if (!pending) {
      if (mode === 'running') setPhase('Ожидание генерации', 'awaiting');
      return;
    }
    if (!sameTurn(pending, ctx) || ctx.state !== 'complete' || ctx.busy) {
      if ((!ctx.key || (sameTurn(pending, ctx) && !ctx.state)) && now < pending.expires) {
        schedule(pending.expires);
        return;
      }
      stop('Не удалось подтвердить завершённый ответ.');
      return;
    }
    // A matched completed turn is expected to provide a DOM node; keep the existing failure path.
    const response = readFinalResponse(ctx.turn as HTMLElement);
    if (!response) {
      if (now >= pending.expires) stop('В завершённом ходе не найден видимый финальный ответ.');
      else schedule(pending.expires);
      return;
    }
    if (pending.text !== response || pending.readyAt === null) {
      pending.text = response;
      pending.readyAt = now + settings.delay;
    }
    if (mode === 'paused') {
      clock();
      setPhase('Пауза', 'paused');
      return;
    }
    if (now < pending.readyAt) {
      setPhase('Задержка перед продолжением', 'delay');
      schedule(pending.readyAt);
      return;
    }
    if (settings.automationMode === 'smart') {
      if (!smartStartupPending) {
        continueSmart(ctx, response, now);
        return;
      }
      if (!ctx.editor) {
        if (now >= pending.expires) stop('Поле ввода не появилось после ответа.');
        else schedule(pending.expires);
        return;
      }
      setPhase('Подготовка стартовых инструкций', 'preparing');
      // Preview and outgoing prompt use the same single-line renderer.
      send(ctx, smartTaskStartPrompt(settings.smartGuidance, settings), 'smart-start');
      return;
    }
    const stopReason = continuationStopReason(response, settings, iterations);
    if (stopReason) {
      stop(stopReason, matchesStop(response, settings) ? 'completed' : 'iteration_limit');
      return;
    }
    if (!ctx.editor) {
      if (now >= pending.expires) stop('Поле ввода не появилось после ответа.');
      else schedule(pending.expires);
      return;
    }
    setPhase('Подготовка отправки', 'preparing');
    send(ctx);
  }

  return Object.freeze<GenerationLifecycle>({
    inspect,
    reconcile,
    generation: () => generation,
    pending: () => pending,
    manual: () => manual,
    setGeneration: (value) => {
      generation = value;
      gap = null;
    },
    setPending: (value) => {
      pending = value;
      gap = null;
    },
    setManual: (value) => {
      manual = value;
    },
    queueCompleted,
    takePending: () => {
      const waiting = pending;
      pending = null;
      gap = null;
      return waiting;
    },
    clearObserved: () => {
      pending = generation = null;
      gap = null;
    },
    reset: () => {
      pending = generation = manual = null;
      gap = null;
    },
    hasWork: () => Boolean(pending || generation),
    resetDelay: () => {
      if (pending) pending.readyAt = null;
    },
  });
}
