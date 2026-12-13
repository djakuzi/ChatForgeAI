'use strict';
(() => {
  const INSTANCE = '__chatgptAutoContinueController_v1__';
  if (globalThis[INSTANCE]) return;
  const run = createAutomationRunState(DEFAULTS, smartTaskInitialState);
  let runningRefresh = false,
    again = false;
  const instanceId = crypto.randomUUID();
  const log = createAutomationLog({ instanceId, getSettings: () => run.settings });
  const { add } = log;
  const reporter = createSessionReporter({
    instanceId,
    canReport: () => !navigationService.isMoving() && !privacyHalted,
    snapshot,
    getPrivacyRevision: () => privacy.revision(),
    send: (message) => chrome.runtime.sendMessage(message),
  });
  const { report } = reporter;
  const localThreads = new Map();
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
    readSmartTaskStatus,
    retryControl,
    rememberLocal,
  } = createChatGptAdapter({ localThreads, getCreation: () => run.creation });
  function keyFor(r) {
    return r.id ? `chat:${r.id}` : `new:${run.token}`;
  }
  function setPhase(value, code) {
    run.phase = value;
    run.stateCode = code;
  }
  const timers = createAutomationTimers({
    now: () => Date.now(),
    setTimer: (callback, delay) => setTimeout(callback, delay),
    clearTimer: (handle) => clearTimeout(handle),
    getDeadline: () => run.deadlineAt,
    isStopped: () => run.mode === 'stopped',
    onExpire: () => stop('Достигнут лимит времени запуска.', 'time_limit'),
    onRefresh: refresh,
  });
  const { timeExpired, armDeadline, clock, schedule } = timers;
  const composer = createChatGptComposer({ visible, text });
  const leaseState = { token: null };
  let privacyHalted = false;
  const privacy = createPrivacyClient(chrome.runtime, () => {
    privacyHalted = true;
    stop('Обработка данных остановлена.', 'user_stop');
  });

  const effects = createEffectAdmission({
    getToken: () => run.token,
    getTimeout: () => run.settings.uiTimeout,
    setTimer: (callback, delay) => setTimeout(callback, delay),
    clearTimer: (handle) => clearTimeout(handle),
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
    isPrivacyHalted: () => privacyHalted,
    privacy,
    runtime: chrome.runtime,
    getHostname: () => location.hostname,
    createId: () => crypto.randomUUID(),
    now: () => Date.now(),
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
    send: (message) => chrome.runtime.sendMessage(message),
    keyFor,
    getToken: () => run.token,
    getRoute: () => run.route,
  });
  const {
    durableRoute: durableSmartRoute,
    request: smartJournal,
    clear: clearCheckpoint,
  } = journalService;
  const { reserve: reserveSmart, confirm: confirmSmart } = createSmartAttemptService({
    journal: journalService,
    getToken: () => run.token,
    isCurrent: (own, owned) => run.token === own && submissionService.current() === owned,
    isRunning: () => run.mode === 'running',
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
  const recoveryService = createTechnicalRecoveryService({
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
    getToken: () => run.token,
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
  const submissionService = createSubmissionService({
    getSettings: () => run.settings,
    takePending: () => generationService.takePending(),
    isRunning: () => run.mode === 'running',
    createId: () => crypto.randomUUID(),
    now: () => Date.now(),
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
  const { inspect: continueSmart } = createSmartContinuationService({
    getState: () => ({
      pending: generationService.pending(),
      settings: run.settings,
      smartState: run.smartState,
      iterations: run.iterations,
    }),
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
  const navigationService = createNavigationService({
    getState: () => ({
      token: run.token,
      route: run.route,
      manual: generationService.manual(),
      creation: run.creation,
    }),
    getTime: () => Date.now(),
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
    send: (message) => chrome.runtime.sendMessage(message),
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
    now: () => Date.now(),
    isCurrent: (own) => run.token === own && run.mode !== 'stopped',
    all,
    selectors: S,
    clearCheckpoint,
    clearPending: () => generationService.setPending(null),
    setManual: (value) => generationService.setManual(value),
    cancelNavigationEvidence: () => {
      if (run.creation) run.creation = null;
      if (generationService.manual() && !run.route.id) generationService.setManual(null);
    },
    retryControl,
    clock,
    stop,
  });
  const generationService = createGenerationLifecycleService({
    getRun: () => ({
      mode: run.mode,
      settings: run.settings,
      iterations: run.iterations,
      smartStartupPending: run.smartStartupPending,
    }),
    getSettings: () => run.settings,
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
  });
  const runLifecycle = createRunLifecycleService({
    run,
    defaults: DEFAULTS,
    smartTaskInitialState,
    validateSettings,
    validSmartCheckpoint,
    isPrivacyHalted: () => privacyHalted,
    getDraftLease: () => leaseState.token,
    getHostname: () => location.hostname,
    createId: () => crypto.randomUUID(),
    now: () => Date.now(),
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
    sendMessage: (message) => chrome.runtime.sendMessage(message),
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
  async function reviewSmartAttempt(message) {
    if (
      privacyHalted ||
      run.mode !== 'stopped' ||
      leaseState.token ||
      message.acknowledged !== true
    )
      return { ok: false, reason: 'Smart Task: остановите запуск и подтвердите ручную проверку.' };
    const before = context();
    if (!durableSmartRoute(before) || before.route.path !== message.expectedRoute)
      return { ok: false, reason: 'Smart Task: не удалось подтвердить текущий чат.' };
    const own = crypto.randomUUID();
    leaseState.token = own;
    try {
      const lease = await chrome.runtime.sendMessage({
        type: 'LOCK_ACQUIRE',
        key: keyFor(before.route),
        token: own,
      });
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
        expectedAttemptId: message.expectedAttemptId,
      });
      if (!privacyHalted && result?.ok && sameTurn(fresh, context())) {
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
  function releaseLease(old) {
    try {
      chrome.runtime.sendMessage({ type: 'LOCK_RELEASE', token: old }).catch(() => {});
    } catch {}
  }
  function stop(why, code) {
    return runLifecycle.stop(why, code);
  }
  function smartWaiting() {
    const plan = generationService.pending()?.smartPlan;
    if (run.mode !== 'running' || run.phase !== 'Smart Task: ожидание события' || !plan) return {};
    return {
      smartWaiting: {
        dueAt: plan.dueAt,
        check: plan.decision.nextState.waitChecks,
        limit: run.settings.smartWaitChecks,
      },
    };
  }
  function recoveryStatus() {
    const recovery = recoveryService.current();
    return run.mode === 'running' && recovery
      ? {
          technicalRecovery: {
            reason: recovery.reason,
            dueAt: recovery.dueAt,
            check: recovery.check,
            limit: run.settings.smartRecoveryChecks,
          },
        }
      : {};
  }
  function snapshot() {
    return {
      mode: run.mode,
      phase: run.phase,
      stateCode:
        run.mode === 'paused'
          ? run.smartHold
            ? 'attention'
            : 'paused'
          : run.mode === 'stopped' && run.attemptUncertain
            ? 'attention'
            : run.stateCode,
      stopCode: run.stopCode,
      startedAt: run.startedAt,
      endedAt: run.endedAt,
      deadlineAt: run.deadlineAt,
      nextActionAt: run.mode === 'running' ? timers.scheduledAt() : null,
      recoveryChecks: recoveryService.checks(),
      reason: run.reason,
      iterations: run.iterations,
      maxIterations: run.settings.maxIterations,
      route: run.boundPath || path().path,
      attemptUncertain: run.attemptUncertain || submissionService.current()?.phase === 'submitted',
      ...smartWaiting(),
      ...recoveryStatus(),
      ...(run.smartHold ? { smartHold: true, canResume: generationService.hasWork() } : {}),
      ...(run.restoredTurn ? { restored: true } : {}),
    };
  }
  function status(options = {}) {
    if (privacyHalted)
      return { mode: 'stopped', rejected: true, reason: 'Обработка данных остановлена.' };
    if (run.mode !== 'stopped') timeExpired();
    report();
    let ctx;
    try {
      ctx = context();
    } catch {}
    return {
      ...snapshot(),
      currentTurnKey: ctx?.key || null,
      canRestoreTurn: Boolean(ctx?.state === 'complete' && !ctx.busy),
      instanceId,
      reportSequence: reporter.sequence(),
      verified: run.verified,
      ...log.snapshot(options),
      route: ctx?.route.path || location.pathname,
      checks: ctx ? checks(ctx) : [],
      settings: {
        automationMode: run.settings.automationMode,
        message: run.settings.message,
        delay: run.settings.delay,
        stopWord: run.settings.stopWord,
        maxRunMinutes: run.settings.maxRunMinutes,
        smartCompletedMarker: run.settings.smartCompletedMarker,
        smartStrategy: run.settings.smartStrategy,
        smartStartEnabled: run.settings.smartStartEnabled,
        ...(run.mode !== 'stopped' && run.settings.automationMode === 'smart'
          ? { smartContinuation: smartTaskContinuationPrompt('TASK_CONTINUE', run.settings) }
          : {}),
      },
    };
  }
  function inspect(permit) {
    if (!['running', 'paused'].includes(run.mode) || navigationService.isMoving() || timeExpired())
      return;
    try {
      chrome.runtime.getManifest();
    } catch {
      stop('Расширение обновлено или отключено. Запустите его снова.');
      return;
    }
    const next = path();
    if (next.path !== run.route.path) {
      moveRoute(next);
      return;
    }
    const ctx = context(),
      now = Date.now();
    const barrier = blocked(ctx);
    if (run.restoredTurn) {
      if (
        !sameTurn(run.restoredTurn, ctx) ||
        barrier ||
        ctx.state !== 'complete' ||
        ctx.busy ||
        !ctx.editor ||
        draft(ctx.editor)
      ) {
        stop('Восстановленный ход изменился. Проверьте чат.', 'blocked');
      }
      return;
    }
    if (recoveryService.inspect(ctx, now, barrier, permit)) return;
    if (barrier) {
      stop(barrier, 'blocked');
      return;
    }
    if (interrupted.has(ctx.state)) {
      stop(`Генерация прервана: ${ctx.state}. Проверьте чат.`, 'blocked');
      return;
    }
    if (submissionService.current() && advance(ctx, now, permit)) return;
    generationService.inspect(ctx, now);
  }
  function holdSmart(why) {
    return runLifecycle.holdSmart(why);
  }
  function refresh(permit) {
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
  function handleCommand(m, _sender, respond) {
    if (m?.type === 'LEASE_PING') {
      respond({
        alive:
          (run.token === m.token && run.mode !== 'stopped') ||
          (leaseState.token !== null && leaseState.token === m.token),
      });
      return;
    }
    if (m?.type === 'PRIVACY_STOP') {
      if (
        _sender.id !== chrome.runtime.id ||
        _sender.url !== chrome.runtime.getURL('background.js') ||
        _sender.tab
      )
        return;
      privacy.halt();
      // A draft/port operation owns its lease until its finally block completes.
      respond({ ok: run.mode === 'stopped' && leaseState.token === null });
      return;
    }
    if (privacyHalted) {
      respond({
        ok: false,
        mode: 'stopped',
        rejected: true,
        reason: 'Обработка данных остановлена.',
      });
      return;
    }
    if (m?.type === 'ORCHESTRATOR_PREPARE_DRAFT') {
      if (
        _sender.id !== chrome.runtime.id ||
        _sender.url !== chrome.runtime.getURL('orchestrator.html')
      ) {
        respond({ ok: false, reason: 'Недопустимый источник команды.' });
        return;
      }
      prepareDraft(m).then(respond, () =>
        respond({ ok: false, reason: 'Не удалось проверить чат. Проверьте поле ввода вручную.' }),
      );
      return true;
    }
    if (m?.type === 'SMART_REVIEW_ATTEMPT') {
      if (_sender.id !== chrome.runtime.id || _sender.url !== chrome.runtime.getURL('popup.html')) {
        respond({ ok: false, reason: 'Недопустимый источник команды.' });
        return;
      }
      reviewSmartAttempt(m).then(respond);
      return true;
    }
    if (m?.type === 'SESSION_STATUS') {
      if (run.mode !== 'stopped') timeExpired();
      report();
      respond({ ...snapshot(), instanceId, reportSequence: reporter.sequence() });
      return;
    }
    if (m?.type === 'STATUS') {
      respond(status(m));
      return;
    }
    if (
      ['START', 'PAUSE', 'RESUME'].includes(m?.type) &&
      m.expectedRoute &&
      m.expectedRoute !== path().path
    ) {
      respond({ ...status(), rejected: true, reason: 'Чат изменился до выполнения команды.' });
      return;
    }
    if (m?.type === 'SMART_RESTORE') {
      if (
        _sender.id !== chrome.runtime.id ||
        _sender.url !== chrome.runtime.getURL('popup.html') ||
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
  chrome.runtime.onMessage.addListener((m, sender, respond) => {
    if (['LEASE_PING', 'PRIVACY_STOP'].includes(m?.type)) return handleCommand(m, sender, respond);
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
      ].includes(m?.type)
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
      if (!allowed || privacyHalted) deny();
      else handleCommand(m, sender, respond);
    }, deny);
    return true;
  });
  globalThis[INSTANCE] = true;
})();
