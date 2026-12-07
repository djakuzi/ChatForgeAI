'use strict';

function observeChatGptPage({
  selectors,
  draft,
  refresh,
  click,
  edit,
  manualSubmit,
  formSubmit,
  pageHide,
}) {
  const abort = new AbortController();
  const options = { capture: true, signal: abort.signal };
  document.addEventListener('click', click, options);
  document.addEventListener('beforeinput', edit, options);
  document.addEventListener('compositionstart', edit, options);
  document.addEventListener(
    'keydown',
    (e) => {
      if (
        e.isTrusted &&
        e.key === 'Enter' &&
        !e.isComposing &&
        !e.shiftKey &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        e.target.closest?.(selectors.editor) &&
        draft(e.target.closest(selectors.editor))
      )
        manualSubmit(e.target.closest(selectors.form));
    },
    options,
  );
  document.addEventListener(
    'submit',
    (e) => {
      if (e.isTrusted) formSubmit(e.target);
    },
    options,
  );
  window.addEventListener('popstate', refresh, options);
  window.navigation?.addEventListener('currententrychange', refresh, options);
  window.addEventListener('pagehide', pageHide, options);
  const observer = new MutationObserver(refresh);
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [
      'data-talvt-turn-state',
      'data-turn-key',
      'data-final-response',
      'data-response-body',
      'data-chatgpt-conversation-selection-target',
      'data-map-composer-conversation',
      'data-app-shell-active-page',
      'data-state',
      'aria-modal',
      'aria-disabled',
      'aria-hidden',
      'aria-label',
      'role',
      'disabled',
      'type',
      'hidden',
      'inert',
      'open',
      'contenteditable',
    ],
  });
  return () => {
    observer.disconnect();
    abort.abort();
  };
}
