import type { RuntimePort } from '../../../core/platform/tool/messaging/type';
import type { PrivacyConsentReply, PrivacyDecision } from '../../domain/privacy/type';

type ConsentState = Extract<PrivacyConsentReply, { ok: true }>['state'];
type ConsentAction = 'get' | 'decide' | 'recover';
type ConsentMessage = {
  type: 'PRIVACY_CONSENT';
  action: ConsentAction;
  decision?: PrivacyDecision;
  version?: string;
  expectedRevision?: number | null;
};

const labels = {
  required: 'Необходимо согласие',
  declined: 'Вы отказались от обработки данных',
  revoked: 'Согласие отозвано',
  accepted: 'Согласие сохранено',
  invalid: 'Не удалось подтвердить сохранённое согласие',
};

export type ConsentView = {
  accepted: boolean;
  canAccept: boolean;
  canDecline: boolean;
  canRevoke: boolean;
  canRecover: boolean;
  stopping: boolean;
  draft: boolean;
  busy: boolean;
  policyUrl: string | null;
  status: string;
  error: string | null;
};

// One page-local state owner, independent of the DOM or a UI framework.
export function createConsentPresenter(
  runtime: RuntimePort,
  onChange: (view: ConsentView) => void,
) {
  let state: ConsentState | null = null;
  let busy = false;
  let pending = false;
  let error: string | null = null;

  function view(): ConsentView {
    const accepted = state?.status === 'accepted' && state.active;
    const valid = state && Number.isSafeInteger(state.revision) && (state.revision as number) >= 0;
    const stopping = state?.stopPending === true;
    const available = valid && state!.active && !stopping && Object.hasOwn(labels, state!.status);
    let policyUrl: string | null = null;
    if (available && typeof state!.policyUrl === 'string') {
      try {
        const url = new URL(state!.policyUrl);
        if (url.protocol === 'https:') policyUrl = url.href;
      } catch {
        // Do not enable acceptance without a usable policy link.
      }
    }
    return {
      accepted: Boolean(accepted),
      canAccept: Boolean(!busy && available && !accepted && policyUrl),
      canDecline: Boolean(!busy && available && state!.status !== 'declined'),
      canRevoke: Boolean(!busy && available && accepted),
      canRecover: Boolean(!busy && stopping && valid),
      stopping,
      draft: state?.active === false,
      busy,
      policyUrl,
      status: !state
        ? 'Состояние не подтверждено'
        : stopping
          ? 'Остановка обработки данных не подтверждена'
          : !state.active
            ? 'Политика ещё не вступила в силу'
            : labels[state.status] || 'Состояние не подтверждено',
      error,
    };
  }

  async function request(action: ConsentAction, decision?: PrivacyDecision) {
    if (busy) {
      if (action === 'get') pending = true;
      return;
    }
    busy = true;
    error = null;
    onChange(view());
    try {
      const message: ConsentMessage = { type: 'PRIVACY_CONSENT', action };
      if (action === 'decide' || action === 'recover') {
        if (action === 'decide') message.decision = decision;
        message.version = state!.policyVersion;
        message.expectedRevision = state!.revision;
      }
      const response = (await runtime.sendMessage(message)) as PrivacyConsentReply | null;
      if (!response?.ok || !response.state) throw Error('Privacy request failed');
      state = response.state;
    } catch {
      state = null;
      // The decision may have persisted even though stopping failed.
      try {
        const latest = (await runtime.sendMessage({
          type: 'PRIVACY_CONSENT',
          action: 'get',
        })) as PrivacyConsentReply | null;
        if (latest?.ok) state = latest.state;
      } catch {}
      error = 'Не удалось подтвердить операцию. Проверьте состояние и повторите.';
    } finally {
      busy = false;
      onChange(view());
      if (pending) {
        pending = false;
        await request('get');
      }
    }
  }

  return { view, request };
}
