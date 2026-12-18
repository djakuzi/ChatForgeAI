import { dashboardEditorDraft } from '../../../src/app/view/dashboard/dashboard-editor-model';
import { DEFAULTS } from '../../../src/app/domain/settings/settings';

type EditorScenario = 'classic' | 'smart' | 'inherit';

export function mountEditorFixture() {
  const dialog = document.querySelector<HTMLDialogElement>('#profile-dialog')!;
  const fields = dialog.querySelector<HTMLFieldSetElement>('#profile-fields')!;
  const field = (id: string) =>
    dialog.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('#' + id)!;
  const input = (id: string) => dialog.querySelector<HTMLInputElement>('#' + id)!;
  const tabs = [...dialog.querySelectorAll<HTMLButtonElement>('[data-profile-tab]')];
  function showSection(section: string) {
    for (const tab of tabs)
      tab.setAttribute('aria-pressed', String(tab.dataset.profileTab === section));
    for (const panel of dialog.querySelectorAll<HTMLElement>('[data-profile-panel]'))
      panel.hidden = panel.dataset.profilePanel !== section;
  }
  function sync() {
    const classic = field('chat-mode').value !== 'smart';
    const inherited = input('inherit').checked;
    const smart = dialog.querySelector<HTMLElement>('#chat-smart-fields')!;
    const classicFields = dialog.querySelector<HTMLElement>('#chat-classic-fields')!;
    smart.hidden = classic;
    classicFields.hidden = !classic;
    for (const tab of tabs) {
      tab.disabled = inherited;
      if (tab.hasAttribute('data-smart-tab')) tab.hidden = classic;
    }
    for (const node of smart.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >('input, select, textarea'))
      node.disabled = classic;
    for (const node of classicFields.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >('input, select, textarea'))
      node.disabled = !classic;
    fields.disabled = inherited;
    field('chat-mode').disabled = inherited;
    dialog.querySelector<HTMLElement>('#profile-inherit-hint')!.hidden = !inherited;
    showSection('main');
  }
  for (const tab of tabs)
    tab.addEventListener('click', () => {
      if (!tab.disabled && !tab.hidden) showSection(tab.dataset.profileTab!);
    });
  field('chat-mode').addEventListener('change', sync);
  input('inherit').addEventListener('change', sync);
  function render(scenario: EditorScenario) {
    if (dialog.open) dialog.close();
    const draft = dashboardEditorDraft(DEFAULTS, {
      ...DEFAULTS,
      automationMode: scenario === 'smart' ? 'smart' : 'classic',
      delay: 2500,
      maxIterations: 42,
    });
    const values = {
      'chat-name': 'Dashboard fixture',
      'chat-mode': draft.automationMode,
      'chat-message': draft.message,
      'chat-delay': draft.delay,
      'chat-limit': draft.maxIterations,
      'chat-time-limit': draft.maxRunMinutes,
      'chat-stop': draft.stopWord,
      'chat-match': draft.matchMode,
      'chat-guidance': draft.smartGuidance,
      'chat-wait-initial': draft.smartWaitInitial,
      'chat-wait-max': draft.smartWaitMax,
      'chat-wait-checks': draft.smartWaitChecks,
      'chat-wait-minutes': draft.smartWaitMinutes,
      'chat-error-retries': draft.smartErrorRetries,
      'chat-clarifications': draft.smartClarifications,
      smartRecoveryChecks: draft.smartRecoveryChecks,
      smartRecoveryDelay: draft.smartRecoveryDelay,
      ...draft.smartFields,
    };
    for (const [id, value] of Object.entries(values)) field(id).value = value;
    input('chat-case').checked = draft.caseSensitive;
    input('smartStartEnabled').checked = draft.smartStartEnabled;
    input('smartRecoveryEnabled').checked = draft.smartRecoveryEnabled;
    input('smartRecoveryBackoff').checked = draft.smartRecoveryBackoff;
    input('inherit').checked = scenario === 'inherit';
    for (const details of dialog.querySelectorAll('details')) details.open = scenario === 'smart';
    sync();
    dialog.showModal();
  }
  Object.assign(globalThis, {
    renderDashboardEditor: render,
    closeDashboardEditor: () => dialog.close(),
  });
}
