import {
  DEFAULTS,
  SMART_TASK_MARKER_FIELDS,
  SMART_TASK_TEMPLATE_FIELDS,
} from '../../domain/settings/settings';
import { resetUiFieldErrors } from '../../shared/theme';
import type { AutomationSettings } from '../../domain/automation/runtime/type';
import type { ManagedChatTab } from '../../domain/chat/runtime/type';
import type { ChatProfileRequest, PresetRequest } from '../../domain/profile/type';
import {
  dashboardEditorDraft,
  dashboardEditorPreview,
  dashboardEditorSettings,
  dashboardProfileError,
  dashboardSmartFields,
} from './dashboard-editor-model';
import { dashboardProfile, dashboardSettings } from './dashboard-presenter';
import type { DashboardState } from './dashboard-presenter';

type EditorPorts = {
  readState: () => DashboardState;
  saveProfile: (payload: ChatProfileRequest) => Promise<unknown>;
  savePreset: (payload: PresetRequest) => Promise<unknown>;
  refresh: () => Promise<void>;
};

type EditorControls = Record<
  | '#smartStartEnabled'
  | '#chat-wait-initial'
  | '#chat-wait-max'
  | '#chat-wait-checks'
  | '#chat-wait-minutes'
  | '#chat-error-retries'
  | '#smartRecoveryEnabled'
  | '#smartRecoveryChecks'
  | '#smartRecoveryDelay'
  | '#smartRecoveryBackoff'
  | '#chat-clarifications'
  | '#chat-message'
  | '#chat-delay'
  | '#chat-limit'
  | '#chat-time-limit'
  | '#chat-clear-draft'
  | '#chat-context-recovery'
  | '#chat-automation-recovery'
  | '#chat-context-checks'
  | '#chat-automation-checks'
  | '#chat-stop'
  | '#chat-case'
  | '#chat-name'
  | '#inherit'
  | '#preset-name',
  HTMLInputElement
> &
  Record<'#chat-mode' | '#chat-match' | '#preset', HTMLSelectElement> &
  Record<'#chat-guidance' | '#smart-start-preview', HTMLTextAreaElement> &
  Record<'#delete-preset', HTMLButtonElement> & {
    '#profile-fields': HTMLFieldSetElement;
  };

