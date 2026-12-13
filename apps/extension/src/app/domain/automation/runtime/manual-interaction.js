'use strict';

// Translate trusted page interactions into run transitions without owning subscriptions.
/**
 * @param {import('./manual-interaction.type').ManualInteractionOptions} options
 * @returns {import('./manual-interaction.type').ManualInteractionService}
 */
function createManualInteractionService({
  context,
  getState,
  getAttempt,
  getRecovery,
  getTimeout,
  getDocument,
  now,
  isCurrent,
  all,
  selectors,
  clearCheckpoint,
  clearPending,
  setManual,
  cancelNavigationEvidence,
  retryControl,
  clock,
  stop,
}) {
  /** @param {EventTarget | null} form */
  function manualSubmit(form) {
    const ctx = context();
    if (form !== ctx.form) return;
    if (getState().restoredTurn) {
      stop('Ручная отправка изменила восстановленный ход.', 'manual_stop');
      return;
    }
    const own = getState().token;
    clearCheckpoint().then((ok) => {
      if (!ok && isCurrent(own)) stop('Не удалось аннулировать сохранённую сессию.', 'blocked');
    });
    if (getRecovery()) {
      stop('Обнаружена ручная отправка во время восстановления.');
      return;
    }
    clock();
    clearPending();
    setManual({
      path: ctx.route.path,
      key: ctx.key,
      expires: now() + getTimeout(),
      previous: new Set(
        all(getDocument(), selectors.thread).map((n) =>
          n.getAttribute('data-chatgpt-conversation-selection-target'),
        ),
      ),
    });
  }
  /** @param {MouseEvent} e */
  function click(e) {
    if (!e.isTrusted) return;
    const source = /** @type {Element} */ (e.target);
    const target = source.closest?.('button, a[href], [role="link"]');
    if (!target) return;
    if (target.matches('a[href], [role="link"]')) {
      cancelNavigationEvidence();
      return;
    }
    const form = target.closest(selectors.form);
    if (getRecovery() && target === retryControl(context())) {
      stop('Пользователь самостоятельно повторил генерацию.', 'manual_stop');
      return;
    }
    if (target.matches(selectors.stop) && form && (form === context().form || getState().creation))
      stop('Генерация остановлена пользователем.', 'manual_stop');
    else if (form && target.matches(selectors.send)) manualSubmit(form);
  }
  /** @param {Event} e */
  function edit(e) {
    if (!e.isTrusted) return;
    const target = /** @type {Element} */ (e.target);
    if (!target.closest?.(selectors.editor)) return;
    const attempt = getAttempt();
    if (attempt?.phase === 'editing') attempt.userEdited = true;
    if (
      attempt?.phase === 'editing' ||
      getState().pending ||
      getRecovery() ||
      getState().restoredTurn
    )
      stop('Вы начали редактировать сообщение. Черновик сохранён.');
  }

  /** @param {EventTarget | null} form */
  function formSubmit(form) {
    if (getAttempt()?.phase !== 'submitted') manualSubmit(form);
  }

  return Object.freeze({ manualSubmit, formSubmit, click, edit });
}
