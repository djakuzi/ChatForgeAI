import type {
  EffectAdmission,
  EffectAdmissionOptions,
  EffectRequest,
  RecoveryState,
  SubmissionAttempt,
} from './type';

// A fresh worker reply is usable only for this exact effect and run. The caller
// must re-inspect the current DOM; no button is retained across the boundary.
export function createEffectAdmission({
  getToken,
  getTimeout,
  setTimer,
  clearTimer,
  check,
  halt,
  isCurrent,
  onPermit,
}: EffectAdmissionOptions): EffectAdmission {
  let pending: EffectRequest | null = null;

  function cancel() {
    if (pending) clearTimer(pending.timer);
    pending = null;
  }

  function authorize(kind: 'submit', subject: SubmissionAttempt): void;
  function authorize(kind: 'retry', subject: RecoveryState): void;
  function authorize(kind: 'submit' | 'retry', subject: SubmissionAttempt | RecoveryState): void {
    if (pending?.kind === kind && pending.subject === subject) return;
    cancel();
    // The public overloads preserve the kind/subject pairing.
    const request = {
      kind,
      subject,
      token: getToken(),
      timer: null,
    } as EffectRequest;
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
