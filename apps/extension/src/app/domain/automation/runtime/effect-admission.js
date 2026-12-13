'use strict';

// A fresh worker reply is usable only for this exact effect and run. The caller
// must re-inspect the current DOM; no button is retained across the boundary.
function createEffectAdmission({
  getToken,
  getTimeout,
  setTimer,
  clearTimer,
  check,
  halt,
  isCurrent,
  onPermit,
}) {
  let pending = null;

  function cancel() {
    if (pending) clearTimer(pending.timer);
    pending = null;
  }

  function authorize(kind, subject) {
    if (pending?.kind === kind && pending.subject === subject) return;
    cancel();
    const request = { kind, subject, token: getToken(), timer: null };
    pending = request;
    request.timer = setTimer(() => {
      if (pending === request) halt();
    }, getTimeout());
    check().then(
      (allowed) => {
        if (pending !== request) return;
        cancel();
        if (allowed && isCurrent(request)) onPermit(request);
      },
      () => halt(),
    );
  }

  return Object.freeze({ cancel, authorize });
}
