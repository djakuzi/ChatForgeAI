import { dashboardEditorDraft } from '../../../src/app/view/dashboard/dashboard-editor-model';
import { DEFAULTS } from '../../../src/app/domain/settings/settings';

type EditorScenario = 'classic' | 'smart' | 'inherit';

export function mountEditorFixture() {
  const dialog = document.querySelector<HTMLDialogElement>('#profile-dialog')!;
  const fields = dialog.querySelector<HTMLFieldSetElement>('#profile-fields')!;
  const field = (id: string) =>
    dialog.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('#' + id)!;
  const input = (id: string) => dialog.querySelector<HTMLInputElement>('#' + id)!;
  function sync() {
    const hidden = field('chat-mode').value !== 'smart';
    const smart = dialog.querySelector<HTMLElement>('#chat-smart-fields')!;
    smart.hidden = hidden;
    for (const node of smart.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >('input, select, textarea'))
      node.disabled = hidden;
    fields.disabled = input('inherit').checked;
  }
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