export function mountDashboardEditorController(root: HTMLDialogElement, ports: EditorPorts) {
  const $ = <K extends string>(selector: K) =>
    root.querySelector<HTMLElement>(selector) as K extends keyof EditorControls
      ? EditorControls[K]
      : HTMLElement;
  let editing: ManagedChatTab | null = null;
  let halted = false;
  let activeSection = 'main';
  let revealingInvalid = false;
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-profile-tab]'));
  function showSection(section: string) {
    activeSection = section;
    for (const tab of tabs)
      tab.setAttribute('aria-pressed', String(tab.dataset.profileTab === section));
    for (const panel of root.querySelectorAll<HTMLElement>('[data-profile-panel]'))
      panel.hidden = panel.dataset.profilePanel !== section;
    $('.profile-scroll').scrollTop = 0;
  }
  function showPrompt(key: string) {
    root.querySelector<HTMLSelectElement>('#profile-prompt-select')!.value = key;
    for (const panel of root.querySelectorAll<HTMLElement>('[data-profile-prompt]'))
      panel.hidden = panel.dataset.profilePrompt !== key;
  }
  function syncInheritance() {
    const inherited = $('#inherit').checked;
    $('#profile-fields').disabled = inherited;
    $('#chat-mode').disabled = inherited;
    $('#profile-inherit-hint').hidden = !inherited;
    for (const tab of tabs) tab.disabled = inherited;
    if (inherited) showSection('main');
  }
  function syncSmartFields() {
    if (halted) return;
    const hidden = $('#chat-mode').value !== 'smart';
    $('#chat-smart-fields').hidden = hidden;
    $('#chat-classic-fields').hidden = !hidden;
    for (const tab of tabs) if (tab.hasAttribute('data-smart-tab')) tab.hidden = hidden;
    if (hidden && ['markers', 'prompts', 'recovery'].includes(activeSection)) showSection('main');
    for (const field of $('#chat-smart-fields').querySelectorAll<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >('input, textarea, select'))
      field.disabled = hidden;
    for (const field of $('#chat-classic-fields').querySelectorAll<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >('input, textarea, select'))
      field.disabled = !hidden;
  }
  let preservedDisabledMarkers: AutomationSettings['smartDisabledMarkers'] = [];
  function fillFields(settings: AutomationSettings) {
    const draft = dashboardEditorDraft(ports.readState().settings, settings);
    preservedDisabledMarkers = draft.smartDisabledMarkers;
    for (const id of Object.keys(SMART_TASK_MARKER_FIELDS))
      root.querySelector<HTMLInputElement>('#enabled-' + id)!.checked =
        !preservedDisabledMarkers.includes(
          id as AutomationSettings['smartDisabledMarkers'][number],
        );
    root.querySelector<HTMLSelectElement>('#smartConfirmationReaction')!.value =
      draft.smartConfirmationReaction;
    root.querySelector<HTMLSelectElement>('#smartInputReaction')!.value = draft.smartInputReaction;
    $('#chat-mode').value = draft.automationMode;
    $('#chat-guidance').value = draft.smartGuidance;
    for (const key of dashboardSmartFields)
      root.querySelector<HTMLInputElement>('#' + key)!.value = draft.smartFields[key];
    $('#smartStartEnabled').checked = draft.smartStartEnabled;
    $('#chat-wait-initial').value = draft.smartWaitInitial;
    $('#chat-wait-max').value = draft.smartWaitMax;
    $('#chat-wait-checks').value = draft.smartWaitChecks;
    $('#chat-wait-minutes').value = draft.smartWaitMinutes;
    $('#chat-error-retries').value = draft.smartErrorRetries;
    $('#smartRecoveryEnabled').checked = draft.smartRecoveryEnabled;
    $('#smartRecoveryChecks').value = draft.smartRecoveryChecks;
    $('#smartRecoveryDelay').value = draft.smartRecoveryDelay;
    $('#smartRecoveryBackoff').checked = draft.smartRecoveryBackoff;
    $('#chat-clarifications').value = draft.smartClarifications;
    syncSmartFields();
    resetUiFieldErrors($('#profile-fields'));
    $('#profile-error').textContent = '';
    $('#chat-message').value = draft.message;
    $('#chat-delay').value = draft.delay;
    $('#chat-limit').value = draft.maxIterations;
    $('#chat-time-limit').value = draft.maxRunMinutes;
    $('#chat-clear-draft').checked = draft.clearDraftBeforeSend;
    $('#chat-context-recovery').checked = draft.contextRecoveryEnabled;
    $('#chat-automation-recovery').checked = draft.automationRecoveryEnabled !== false;
    $('#chat-context-checks').value = draft.contextRecoveryChecks;
    $('#chat-automation-checks').value = draft.automationRecoveryChecks ?? '3';
    $('#chat-stop').value = draft.stopWord;
    $('#chat-match').value = draft.matchMode;
    $('#chat-case').checked = draft.caseSensitive;
    updateSmartPreview();
  }
  function readFields() {
    return dashboardEditorSettings(ports.readState().settings, {
      smartDisabledMarkers: Object.keys(SMART_TASK_MARKER_FIELDS).filter(
        (id) => !root.querySelector<HTMLInputElement>('#enabled-' + id)!.checked,
      ) as AutomationSettings['smartDisabledMarkers'],
      smartConfirmationReaction: root.querySelector<HTMLSelectElement>(
        '#smartConfirmationReaction',
      )!.value as AutomationSettings['smartConfirmationReaction'],
      smartInputReaction: root.querySelector<HTMLSelectElement>('#smartInputReaction')!
        .value as AutomationSettings['smartInputReaction'],
      automationMode: $('#chat-mode').value,
      smartGuidance: $('#chat-guidance').value,
      smartStartEnabled: $('#smartStartEnabled').checked,
      smartFields: Object.fromEntries(
        dashboardSmartFields.map((key) => [
          key,
          root.querySelector<HTMLInputElement>('#' + key)!.value,
        ]),
      ),
      smartWaitInitial: $('#chat-wait-initial').value,
      smartWaitMax: $('#chat-wait-max').value,
      smartWaitChecks: $('#chat-wait-checks').value,
      smartWaitMinutes: $('#chat-wait-minutes').value,
      smartErrorRetries: $('#chat-error-retries').value,
      smartRecoveryEnabled: $('#smartRecoveryEnabled').checked,
      smartRecoveryChecks: $('#smartRecoveryChecks').value,
      smartRecoveryDelay: $('#smartRecoveryDelay').value,
      smartRecoveryBackoff: $('#smartRecoveryBackoff').checked,
      smartClarifications: $('#chat-clarifications').value,
      message: $('#chat-message').value,
      delay: $('#chat-delay').value,
      maxIterations: $('#chat-limit').value,
      maxRunMinutes: $('#chat-time-limit').value,
      clearDraftBeforeSend: $('#chat-clear-draft').checked,
      contextRecoveryEnabled: $('#chat-context-recovery').checked,
      automationRecoveryEnabled: $('#chat-automation-recovery').checked,
      contextRecoveryChecks: $('#chat-context-checks').value,
      automationRecoveryChecks: $('#chat-automation-checks').value,
      stopWord: $('#chat-stop').value,
      matchMode: $('#chat-match').value,
      caseSensitive: $('#chat-case').checked,
    });
  }
  function updateSmartPreview() {
    if (halted) return;
    $('#smart-start-preview').value = dashboardEditorPreview(readFields());
  }
  function presets() {
    if (halted) return;
    const names = Object.keys(ports.readState().presets);
    const options = [
      new Option('Выберите профиль', ''),
      ...names.map((name) => new Option(name, name)),
    ];
    $('#preset').replaceChildren(...options);
    $('#delete-preset').disabled = true;
  }
  function edit(tab: ManagedChatTab) {
    if (halted) return;
    editing = tab;
    const state = ports.readState();
    const profile = dashboardProfile(state, tab);
    $('#chat-name').value = profile?.name || '';
    $('#inherit').checked = !profile?.settings;
    syncInheritance();
    $('#preset-name').value = '';
    $('#profile-error').textContent = '';
    fillFields(dashboardSettings(state, tab));
    presets();
    showSection('main');
    showPrompt('smartStartTemplate');
    root.querySelector<HTMLDetailsElement>('#profile-preview')!.open = false;
    root.showModal();
  }
  async function saveProfile(remove = false) {
    if (halted || !editing) return;
    const settings = readFields();
    const inherit = $('#inherit').checked;
    const error = dashboardProfileError(settings, inherit, remove);
    if (error) {
      $('#profile-error').textContent = error;
      return;
    }
    try {
      await ports.saveProfile({
        id: editing.id,
        route: editing.route,
        name: $('#chat-name').value,
        inherit,
        settings,
        remove,
      });
      if (halted) return;
      root.close();
      await ports.refresh();
    } catch (error) {
      if (!halted) $('#profile-error').textContent = (error as Error).message;
    }
  }
  async function presetAction(remove: boolean) {
    if (halted) return;
    try {
      const name = remove ? $('#preset').value : $('#preset-name').value;
      await ports.savePreset({ name, settings: readFields(), remove });
      if (halted) return;
      await ports.refresh();
      presets();
    } catch (error) {
      if (!halted) $('#profile-error').textContent = (error as Error).message;
    }
  }

  for (const tab of tabs)
    tab.addEventListener('click', () => {
      if (!halted && !tab.disabled && !tab.hidden) showSection(tab.dataset.profileTab!);
    });
  $('#profile-prompt-select').addEventListener('change', () => {
    if (!halted) showPrompt(root.querySelector<HTMLSelectElement>('#profile-prompt-select')!.value);
  });
  $('#chat-mode').addEventListener('change', () => {
    syncSmartFields();
    updateSmartPreview();
  });
  $('#profile-fields').addEventListener('input', updateSmartPreview);
  $('#profile-fields').addEventListener('change', updateSmartPreview);
  $('#reset-smart-prompts').addEventListener('click', () => {
    if (halted) return;
    for (const key of [
      ...SMART_TASK_TEMPLATE_FIELDS,
      'smartStrategy',
      'smartMissingStatus',
    ] as const)
      root.querySelector<HTMLInputElement>('#' + key)!.value = DEFAULTS[key];
    $('#smartStartEnabled').checked = DEFAULTS.smartStartEnabled;
    updateSmartPreview();
  });
  $('#inherit').addEventListener('change', () => {
    if (halted) return;
    syncInheritance();
    resetUiFieldErrors($('#profile-fields'));
    $('#profile-error').textContent = '';
  });
  $('#preset').addEventListener('change', () => {
    if (halted) return;
    const key = $('#preset').value;
    const presets = ports.readState().presets;
    $('#delete-preset').disabled = !Object.hasOwn(presets, key);
    if (Object.hasOwn(presets, key)) fillFields(presets[key]);
  });
  $('#save-preset').addEventListener('click', () => presetAction(false));
  $('#delete-preset').addEventListener('click', () => presetAction(true));
  $('#profile-form').addEventListener(
    'invalid',
    (event) => {
      if (halted || revealingInvalid) return;
      revealingInvalid = true;
      queueMicrotask(() => (revealingInvalid = false));
      const field = event.target as HTMLElement;
      const panel = field.closest<HTMLElement>('[data-profile-panel]');
      if (panel?.dataset.profilePanel) showSection(panel.dataset.profilePanel);
      const prompt = field.closest<HTMLElement>('[data-profile-prompt]');
      if (prompt?.dataset.profilePrompt) showPrompt(prompt.dataset.profilePrompt);
      const details = field.closest('details');
      if (details) details.open = true;
    },
    true,
  );
  $('#profile-form').addEventListener('submit', (event) => {
    event.preventDefault();
    saveProfile();
  });
  $('#forget-profile').addEventListener('click', () => saveProfile(true));
  $('#close-profile').addEventListener('click', () => root.close());

  function halt() {
    halted = true;
    editing = null;
    preservedDisabledMarkers = [];
    if (root.open) root.close();
    root.inert = true;
    resetUiFieldErrors(root);
    for (const field of root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      'input, textarea',
    )) {
      field.value = '';
      if (field instanceof HTMLInputElement) field.checked = false;
    }
    for (const field of root.querySelectorAll('select')) field.selectedIndex = -1;
    $('#preset').replaceChildren();
    $('#profile-error').textContent = '';
    $('#profile-fields').disabled = true;
    $('#chat-mode').disabled = true;
    for (const tab of tabs) tab.disabled = true;
  }

  return { open: edit, halt };
}
