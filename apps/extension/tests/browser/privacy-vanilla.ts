import type { RuntimePort } from '../../src/core/platform/tool/messaging/type';
import { createConsentPresenter } from '../../src/app/view/privacy/consent-presenter';
import type { ConsentView } from '../../src/app/view/privacy/consent-presenter';

declare const chrome: {
  runtime: RuntimePort;
  storage: {
    onChanged: {
      addListener: (listener: (changes: Record<string, unknown>, area: string) => void) => void;
    };
  };
};

(() => {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const accept = $<HTMLButtonElement>('privacy-accept');
  const decline = $<HTMLButtonElement>('privacy-decline');
  const revoke = $<HTMLButtonElement>('privacy-revoke');
  const refresh = $<HTMLButtonElement>('privacy-refresh');
  const recover = $<HTMLButtonElement>('privacy-recover');
  const recoveryNote = $('privacy-recovery-note');
  const status = $('privacy-status');
  const error = $('privacy-error');
  const draft = $('privacy-draft');
  const link = $<HTMLAnchorElement>('privacy-policy');

  function render(view: ConsentView) {
    accept.hidden = decline.hidden = view.accepted;
    revoke.hidden = !view.accepted;
    accept.disabled = !view.canAccept;
    decline.disabled = !view.canDecline;
    revoke.disabled = !view.canRevoke;
    refresh.disabled = view.busy;
    recover.hidden = !view.stopping;
    recover.disabled = !view.canRecover;
    recoveryNote.hidden = !view.stopping;
    draft.hidden = !view.draft;
    link.hidden = !view.policyUrl;
    link.removeAttribute('href');
    if (view.policyUrl) link.href = view.policyUrl;
    status.textContent = view.status;
    error.hidden = refresh.hidden = view.error === null;
    if (view.error) error.textContent = view.error;
  }

  const { request } = createConsentPresenter(chrome.runtime, render);
  accept.addEventListener('click', () => request('decide', 'accepted'));
  decline.addEventListener('click', () => request('decide', 'declined'));
  revoke.addEventListener('click', () => request('decide', 'revoked'));
  refresh.addEventListener('click', () => request('get'));
  recover.addEventListener('click', () => request('recover'));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (changes.privacyConsent || changes.privacyStopPending)) request('get');
  });
  request('get');
})();
