import {
  createChatGptAdapter,
  createChatGptComposer,
  observeChatGptPage,
} from '../../../../core/integrations/chatgpt';
import { createPrivacyClient } from '../../privacy/api/privacy-client';
import {
  DEFAULTS,
  matchesStop,
  smartMarker,
  validateSettings,
  validSmartCheckpoint,
} from '../../settings/settings';
import { continuationStopReason } from '../policy';
import {
  createSmartStatusReader,
  smartTaskContinuationPrompt,
  smartTaskDecision,
  smartTaskInitialState,
  smartTaskStartPrompt,
} from '../smart';
import { sameTurn } from '../turn';
import { createControllerCommands } from './controller-commands';
import { createControllerStatus } from './controller-status';
import { createEffectAdmission } from './effect-admission';
import { createGenerationLifecycleService } from './generation-lifecycle';
import { createAutomationLog } from './log';
import { createManualInteractionService } from './manual-interaction';
import { createNavigationService } from './navigation';
import { createOrchestratorBridgeService } from './orchestrator-bridge';
import { createSessionReporter } from './reporter';
import { createAutomationRunState, createRunLifecycleService } from './run-lifecycle';
import { createSmartAttemptService } from './smart-attempt';
import { createSmartContinuationService } from './smart-continuation';
import { createSmartJournalService } from './smart-journal';
import { createSubmissionService } from './submission';
import { createTechnicalRecoveryService } from './technical-recovery';
import { createAutomationTimers } from './timers';
import type { ChatRoute } from '../../../../core/integrations/chatgpt';
import type {
  ControllerMessage,
  ControllerReply,
  ControllerRuntime,
  ContentStorageEvents,
} from './controller.type';
import type {
  ControllerStatus,
  ControllerStatusResult,
  SessionSnapshot,
} from './controller-status.type';
import type { LogReadOptions } from './log.type';
import type { NavigationService } from './navigation.type';
import type { DraftLeaseState } from './orchestrator-bridge.type';
import type { SessionReporter } from './reporter.type';
import type { SubmissionService } from './submission.type';
import type { TechnicalRecoveryService } from './technical-recovery.type';
import type {
  EffectRequest,
  GenerationLifecycle,
  RunLifecycle,
  RunStateCode,
  StopCode,
  TimerPorts,
} from './type';

// The entry uses only the narrow platform ports required by the content controller.
declare const chrome: { runtime: ControllerRuntime; storage?: ContentStorageEvents };

