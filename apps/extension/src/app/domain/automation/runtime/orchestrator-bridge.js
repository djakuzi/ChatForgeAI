'use strict';

// Share the draft lease with automation and manual Smart Task review.
/**
 * @param {import('./orchestrator-bridge.type').OrchestratorBridgeOptions} options
 * @returns {import('./orchestrator-bridge.type').OrchestratorBridge}
 */
function createOrchestratorBridgeService({
  run,
  leaseState,
  isPrivacyHalted,
  privacy,
  runtime,
  getHostname,
  createId,
  now,
  sleep,
  createAbort,
  pageDocument,
  pageWindow,
  context,
  draft,
  blocked,
  sameTurn,
  composer,
  keyFor,
  releaseLease,
  interrupted,
  selectors,
  all,
  readFinalResponse,
}) {
  /** @param {import('./orchestrator-bridge.type').DraftRequest} message */
  async function prepareDraft(message) {
    /** @param {string} why */
    const reject = (why) => ({ ok: false, reason: why });
    if (isPrivacyHalted() || run.mode !== 'stopped' || leaseState.token || run.attemptUncertain)
      return reject('Остановите автоматизацию и проверьте предыдущую отправку.');
    if (
      typeof message.prompt !== 'string' ||
      !message.prompt.trim() ||
      message.prompt.length > 200000
    )
      return reject('Некорректный размер промпта. Используйте ручное копирование.');
    /**
     * @param {import('../../../../core/integrations/chatgpt/type').ChatContext} ctx
     * @returns {ctx is import('./orchestrator-bridge.type').ReadyDraftContext}
     */
    function ready(ctx) {
      return Boolean(
        getHostname() === 'chatgpt.com' &&
        ctx.route.id &&
        ctx.route.path === message.expectedRoute &&
        ctx.thread &&
        ctx.editor &&
        ctx.state === 'complete' &&
        !ctx.busy &&
        !draft(ctx.editor) &&
        !blocked(ctx),
      );
    }
    const before = context();
    if (!ready(before)) return reject('Чат не готов или уже содержит черновик.');
    const own = createId();
    leaseState.token = own;
    try {
      const lease =
        /** @type {import('./orchestrator-bridge.type').LeaseResult | null | undefined} */ (
          await runtime.sendMessage({
            type: 'LOCK_ACQUIRE',
            key: keyFor(before.route),
            token: own,
          })
        );
      if (!lease?.ok) return reject(lease?.reason || 'Не удалось получить блокировку чата.');
      if (!(await privacy.check())) return reject('Обработка данных остановлена.');
      const current = context();
      if (
        leaseState.token !== own ||
        run.mode !== 'stopped' ||
        !ready(current) ||
        current.editor !== before.editor ||
        current.key !== before.key
      )
        return reject('Чат изменился до подготовки черновика.');
      current.editor.focus({ preventScroll: true });
      const fresh = context();
      if (
        leaseState.token !== own ||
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
      if (leaseState.token === own) leaseState.token = null;
      releaseLease(own);
    }
  }
  // One explicit orchestrator turn, sharing the normal controller's chat lease.
  /** @param {import('./orchestrator-bridge.type').OrchestratorPort} port */
  function connectOrchestrator(port) {
    if (
      port.name !== 'orchestrator-turn' ||
      port.sender?.id !== runtime.id ||
      port.sender?.url !== runtime.getURL('orchestrator.html')
    )
      return;
    let cancelled = false;
    let disconnected = false;
    let started = false;
    port.onDisconnect.addListener(() => {
      cancelled = true;
      disconnected = true;
    });
    port.onMessage.addListener(async (payload) => {
      const message = /** @type {import('./orchestrator-bridge.type').DraftRequest} */ (payload);
      if (started) return;
      started = true;
      /** @type {string | null} */
      let own = null;
      let acquired = false;
      const events = createAbort();
      const check = () => {
        if (cancelled || isPrivacyHalted()) throw Error('Автоматическая передача остановлена.');
        runtime.getManifest();
        const ctx = context();
        if (ctx.route.path !== message.expectedRoute || getHostname() !== 'chatgpt.com')
          throw Error('Назначенный чат изменился.');
        const barrier = blocked(ctx);
        if (barrier) throw Error(barrier);
        if (interrupted.has(/** @type {string} */ (ctx.state))) throw Error('Генерация прервана.');
        return ctx;
      };
      try {
        if (!(await privacy.check())) throw Error('Обработка данных остановлена.');
        if (
          run.mode !== 'stopped' ||
          leaseState.token ||
          run.attemptUncertain ||
          typeof message.prompt !== 'string' ||
          !message.prompt.trim() ||
          message.prompt.length > 200000
        )
          throw Error('Чат занят, отправка неоднозначна или промпт некорректен.');
        own = createId();
        leaseState.token = own;
        const loadingDeadline = now() + 30000;
        let before;
        while (now() < loadingDeadline) {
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
        const lease =
          /** @type {import('./orchestrator-bridge.type').LeaseResult | null | undefined} */ (
            await runtime.sendMessage({
              type: 'LOCK_ACQUIRE',
              key: keyFor(before.route),
              token: own,
            })
          );
        if (!lease?.ok) throw Error(lease?.reason || 'Не удалось заблокировать чат.');
        acquired = true;
        if (!(await privacy.check())) throw Error('Обработка данных остановлена.');
        /** @param {Event} event */
        const onEdit = (event) => {
          const target = /** @type {Element} */ (event.target);
          if (event.isTrusted && target.closest?.(selectors.editor)) cancelled = true;
        };
        pageDocument.addEventListener('beforeinput', onEdit, {
          capture: true,
          signal: events.signal,
        });
        pageDocument.addEventListener('compositionstart', onEdit, {
          capture: true,
          signal: events.signal,
        });
        pageDocument.addEventListener(
          'click',
          (event) => {
            const target = /** @type {Element} */ (event.target);
            if (event.isTrusted && target.closest?.(selectors.send + ', ' + selectors.stop))
              cancelled = true;
          },
          { capture: true, signal: events.signal },
        );
        pageWindow.addEventListener('pagehide', () => (cancelled = true), {
          signal: events.signal,
        });
        let ctx = check();
        if (
          leaseState.token !== own ||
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
        const draftDeadline = now() + 1500;
        const sendDeadline = now() + 12000;
        let confirmed = false;
        let sent = false;
        while (now() < sendDeadline) {
          if (!(await privacy.check())) throw Error('Обработка данных остановлена.');
          ctx = check();
          if (
            leaseState.token !== own ||
            !sameTurn(before, ctx) ||
            ctx.editor !== before.editor ||
            ctx.state !== 'complete' ||
            ctx.busy
          )
            throw Error('Чат изменился перед отправкой.');
          if (!composer.matchesMultiline(ctx.editor, message.prompt)) {
            if (confirmed || now() >= draftDeadline)
              throw Error(
                `Черновик не совпадает с промптом (ожидалось ${message.prompt.length}, отображается ${ctx.editor.innerText.length} символов). Проверьте его вручную; повторного ввода не было.`,
              );
            await sleep();
            continue;
          }
          confirmed = true;
          const buttons = all(/** @type {HTMLElement} */ (ctx.form), selectors.send).filter(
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
        const confirmationDeadline = now() + 30000;
        const responseDeadline = now() + 20 * 60 * 1000;
        let turnKey = null;
        let stable = '';
        let stableAt = 0;
        while (now() < responseDeadline) {
          if (!(await privacy.check())) throw Error('Обработка данных остановлена.');
          ctx = check();
          if (ctx.key && ctx.key !== before.key) {
            if (turnKey && turnKey !== ctx.key) throw Error('Ход диалога изменился.');
            turnKey = ctx.key;
          }
          if (!turnKey && now() > confirmationDeadline)
            throw Error('Отправка не подтверждена. Не повторяйте её без проверки.');
          if (turnKey && ctx.key === turnKey && ctx.state === 'complete' && !ctx.busy) {
            const turn = /** @type {HTMLElement} */ (ctx.turn);
            const code = all(turn, selectors.body).flatMap((body) => all(body, 'pre code'));
            const response = code.length === 1 ? code[0].innerText.trim() : readFinalResponse(turn);
            if (response !== stable) {
              stable = response;
              stableAt = now();
            } else if (stable && now() - stableAt >= 1200) {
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
            port.postMessage({ ok: false, reason: /** @type {Error} */ (error).message });
          } catch {}
        }
      } finally {
        events.abort();
        if (leaseState.token === own) leaseState.token = null;
        if (acquired) releaseLease(/** @type {string} */ (own));
      }
    });
  }

  return Object.freeze({ prepareDraft, connectOrchestrator });
}
