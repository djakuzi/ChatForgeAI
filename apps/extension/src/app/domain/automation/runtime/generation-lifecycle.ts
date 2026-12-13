import type { ChatContext } from '../../../../core/integrations/chatgpt/type';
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

  function queueCompleted(ctx: ChatContext, now: number) {
    pending = { ...ctx, text: '', readyAt: null, expires: now + getSettings().uiTimeout };
  }

  function inspect(ctx: ChatContext, now: number) {
    const { mode, settings, iterations, smartStartupPending } = getRun();
    if (ctx.key && ctx.state === 'in_progress') {
      if (!generation || !sameTurn(generation, ctx)) {
        generation = ctx;
        add('Началась генерация.', true);
      }
      pending = null;
      clock();
      setPhase(
        mode === 'paused' ? 'Пауза' : 'Генерация',
        mode === 'paused' ? 'paused' : 'generating',
      );
      return;
    }
    if (generation && !sameTurn(generation, ctx)) {
      if (!ctx.key) return;
      stop('Ход диалога изменился во время генерации.');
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
    generation: () => generation,
    pending: () => pending,
    manual: () => manual,
    setGeneration: (value) => {
      generation = value;
    },
    setPending: (value) => {
      pending = value;
    },
    setManual: (value) => {
      manual = value;
    },
    queueCompleted,
    takePending: () => {
      const waiting = pending;
      pending = null;
      return waiting;
    },
    clearObserved: () => {
      pending = generation = null;
    },
    reset: () => {
      pending = generation = manual = null;
    },
    hasWork: () => Boolean(pending || generation),
    resetDelay: () => {
      if (pending) pending.readyAt = null;
    },
  });
}
