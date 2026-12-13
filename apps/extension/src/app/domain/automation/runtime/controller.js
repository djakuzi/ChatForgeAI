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
  let draftLease = null;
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

  async function prepareDraft(message) {
    const reject = (why) => ({ ok: false, reason: why });
    if (privacyHalted || run.mode !== 'stopped' || draftLease || run.attemptUncertain)
      return reject('Остановите автоматизацию и проверьте предыдущую отправку.');
    if (
      typeof message.prompt !== 'string' ||
      !message.prompt.trim() ||
      message.prompt.length > 200000
    )
      return reject('Некорректный размер промпта. Используйте ручное копирование.');
    function ready(ctx) {
      return (
        location.hostname === 'chatgpt.com' &&
        ctx.route.id &&
        ctx.route.path === message.expectedRoute &&
        ctx.thread &&
        ctx.editor &&
        ctx.state === 'complete' &&
        !ctx.busy &&
        !draft(ctx.editor) &&
        !blocked(ctx)
      );
    }
    const before = context();
    if (!ready(before)) return reject('Чат не готов или уже содержит черновик.');
    const own = crypto.randomUUID();
    draftLease = own;
    try {
      const lease = await chrome.runtime.sendMessage({
        type: 'LOCK_ACQUIRE',
        key: keyFor(before.route),
        token: own,
      });
      if (!lease?.ok) return reject(lease?.reason || 'Не удалось получить блокировку чата.');
      if (!(await privacy.check())) return reject('Обработка данных остановлена.');
      const current = context();
      if (
        draftLease !== own ||
        run.mode !== 'stopped' ||
        !ready(current) ||
        current.editor !== before.editor ||
        current.key !== before.key
      )
        return reject('Чат изменился до подготовки черновика.');
      current.editor.focus({ preventScroll: true });
      const fresh = context();
      if (
        draftLease !== own ||
        !ready(fresh) ||
        fresh.editor !== current.editor ||
        fresh.key !== current.key
      )
        return reject('Поле ввода изменилось до подготовки черновика.');
      const result = composer.insert(fresh.editor, message.prompt);
      if (result.reason === 'focus' || !composer.matchesMultiline(fresh.editor, message.prompt))
        return reject('Ввод не подтверждён. Проверьте черновик вручную; повтор не выполнялся.');
      return { ok: true };
    } catch {
      return reject('Не удалось подтвердить подготовку. Проверьте поле ввода вручную.');
    } finally {
      if (draftLease === own) draftLease = null;
      releaseLease(own);
    }
  }
  // One explicit orchestrator turn, sharing the normal controller's chat lease.
  function connectOrchestrator(port) {
    if (
      port.name !== 'orchestrator-turn' ||
      port.sender?.id !== chrome.runtime.id ||
      port.sender?.url !== chrome.runtime.getURL('orchestrator.html')
    )
      return;
    let cancelled = false;
    let disconnected = false;
    let started = false;
    port.onDisconnect.addListener(() => {
      cancelled = true;
      disconnected = true;
    });
    port.onMessage.addListener(async (message) => {
      if (started) return;
      started = true;
      let own = null;
      let acquired = false;
      const events = new AbortController();
      const sleep = () => new Promise((resolve) => setTimeout(resolve, 300));
      const check = () => {
        if (cancelled || privacyHalted) throw Error('Автоматическая передача остановлена.');
        chrome.runtime.getManifest();
        const ctx = context();
        if (ctx.route.path !== message.expectedRoute || location.hostname !== 'chatgpt.com')
          throw Error('Назначенный чат изменился.');
        const barrier = blocked(ctx);
        if (barrier) throw Error(barrier);
        if (interrupted.has(ctx.state)) throw Error('Генерация прервана.');
        return ctx;
      };
      try {
        if (!(await privacy.check())) throw Error('Обработка данных остановлена.');
        if (
          run.mode !== 'stopped' ||
          draftLease ||
          run.attemptUncertain ||
          typeof message.prompt !== 'string' ||
          !message.prompt.trim() ||
          message.prompt.length > 200000
        )
          throw Error('Чат занят, отправка неоднозначна или промпт некорректен.');
        own = crypto.randomUUID();
        draftLease = own;
        const loadingDeadline = Date.now() + 30000;
        let before;
        while (Date.now() < loadingDeadline) {
          if (!(await privacy.check())) throw Error('Обработка данных остановлена.');
          before = check();
          if (before.route.id && before.thread && before.editor && before.state === 'complete')
            break;
          if (before.busy || before.state === 'in_progress')
            throw Error('В назначенном чате уже выполняется генерация.');
          await sleep();
        }
        if (
          !before?.route.id ||
          !before.thread ||
          !before.key ||
          !before.editor ||
          before.state !== 'complete' ||
          before.busy ||
          draft(before.editor)
        )
          throw Error('Чат не готов или содержит пользовательский черновик.');
        const lease = await chrome.runtime.sendMessage({
          type: 'LOCK_ACQUIRE',
          key: keyFor(before.route),
          token: own,
        });
        if (!lease?.ok) throw Error(lease?.reason || 'Не удалось заблокировать чат.');
        acquired = true;
        if (!(await privacy.check())) throw Error('Обработка данных остановлена.');
        const onEdit = (event) => {
          if (event.isTrusted && event.target.closest?.(S.editor)) cancelled = true;
        };
        document.addEventListener('beforeinput', onEdit, { capture: true, signal: events.signal });
        document.addEventListener('compositionstart', onEdit, {
          capture: true,
          signal: events.signal,
        });
        document.addEventListener(
          'click',
          (event) => {
            if (event.isTrusted && event.target.closest?.(S.send + ', ' + S.stop)) cancelled = true;
          },
          { capture: true, signal: events.signal },
        );
        window.addEventListener('pagehide', () => (cancelled = true), { signal: events.signal });
        let ctx = check();
        if (
          draftLease !== own ||
          run.mode !== 'stopped' ||
          !sameTurn(before, ctx) ||
          ctx.editor !== before.editor ||
          ctx.state !== 'complete' ||
          ctx.busy ||
          draft(ctx.editor)
        )
          throw Error('Чат изменился перед подготовкой сообщения.');
        ctx.editor.focus({ preventScroll: true });
        ctx = check();
        if (
          !sameTurn(before, ctx) ||
          ctx.editor !== before.editor ||
          ctx.state !== 'complete' ||
          ctx.busy ||
          draft(ctx.editor)
        )
          throw Error('Поле ввода изменилось.');
        const inserted = composer.insert(ctx.editor, message.prompt);
        if (inserted.reason === 'focus') throw Error('Не удалось установить фокус редактора.');
        const draftDeadline = Date.now() + 1500;
        const sendDeadline = Date.now() + 12000;
        let confirmed = false;
        let sent = false;
        while (Date.now() < sendDeadline) {
          if (!(await privacy.check())) throw Error('Обработка данных остановлена.');
          ctx = check();
          if (
            draftLease !== own ||
            !sameTurn(before, ctx) ||
            ctx.editor !== before.editor ||
            ctx.state !== 'complete' ||
            ctx.busy
          )
            throw Error('Чат изменился перед отправкой.');
          if (!composer.matchesMultiline(ctx.editor, message.prompt)) {
            if (confirmed || Date.now() >= draftDeadline)
              throw Error(
                `Черновик не совпадает с промптом (ожидалось ${message.prompt.length}, отображается ${ctx.editor.innerText.length} символов). Проверьте его вручную; повторного ввода не было.`,
              );
            await sleep();
            continue;
          }
          confirmed = true;
          const buttons = all(ctx.form, S.send).filter(
            (button) => button.matches(':enabled') && !button.closest('[aria-disabled="true"]'),
          );
          if (buttons.length === 1) {
            sent = true;
            buttons[0].click();
            break;
          }
          await sleep();
        }
        if (!sent) throw Error('Кнопка отправки недоступна. Черновик сохранён.');
        const confirmationDeadline = Date.now() + 30000;
        const responseDeadline = Date.now() + 20 * 60 * 1000;
        let turnKey = null;
        let stable = '';
        let stableAt = 0;
        while (Date.now() < responseDeadline) {
          if (!(await privacy.check())) throw Error('Обработка данных остановлена.');
          ctx = check();
          if (ctx.key && ctx.key !== before.key) {
            if (turnKey && turnKey !== ctx.key) throw Error('Ход диалога изменился.');
            turnKey = ctx.key;
          }
          if (!turnKey && Date.now() > confirmationDeadline)
            throw Error('Отправка не подтверждена. Не повторяйте её без проверки.');
          if (turnKey && ctx.key === turnKey && ctx.state === 'complete' && !ctx.busy) {
            const code = all(ctx.turn, S.body).flatMap((body) => all(body, 'pre code'));
            const response =
              code.length === 1 ? code[0].innerText.trim() : readFinalResponse(ctx.turn);
            if (response !== stable) {
              stable = response;
              stableAt = Date.now();
            } else if (stable && Date.now() - stableAt >= 1200) {
              if (stable.length > 200000)
                throw Error('Ответ превышает лимит JSON: 200000 символов.');
              port.postMessage({ ok: true, response: stable });
              return;
            }
          } else {
            stable = '';
          }
          await sleep();
        }
        throw Error('Истёк лимит ожидания ответа. Проверьте чат вручную.');
      } catch (error) {
        if (!disconnected) {
          try {
            port.postMessage({ ok: false, reason: error.message });
          } catch {}
        }
      } finally {
        events.abort();
        if (draftLease === own) draftLease = null;
        if (acquired) releaseLease(own);
      }
    });
  }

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
    getDraftLease: () => draftLease,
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
    if (privacyHalted || run.mode !== 'stopped' || draftLease || message.acknowledged !== true)
      return { ok: false, reason: 'Smart Task: остановите запуск и подтвердите ручную проверку.' };
    const before = context();
    if (!durableSmartRoute(before) || before.route.path !== message.expectedRoute)
      return { ok: false, reason: 'Smart Task: не удалось подтвердить текущий чат.' };
    const own = crypto.randomUUID();
    draftLease = own;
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
      if (draftLease === own) draftLease = null;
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
          (draftLease !== null && draftLease === m.token),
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
      respond({ ok: run.mode === 'stopped' && draftLease === null });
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
      if (draftLease) {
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