(() => {
  const INSTANCE = '__chatgptAutoContinueController_v1__';
  const host = globalThis as typeof globalThis & {
    __chatgptAutoContinueController_v1__?: boolean;
  };
  if (host[INSTANCE]) return;
  const run = createAutomationRunState(DEFAULTS, smartTaskInitialState);
  let runningRefresh = false,
    again = false;
  // Common narrow ports are shared by the factories, not resolved through a service locator.
  const getSettings = () => run.settings;
  const getToken = () => run.token;
  const isRunning = () => run.mode === 'running';
  const isPrivacyHalted = () => privacyHalted;
  const now = () => Date.now();
  const createId = () => crypto.randomUUID();
  const sendRuntime = (message: ControllerMessage): Promise<ControllerReply> =>
    chrome.runtime.sendMessage(message) as Promise<ControllerReply>;
  const setTimer: TimerPorts['setTimer'] = (callback, delay) => setTimeout(callback, delay);
  const clearTimer: TimerPorts['clearTimer'] = (handle) => clearTimeout(handle ?? undefined);
  const instanceId = createId();
  const log = createAutomationLog({ instanceId, getSettings });
  const { add } = log;
  const reporter: SessionReporter = createSessionReporter({
    instanceId,
    canReport: () => !navigationService.isMoving() && !privacyHalted,
    snapshot,
    getPrivacyRevision: () => privacy.revision(),
    send: sendRuntime,
  });
  const { report } = reporter;
  const localThreads = new Map<string, string>();
  const {
    S,
    interrupted,
    visible,
    all,
    path,
    allowed,
    context,
    text,
    draft,
    blocked,
    checks,
    readFinalResponse,
    hasStandaloneFinalParagraph,
    retryControl,
    rememberLocal,
  } = createChatGptAdapter({ localThreads, getCreation: () => run.creation });
  const readSmartTaskStatus = createSmartStatusReader(hasStandaloneFinalParagraph);
  function keyFor(r: ChatRoute) {
    return r.id ? `chat:${r.id}` : `new:${run.token}`;
  }
  function setPhase(value: string, code: RunStateCode) {
    run.phase = value;
    run.stateCode = code;
  }
  const timers = createAutomationTimers({
    now,
    setTimer,
    clearTimer,
    getDeadline: () => run.deadlineAt,
    isStopped: () => run.mode === 'stopped',
    onExpire: () => stop('Достигнут лимит времени запуска.', 'time_limit'),
    onRefresh: refresh,
  });
  const { timeExpired, armDeadline, clock, schedule } = timers;
  const composer = createChatGptComposer({ visible, text });
  const leaseState: DraftLeaseState = { token: null };
  let privacyHalted = false;
  const privacy = createPrivacyClient(chrome.runtime, () => {
    privacyHalted = true;
    stop('Обработка данных остановлена.', 'user_stop');
  });

  const effects = createEffectAdmission({
    getToken,
    getTimeout: () => run.settings.uiTimeout,
    setTimer,
    clearTimer,
    check: privacy.check,
    halt: privacy.halt,
    isCurrent: (request) =>
      !privacyHalted &&
      run.mode === 'running' &&
      run.token === request.token &&
      (request.kind === 'submit'
        ? submissionService.current() === request.subject
        : recoveryService.current() === request.subject),
    onPermit: refresh,
  });
  const { cancel: cancelEffectCheck, authorize: authorizeEffect } = effects;

  const { prepareDraft, connectOrchestrator } = createOrchestratorBridgeService({
    run,
    leaseState,
    isPrivacyHalted,
    privacy,
    runtime: chrome.runtime,
    getHostname: () => location.hostname,
    createId,
    now,
    sleep: () => new Promise((resolve) => setTimeout(resolve, 300)),
    createAbort: () => new AbortController(),
    pageDocument: document,
    pageWindow: window,
    context,
    draft,
    blocked,
    sameTurn,
    composer,
    keyFor,
    releaseLease,
    interrupted,
    selectors: S,
    all,
    readFinalResponse,
  });

  const journalService = createSmartJournalService({
    send: sendRuntime,
    keyFor,
    getToken,
    getRoute: () => run.route,
  });
  const {
    durableRoute: durableSmartRoute,
    request: smartJournal,
    clear: clearCheckpoint,
  } = journalService;
  const { reserve: reserveSmart, confirm: confirmSmart } = createSmartAttemptService({
    journal: journalService,
    getToken,
    isCurrent: (own, owned) => run.token === own && submissionService.current() === owned,
    isRunning,
    checkpointState: () => ({
      settings: run.settings,
      startedAt: run.startedAt,
      deadlineAt: run.deadlineAt,
      iterations: run.iterations + 1,
      recoveryChecks: recoveryService.checks(),
      smartState: run.smartState,
    }),
    setPhase,
    stop,
    refresh,
  });
  const recoveryService: TechnicalRecoveryService = createTechnicalRecoveryService({
    getState: () => ({
      settings: run.settings,
      attempt: submissionService.current(),
      smartHold: run.smartHold,
      generation: generationService.generation(),
      pending: generationService.pending(),
      smartStartupPending: run.smartStartupPending,
      mode: run.mode,
      iterations: run.iterations,
    }),
    getToken,
    setGeneration: (value) => generationService.setGeneration(value),
    isOffline: () => window.navigator?.onLine === false,
    journal: journalService,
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
  });
  const submissionService: SubmissionService = createSubmissionService({
    getSettings,
    takePending: () => generationService.takePending(),
    isRunning,
    createId,
    now,
    defer: (callback) => queueMicrotask(callback),
    context,
    sameTurn,
    blocked,
    draft,
    text,
    readFinalResponse,
    readSmartTaskStatus,
    all,
    sendSelector: S.send,
    composer,
    durableSmartRoute,
    reserveSmart,
    confirmSmart,
    authorizeEffect,
    recordSubmission: (owned) => {
      if (owned.kind === 'smart-start') run.smartStartupPending = false;
      if (owned.waiting?.smartPlan) run.smartState = owned.waiting.smartPlan.decision.nextState;
    },
    recordConfirmation: () => {
      run.iterations++;
      generationService.confirmContinuation();
      run.verified = true;
      return run.iterations;
    },
    setManual: (value) => generationService.setManual(value),
    timeExpired,
    schedule,
    clock,
    setPhase,
    add,
    holdSmart,
    stop,
    refresh,
  });
  const { send, advance, release: releaseAttempt } = submissionService;
  const { inspect: continueSmart, recordManualExit } = createSmartContinuationService({
    getState: () => ({
      pending: generationService.pending(),
      settings: run.settings,
      smartState: run.smartState,
      iterations: run.iterations,
    }),
    recordWaiting: (waiting) => {
      run.smartState = { ...run.smartState, ...waiting };
    },
    readStatus: readSmartTaskStatus,
    decide: smartTaskDecision,
    marker: smartMarker,
    continuationPrompt: smartTaskContinuationPrompt,
    add,
    stop,
    holdSmart,
    setPhase,
    schedule,
    send,
  });
  const navigationService: NavigationService = createNavigationService({
    getState: () => ({
      token: run.token,
      route: run.route,
      manual: generationService.manual(),
      creation: run.creation,
    }),
    getTime: now,
    getArea: () => document.querySelector('[data-app-shell-active-page="true"]') || document,
    getAttempt: submissionService.current,
    isCurrent: (own) => run.token === own && run.mode !== 'stopped',
    all,
    selectors: S,
    cancelEffectCheck,
    prepareMove: (next, nextCreation, localId) => {
      run.creation = nextCreation;
      if (localId) rememberLocal(next.path, localId);
      generationService.setManual({ ...run.creation, path: next.path });
      clock();
      generationService.clearObserved();
      releaseAttempt();
      run.route = next;
    },
    bindPath: (value) => {
      run.boundPath = value;
    },
    keyFor,
    send: sendRuntime,
    releaseLease,
    setPhase,
    schedule,
    stop,
    add,
    refresh,
  });
  const { moveRoute } = navigationService;
  const { manualSubmit, formSubmit, click, edit } = createManualInteractionService({
    context,
    getState: () => ({
      token: run.token,
      restoredTurn: run.restoredTurn,
      pending: generationService.pending(),
      creation: run.creation,
    }),
    getAttempt: submissionService.current,
    getRecovery: recoveryService.current,
    getTimeout: () => run.settings.uiTimeout,
    getDocument: () => document,
    now,
    isCurrent: (own) => run.token === own && run.mode !== 'stopped',
    all,
    selectors: S,
    clearCheckpoint,
    clearPending: (ctx) => {
      if (run.settings.automationMode === 'smart' && ctx.turn)
        recordManualExit(ctx, readFinalResponse(ctx.turn as HTMLElement) ?? '', now());
      generationService.setPending(null);
    },
    setManual: (value) => generationService.setManual(value),
    cancelNavigationEvidence: () => {
      if (run.creation) run.creation = null;
      if (generationService.manual() && !run.route?.id) generationService.setManual(null);
    },
    retryControl,
    clock,
    stop,
  });
  const generationService: GenerationLifecycle = createGenerationLifecycleService({
    getRun: () => ({
      mode: run.mode,
      settings: run.settings,
      iterations: run.iterations,
      smartStartupPending: run.smartStartupPending,
    }),
    getSettings,
    sameTurn,
    canRecoverContext: (ctx) =>
      !submissionService.current() &&
      !recoveryService.current() &&
      !run.smartHold &&
      !blocked(ctx) &&
      !interrupted.has(ctx.state as string) &&
      (run.settings.clearDraftBeforeSend !== false || !draft(ctx.editor)),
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
  });
  const runLifecycle: RunLifecycle<ControllerStatusResult> = createRunLifecycleService({
    run,
    defaults: DEFAULTS,
    smartTaskInitialState,
    validateSettings,
    validSmartCheckpoint,
    isPrivacyHalted,
    getDraftLease: () => leaseState.token,
    getHostname: () => location.hostname,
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
    sendMessage: sendRuntime,
    releaseLease,
    observe: (pageHide) =>
      observeChatGptPage({
        selectors: S,
        draft,
        refresh,
        click,
        edit,
        manualSubmit,
        formSubmit,
        pageHide,
      }),
    setPhase,
    log,
    add,
    report,
    refresh,
    status,
  });
  const { begin, pause, resume } = runLifecycle;
  const controllerStatus: ControllerStatus = createControllerStatus({
    run,
    generationService,
    recoveryService,
    submissionService,
    timers,
    path,
    isPrivacyHalted,
    timeExpired,
    report,
    context,
    instanceId,
    getReportSequence: reporter.sequence,
    log,
    getPathname: () => location.pathname,
    checks,
    smartTaskContinuationPrompt,
  });
  function releaseLease(old: string) {
    try {
      sendRuntime({ type: 'LOCK_RELEASE', token: old }).catch(() => {});
    } catch {}
  }
  function stop(why?: string, code?: StopCode) {
    return runLifecycle.stop(why, code);
  }
  function snapshot(): SessionSnapshot {
    return controllerStatus.snapshot();
  }
  function status(options?: LogReadOptions): ControllerStatusResult {
    return controllerStatus.status(options);
  }
  function inspect(permit: EffectRequest | null | undefined) {
    if (!['running', 'paused'].includes(run.mode) || navigationService.isMoving() || timeExpired())
      return;
    try {
      chrome.runtime.getManifest();
    } catch {
      stop('Расширение обновлено или отключено. Запустите его снова.');
      return;
    }
    if (!run.route) {
      stop('Не удалось подтвердить текущий чат.', 'navigation');
      return;
    }
    const next = path();
    if (next.path !== run.route.path) {
      moveRoute(next);
      return;
    }
    const ctx = context(),
      observedAt = now();
    const barrier = blocked(ctx);
    if (run.restoredTurn) {
      if (
        !sameTurn(run.restoredTurn, ctx) ||
        barrier ||
        ctx.state !== 'complete' ||
        ctx.busy ||
        !ctx.editor ||
        (draft(ctx.editor) && run.settings.clearDraftBeforeSend === false)
      ) {
        stop('Восстановленный ход изменился. Проверьте чат.', 'blocked');
      }
      return;
    }
    // Do not start a new recovery on a temporarily exposed historical turn.
    // Existing recovery, submissions and explicit service barriers retain priority.
    if (
      !barrier &&
      !interrupted.has(ctx.state as string) &&
      !submissionService.current() &&
      !recoveryService.current() &&
      generationService.reconcile(ctx, observedAt)
    )
      return;
    if (recoveryService.inspect(ctx, observedAt, barrier, permit)) return;
    if (barrier) {
      stop(barrier, 'blocked');
      return;
    }
    if (interrupted.has(ctx.state as string)) {
      stop(`Генерация прервана: ${ctx.state}. Проверьте чат.`, 'blocked');
      return;
    }
    if (submissionService.current() && advance(ctx, observedAt, permit)) return;
    generationService.inspect(ctx, observedAt);
  }
  function holdSmart(why: string) {
    return runLifecycle.holdSmart(why);
  }
  function refresh(permit?: EffectRequest | null) {
    if (privacyHalted) return;
    if (runningRefresh) {
      again = true;
      return;
    }
    runningRefresh = true;
    try {
      do {
        again = false;
        inspect(permit);
        permit = null;
      } while (again);
    } catch (e) {
      console.error('[Auto Continue]', e);
      stop('Ошибка автоматизации. Проверьте чат.');
    } finally {
      runningRefresh = false;
      report();
    }
  }
  const commands = createControllerCommands({
    run,
    leaseState,
    runtime: chrome.runtime,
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
    getReportSequence: reporter.sequence,
    report,
    log,
  });
  // Existing work is cancelled on either durable consent change, even if a new
  // revision is subsequently accepted. Reopening the document is required.
  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (
      area === 'local' &&
      (Object.hasOwn(changes, 'privacyConsent') || Object.hasOwn(changes, 'privacyStopPending'))
    )
      privacy.halt();
  });
  chrome.runtime.onConnect?.addListener(connectOrchestrator);
  chrome.runtime.onMessage.addListener(commands.receive);
  host[INSTANCE] = true;
})();
