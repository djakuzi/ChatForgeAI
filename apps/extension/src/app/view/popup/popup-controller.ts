import { ToolClipboard } from '../../../core/platform/tool/clipboard';
import {
  smartTaskContinuationPrompt,
  smartTaskStartPrompt,
} from '../../domain/automation/smart/prompts';
import { injectChatContent } from '../../domain/chat/runtime/content-script';
import { automationSettings, chatRoute, sessionKey } from '../../domain/sessions/model';
import {
  DEFAULTS,
  SMART_TASK_MARKER_FIELDS,
  SMART_TASK_MARKER_LABELS,
  SMART_TASK_TEMPLATE_FIELDS,
  smartMissingPolicy,
  validSmartCheckpoint,
  validateSettings,
} from '../../domain/settings/settings';
import {
  createPrivacyPage,
  requestGlobalSettings,
  requestManagerData,
} from '../../shared/page-gate';
import { applyTheme, resetUiFieldErrors, showFieldError } from '../../shared/theme';
import { createPopupView } from './view';
import type {
  AutomationSettings,
  SmartCheckpoint,
  SmartMarker,
} from '../../domain/automation/runtime/type';
import type {
  JournalRpcReply,
  JournalViewRecord,
} from '../../domain/automation/smart/journal-rpc.type';
import type { ChatScriptingPlatform, NativeChatTab } from '../../domain/chat/runtime/type';
import type { ChatProfile, SessionState } from '../../domain/sessions/type';
import type { ManagerStoredData } from '../../domain/sessions/repository/manager-storage.type';
import type { RuntimePort } from '../../../core/platform/tool/messaging';
import type { PopupStatus } from './view';

import { popupEditorError, readPopupEditor } from './editor-model';
import type { PromptKey } from './editor-model';
type PopupReply = Omit<PopupStatus, 'rejected'> & { rejected?: boolean; ok?: boolean };
type PopupJournalEntry = Omit<JournalViewRecord, 'checkpoint'> & {
  checkpoint?:
    (Pick<SmartCheckpoint, 'route' | 'turnKey' | 'deadlineAt'> & { valid?: true }) | null;
};
type PopupJournal = Record<string, PopupJournalEntry>;
type ProfileMap = Record<string, ChatProfile>;
type PresetMap = Record<string, AutomationSettings>;
type PopupStorage = { smartAttempts?: PopupJournal; manager?: SessionState };
type PopupChanges = {
  [K in keyof PopupStorage]?: { newValue?: PopupStorage[K] };
} & Record<string, { newValue?: unknown } | undefined>;

declare const chrome: ChatScriptingPlatform & {
  runtime: RuntimePort & {
    getURL: (file: string) => string;
    openOptionsPage: () => Promise<unknown>;
    getManifest: () => { background?: { service_worker?: string } };
  };
  tabs: {
    query: (query: { active: boolean; currentWindow: boolean }) => Promise<NativeChatTab[]>;
    sendMessage: (id: number, message: unknown) => Promise<unknown>;
    create: (options: { url: string }) => Promise<unknown>;
  };
  storage: {
    local: { get: (key: string) => Promise<PopupStorage> };
    session: { get: (key: string) => Promise<PopupStorage> };
    onChanged: {
      addListener: (
        listener: (changes: PopupChanges, area: string) => void | Promise<void>,
      ) => void;
    };
  };
};

type PopupControls = Record<
  | '#quick-mode'
  | '#quick-strategy'
  | '#quick-missing'
  | '#quick-confirmation-reaction'
  | '#quick-input-reaction'
  | '#quick-prompt-select'
  | '#quick-variable'
  | '#quick-preset'
  | '#quick-scope'
  | '#run-mode',
  HTMLSelectElement
> &
  Record<'#quick-message' | '#quick-prompt-text' | '#quick-guidance', HTMLTextAreaElement> &
  Record<
    | '#quick-stop'
    | '#quick-delay'
    | '#quick-limit'
    | '#quick-time'
    | '#quick-clear-draft'
    | '#quick-context-recovery'
    | '#quick-automation-recovery'
    | '#quick-context-checks'
    | '#quick-automation-checks'
    | '#quick-recovery'
    | '#quick-startup'
    | '#quick-preset-name'
    | '#quick-rename'
    | '#review-ack'
    | `#quick-enabled-${string}`
    | `#quick-marker-${string}`,
    HTMLInputElement
  > &
  Record<
    '#quick-preset-load' | '#quick-preset-rename' | '#quick-preset-delete',
    HTMLButtonElement
  > & { '#quick-preset-manage': HTMLDetailsElement };

export function mountPopup(view = createPopupView()) {
  let tabId: number | undefined,
    busy = false,
    latest: PopupReply | null = null,
    requestVersion = 0,
    updating = false,
    initialized = false,
    profileKey: string | null = null,
    globalSettings: Partial<AutomationSettings> = {},
    profiles: ProfileMap = {},
    presets: PresetMap = {},
    tempProfiles: ProfileMap = {},
    smartAttempts: PopupJournal = {},
    runMode: AutomationSettings['automationMode'] | null = null,
    runOverrides: Partial<AutomationSettings> = {},
    editing = false,
    editorBase: AutomationSettings | null = null,
    initialDraft = '',
    discardAction: (() => void) | null = null,
    promptDraft: Partial<Record<PromptKey, string>> = {},
    promptKey: PromptKey | null = null,
    reviewAttemptId: string | null = null,
    currentRoute: string | null = null,
    settings: AutomationSettings = { ...DEFAULTS };
  const $ = <K extends string>(s: K) =>
    document.querySelector<HTMLElement>(s) as K extends keyof PopupControls
      ? PopupControls[K]
      : HTMLElement;
  const privacyPage = createPrivacyPage(() => {
    initialized = false;
    requestVersion++;
  });
  function currentProfile() {
    const profile = profileKey?.startsWith('tab:')
      ? tempProfiles[profileKey!]
      : profiles[profileKey!];
    return profileKey?.startsWith('tab:') && profile?.route !== currentRoute ? null : profile;
  }
  function resolveSettings() {
    return automationSettings(globalSettings, {
      ...currentProfile()?.settings,
      ...runOverrides,
      ...(runMode ? { automationMode: runMode } : {}),
    });
  }
  function closeEditor() {
    editing = false;
    editorBase = null;
    initialDraft = '';
    discardAction = null;
    $('#quick-discard').hidden = true;
    promptDraft = {};
    promptKey = null;
    $('#quick-settings').hidden = true;
    $('#parameter-summary').hidden = false;
    $('#quick-error').textContent = '';
  }
  function activateEditorSection(section: string) {
    for (const key of ['main', 'markers', 'prompts', 'limits', 'protection', 'profiles']) {
      $('#quick-' + key).hidden = key !== section;
      $('#quick-tab-' + key).setAttribute('aria-pressed', String(key === section));
    }
    $('.quick-scroll').scrollTop = 0;
    if (section === 'prompts') updatePromptPreview();
    if (section === 'main' && editing && editorBase!.automationMode === 'smart') updatePolicyHelp();
  }
  function updateMarkerWarning() {
    const count = $('#quick-marker-list').querySelectorAll('input[type="checkbox"]:checked').length;
    $('#quick-marker-warning').textContent =
      count +
      ' из 7 активны. ' +
      ($('#quick-enabled-TASK_COMPLETED').checked ? '' : 'Завершение по метке выключено. ') +
      'Отключённые защитные статусы сохраняют паузу.';
  }
  function fillMarkers(source: AutomationSettings) {
    const list = $('#quick-marker-list');
    const labels = Object.values(SMART_TASK_MARKER_LABELS);
    list.replaceChildren(
      ...Object.entries(SMART_TASK_MARKER_FIELDS).map(([id, key], index) => {
        const row = document.createElement('div');
        row.className = 'quick-marker';
        const label = document.createElement('label');
        label.className = 'review-check';
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.id = 'quick-enabled-' + id;
        check.checked = !(source.smartDisabledMarkers || []).includes(id as SmartMarker);
        label.append(check, labels[index]);
        const input = document.createElement('input');
        input.id = 'quick-marker-' + id;
        input.maxLength = 64;
        input.value = source[key as (typeof SMART_TASK_MARKER_FIELDS)[SmartMarker]];
        input.setAttribute('aria-label', 'Название: ' + labels[index]);
        row.append(label, input);
        return row;
      }),
    );
    updateMarkerWarning();
  }
  function rememberPrompt() {
    if (promptKey) promptDraft[promptKey] = $('#quick-prompt-text').value;
  }
  function loadPrompt(key: PromptKey) {
    rememberPrompt();
    promptKey = key;
    const start = key === 'smartStartTemplate';
    const field = $('#quick-prompt-text');
    field.maxLength = start ? 8000 : 2000;
    field.value = promptDraft[key]!;
    $('#quick-prompt-select').value = key;
    $('#quick-guidance-field').hidden = !start;
    updatePromptPreview();
  }
  function updatePolicyHelp() {
    const policy = smartMissingPolicy({
      smartStrategy: $('#quick-strategy').value as AutomationSettings['smartStrategy'],
      smartMissingStatus: $('#quick-missing').value as AutomationSettings['smartMissingStatus'],
    });
    const noMarkers = !$('#quick-marker-list').querySelector('input[type="checkbox"]:checked');
    $('#quick-policy-help').textContent =
      policy === 'clarify' && noMarkers
        ? 'Нет активных маркеров: обычный ответ приостановит запуск.'
        : {
            continue: 'Обычный ответ без статуса вызывает продолжение.',
            clarify: 'Обычный ответ без статуса вызывает ограниченное уточнение.',
            pause: 'Обычный ответ без статуса приостанавливает запуск.',
          }[policy];
  }
  function updatePromptPreview() {
    if (!editing || !promptKey || $('#quick-prompts').hidden) return;
    const draft = readEditorSettings();
    const field = $('#quick-prompt-text');
    $('#quick-prompt-count').textContent = field.value.length + ' / ' + field.maxLength;
    const statuses: Partial<Record<PromptKey, SmartMarker>> = {
      smartContinuePrompt: 'TASK_CONTINUE',
      smartWaitPrompt: 'TASK_WAITING',
      smartErrorPrompt: 'TASK_ERROR',
    };
    const status = statuses[promptKey];
    let preview = validateSettings(draft);
    if (!preview) {
      if (promptKey === 'smartStartTemplate') {
        preview = draft.smartStartEnabled
          ? smartTaskStartPrompt(draft.smartGuidance, draft)
          : 'Стартовые инструкции отключены.';
      } else if (
        status !== 'TASK_CONTINUE' &&
        draft.smartDisabledMarkers.includes(status as SmartMarker)
      ) {
        preview = 'Маркер отключён. Этот шаблон по нему не отправляется.';
      } else {
        preview = smartTaskContinuationPrompt(status || null, draft);
      }
    }
    $('#quick-preview').textContent = preview || 'Пустое сообщение не отправляется.';
  }
  function fillEditor(source: AutomationSettings) {
    resetUiFieldErrors($('#quick-settings'));
    $('#quick-error').textContent = '';
    editorBase = source;
    promptKey = null;
    promptDraft = {};
    $('#quick-mode').value = source.automationMode;
    const smart = source.automationMode === 'smart';
    $('#quick-message').value = source.message;
    $('#quick-stop').value = source.stopWord;
    $('#quick-classic-stop').hidden = smart;
    $('#quick-tab-markers').hidden = !smart;
    $('#quick-tab-prompts').hidden = !smart;
    $('#quick-strategy-fields').hidden = !smart;
    if (smart) {
      fillMarkers(source);
      $('#quick-strategy').value = source.smartStrategy;
      $('#quick-missing').value = source.smartMissingStatus;
      $('#quick-confirmation-reaction').value = source.smartConfirmationReaction;
      $('#quick-input-reaction').value = source.smartInputReaction;
      $('#quick-guidance').value = source.smartGuidance;
      promptDraft = Object.fromEntries(SMART_TASK_TEMPLATE_FIELDS.map((key) => [key, source[key]]));
      loadPrompt('smartStartTemplate');
      updatePolicyHelp();
    }
    $('#quick-delay').value = String(source.delay / 1000);
    $('#quick-limit').value = String(source.maxIterations);
    $('#quick-time').value = String(source.maxRunMinutes);
    $('#quick-clear-draft').checked = source.clearDraftBeforeSend;
    $('#quick-context-recovery').checked = source.contextRecoveryEnabled;
    $('#quick-automation-recovery').checked = source.automationRecoveryEnabled !== false;
    $('#quick-context-checks').value = String(source.contextRecoveryChecks);
    $('#quick-automation-checks').value = String(source.automationRecoveryChecks ?? 3);
    $('#quick-recovery').checked = source.smartRecoveryEnabled;
    $('#quick-startup').checked = source.smartStartEnabled;
    $('#quick-smart').hidden = !smart;
    $('#quick-tab-protection').hidden = !smart;
    activateEditorSection('main');
  }
  function openEditor() {
    if (busy || latest?.mode !== 'stopped') return;
    fillEditor(settings);
    initialDraft = JSON.stringify(readEditorSettings());
    $('#quick-scope').value = 'once';
    $('#quick-source').textContent = 'Источник: ' + $('#settings-source').textContent;
    $('#quick-preset-name').value = '';
    $('#quick-profile-notice').textContent = '';
    $('#quick-preset-manage').open = false;
    refreshPresets('');
    editing = true;
    $('#parameter-summary').hidden = true;
    $('#quick-settings').hidden = false;
    render(latest);
    $('#quick-mode').focus();
  }
  function render(status: PopupReply | null | undefined) {
    if (!privacyPage.active()) return;
    if (!status) throw Error('Нет ответа контроллера');
    const same = latest?.instanceId === status.instanceId;
    latest = {
      ...status,
      logs: status.logs ? status.logs.slice(-40) : same ? latest?.logs || [] : [],
    };
    if (status?.route) {
      if (currentRoute !== status.route) {
        runMode = null;
        runOverrides = {};
        closeEditor();
        $('#review-ack').checked = false;
        $('#review-result').textContent = '';
      }
      currentRoute = status.route;
      profileKey = sessionKey(currentRoute, tabId!);
      settings = resolveSettings();
    }
    if (editing && latest.mode !== 'stopped') closeEditor();
    const record = smartAttempts[profileKey!];
    const reserved = record?.state === 'reserved';
    const nextReviewId = reserved ? record.attemptId : null;
    if (nextReviewId !== reviewAttemptId) {
      reviewAttemptId = nextReviewId;
      $('#review-ack').checked = false;
      $('#review-result').textContent = '';
    }
    const review = Boolean(
      latest.mode === 'stopped' &&
      profileKey?.startsWith('chat:') &&
      (reserved || (latest.attemptUncertain && latest.settings?.automationMode === 'smart')),
    );
    const checkpoint = record?.checkpoint;
    const canRestore = Boolean(
      latest.mode === 'stopped' &&
      !review &&
      latest.canRestoreTurn &&
      record?.state === 'confirmed' &&
      (privacyPage.revision() === 0
        ? validSmartCheckpoint(checkpoint)
        : checkpoint?.valid === true) &&
      checkpoint!.route === currentRoute &&
      checkpoint!.turnKey === latest.currentTurnKey &&
      (checkpoint!.deadlineAt === null || checkpoint!.deadlineAt > Date.now()),
    );
    view.render(
      {
        ...latest,
        canRestore,
        editing,
        settingsSource:
          latest.mode !== 'stopped'
            ? 'Активный запуск'
            : runMode || Object.keys(runOverrides).length
              ? 'На один запуск'
              : currentProfile()
                ? 'Профиль чата'
                : 'Общие',
        smartReview: review,
        attemptUncertain: latest.attemptUncertain || reserved,
      },
      busy,
      settings,
    );
  }
  function fail(message: string) {
    closeEditor();
    latest = null;
    view.fail(message);
  }
  async function send(type: string, extra: Record<string, unknown> = {}) {
    if (!tabId) return;
    if (!(await privacyPage.check())) throw Error('Обработка данных недоступна.');
    return (await chrome.tabs.sendMessage(tabId, { type, ...extra })) as PopupReply | undefined;
  }
  async function readSmartJournal(status: PopupReply | null | undefined): Promise<PopupJournal> {
    if (privacyPage.revision() === 0) return smartAttempts;
    if (!status?.route || status.mode !== 'stopped') return {};
    const key = sessionKey(status.route, tabId!);
    if (!key.startsWith('chat:')) return {};
    if (!(await privacyPage.check())) throw Error('Обработка данных недоступна.');
    const result = (await chrome.runtime.sendMessage({
      type: 'SMART_JOURNAL_VIEW',
      tabId,
      route: status.route,
      privacyRevision: privacyPage.revision(),
    })) as JournalRpcReply | null;
    if (!privacyPage.active() || result?.ok !== true)
      throw Error('Не удалось получить журнал отправки.');
    return result.record ? { [key]: result.record } : {};
  }
  async function update() {
    if (!initialized || !tabId || busy || updating || document.hidden) return;
    const version = requestVersion;
    updating = true;
    try {
      const status = await send('STATUS', {
        logLimit: 40,
        logRevision: latest?.logRevision,
        logInstanceId: latest?.instanceId,
      });
      const journal = await readSmartJournal(status);
      if (version === requestVersion && !busy && privacyPage.active()) {
        smartAttempts = journal;
        render(status);
      }
    } catch {
      if (version === requestVersion && !busy)
        fail('Страница обновилась или расширение отключено. Откройте значок расширения снова.');
    } finally {
      updating = false;
    }
  }
  async function command(type: string, extra: Record<string, unknown> = {}) {
    if (busy) return;
    requestVersion++;
    busy = true;
    if (latest) render(latest);
    try {
      const s = await send(type, extra);
      smartAttempts = await readSmartJournal(s);
      busy = false;
      if (type === 'START' && s?.mode !== 'stopped' && !s?.rejected) {
        runMode = null;
        runOverrides = {};
        settings = resolveSettings();
      }
      render(s);
    } catch {
      busy = false;
      fail('Не удалось связаться со страницей. Откройте расширение снова.');
    }
  }
  async function init() {
    if (!(await privacyPage.check())) return;
    const global = await requestGlobalSettings(privacyPage);
    const stored = (await requestManagerData(privacyPage)) as Pick<
      ManagerStoredData,
      'chatProfiles' | 'savedProfiles'
    >;
    if (!(await privacyPage.check())) return;
    const journal =
      privacyPage.revision() === 0 ? await chrome.storage.local.get('smartAttempts') : {};
    if (!(await privacyPage.check())) return;
    globalSettings = global.settings;
    profiles = stored.chatProfiles || {};
    presets = stored.savedProfiles || {};
    smartAttempts = journal.smartAttempts || {};
    tempProfiles = (await chrome.storage.session.get('manager')).manager?.tempProfiles || {};
    if (!privacyPage.active()) return;
    settings = { ...DEFAULTS, ...globalSettings };
    applyTheme(settings.theme);
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || !/^https:\/\/chatgpt\.com(?:\/|$)/.test(tab.url)) {
      fail('Откройте обычный чат или чат проекта на chatgpt.com.');
      return;
    }
    tabId = tab.id;
    currentRoute = chatRoute(tab.url);
    profileKey = sessionKey(currentRoute, tabId!);
    settings = resolveSettings();
    try {
      if (!(await privacyPage.check())) return;
      await injectChatContent(chrome, tabId);
      const status = await send('STATUS', { logLimit: 40 });
      smartAttempts = await readSmartJournal(status);
      render(status);
      initialized = privacyPage.active();
    } catch {
      fail('Не удалось подключиться к странице. Обновите её и откройте расширение снова.');
    }
  }
  $('#run-mode').addEventListener('change', () => {
    if (busy || editing || latest?.mode !== 'stopped') return;
    runMode = $('#run-mode').value as AutomationSettings['automationMode'];
    settings = resolveSettings();
    render(latest);
  });
  $('#review-ack').addEventListener('change', () => {
    if (latest) render(latest);
  });
  $('#review-confirm').addEventListener('click', async () => {
    if (busy || latest?.mode !== 'stopped' || !$('#review-ack').checked) return;
    const route = currentRoute;
    requestVersion++;
    busy = true;
    $('#review-result').textContent = '';
    render(latest);
    try {
      const result = await send('SMART_REVIEW_ATTEMPT', {
        expectedRoute: route,
        acknowledged: true,
        expectedAttemptId: reviewAttemptId,
      });
      if (!result?.ok) throw Error(result?.reason || 'Не удалось проверить отправку.');
      if (!(await privacyPage.check())) return;
      if (privacyPage.revision() === 0)
        smartAttempts = (await chrome.storage.local.get('smartAttempts')).smartAttempts || {};
      const status = await send('STATUS', { logLimit: 40 });
      smartAttempts = await readSmartJournal(status);
      $('#review-ack').checked = false;
      busy = false;
      render(status);
    } catch (error) {
      busy = false;
      if (latest) render(latest);
      $('#review-result').textContent =
        (error as Error).message || 'Не удалось проверить отправку.';
    }
  });
  $('#restore').addEventListener('click', () => {
    const record = smartAttempts[profileKey!];
    if (busy || editing || latest?.mode !== 'stopped' || record?.state !== 'confirmed') return;
    command('SMART_RESTORE', { expectedRoute: currentRoute, expectedAttemptId: record.attemptId });
  });
  $('#start').addEventListener('click', () => {
    if (editing || latest?.mode !== 'stopped' || validateSettings(settings)) return;
    return command('START', { settings, expectedRoute: currentRoute });
  });
  $('#pause').addEventListener('click', () =>
    command(latest?.mode === 'paused' ? 'RESUME' : 'PAUSE'),
  );
  $('#stop').addEventListener('click', () => command('STOP'));
  $('#clear').addEventListener('click', () => command('CLEAR_LOG'));
  $('#log-filter').addEventListener('change', (event) =>
    view.setFilter((event.target as HTMLSelectElement).value),
  );
  $('#copy-log').addEventListener('click', async () => {
    try {
      if (!(await privacyPage.check())) return;
      await ToolClipboard.create(navigator).writeText(view.copyText());
      $('#log-notice').textContent = 'Скопировано.';
    } catch {
      $('#log-notice').textContent = 'Не удалось скопировать журнал.';
    }
  });
  $('#dashboard').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
  });
  $('#options').addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('#edit-settings').addEventListener('click', () => {
    if (editing) cancelEditor();
    else openEditor();
  });
  for (const section of ['main', 'markers', 'prompts', 'limits', 'protection', 'profiles']) {
    $('#quick-tab-' + section).addEventListener('click', () => activateEditorSection(section));
  }
  function clearDiscard() {
    discardAction = null;
    $('#quick-discard').hidden = true;
  }
  function confirmDiscard(action: () => void) {
    if (busy || !editing) return;
    if (JSON.stringify(readEditorSettings()) === initialDraft) return action();
    discardAction = action;
    $('#quick-discard').hidden = false;
    $('#quick-discard-no').focus();
  }
  $('#quick-discard-no').addEventListener('click', clearDiscard);
  $('#quick-discard-yes').addEventListener('click', () => {
    const action = discardAction;
    clearDiscard();
    action?.();
  });
  function cancelEditor() {
    confirmDiscard(() => {
      closeEditor();
      if (latest) render(latest);
      $('#edit-settings').focus();
    });
  }
  $('#quick-marker-list').addEventListener('change', updateMarkerWarning);
  for (const [selector, checked] of [
    ['#quick-markers-all', true],
    ['#quick-markers-none', false],
  ] as const) {
    $(selector).addEventListener('click', () => {
      for (const input of $('#quick-marker-list').querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"]',
      ))
        input.checked = checked;
      updateMarkerWarning();
    });
  }
  $('#quick-back').addEventListener('click', cancelEditor);
  $('#quick-cancel').addEventListener('click', cancelEditor);
  $('#quick-reset').addEventListener('click', () => {
    confirmDiscard(() => {
      const original = automationSettings(globalSettings, currentProfile()?.settings);
      fillEditor(original);
      $('#quick-source').textContent = 'Черновик исходных параметров';
    });
  });
  function readEditorSettings(): AutomationSettings {
    const smart = editorBase!.automationMode === 'smart';
    rememberPrompt();
    return readPopupEditor(editorBase!, {
      message: $('#quick-message').value,
      stopWord: $('#quick-stop').value,
      delaySeconds: $('#quick-delay').valueAsNumber,
      maxIterations: $('#quick-limit').valueAsNumber,
      maxRunMinutes: $('#quick-time').valueAsNumber,
      clearDraftBeforeSend: $('#quick-clear-draft').checked,
      contextRecoveryEnabled: $('#quick-context-recovery').checked,
      automationRecoveryEnabled: $('#quick-automation-recovery').checked,
      contextRecoveryChecks: $('#quick-context-checks').valueAsNumber,
      automationRecoveryChecks: $('#quick-automation-checks').valueAsNumber,
      smart: smart
        ? {
            markers: Object.fromEntries(
              Object.keys(SMART_TASK_MARKER_FIELDS).map((id) => [
                id,
                {
                  value: $(`#quick-marker-${id}`).value,
                  enabled: $(`#quick-enabled-${id}`).checked,
                },
              ]),
            ),
            prompts: promptDraft,
            strategy: $('#quick-strategy').value as AutomationSettings['smartStrategy'],
            missing: $('#quick-missing').value as AutomationSettings['smartMissingStatus'],
            guidance: $('#quick-guidance').value,
            recovery: $('#quick-recovery').checked,
            startup: $('#quick-startup').checked,
            confirmationReaction: $('#quick-confirmation-reaction')
              .value as AutomationSettings['smartConfirmationReaction'],
            inputReaction: $('#quick-input-reaction')
              .value as AutomationSettings['smartInputReaction'],
          }
        : undefined,
    });
  }
  $('#quick-mode').addEventListener('change', () => {
    const draft = readEditorSettings();
    fillEditor({
      ...draft,
      automationMode: $('#quick-mode').value as AutomationSettings['automationMode'],
    });
  });
  function refreshPresets(selected = $('#quick-preset').value) {
    const select = $('#quick-preset');
    select.replaceChildren(
      new Option('Выберите профиль', ''),
      ...Object.keys(presets).map((name) => new Option(name, name)),
    );
    select.value = Object.hasOwn(presets, selected) ? selected : '';
    syncPresetActions();
  }
  function syncPresetActions() {
    const selected = $('#quick-preset').value;
    const valid = Object.hasOwn(presets, selected);
    $('#quick-preset-load').disabled = !valid;
    $('#quick-preset-rename').disabled = !valid;
    $('#quick-preset-delete').disabled = !valid;
    $('#quick-preset-delete').textContent = 'Удалить';
    $('#quick-rename').value = valid ? selected : '';
  }
  async function profileRequest(action: 'PROFILE' | 'PRESET', extra: Record<string, unknown>) {
    if (busy || !editing || latest?.mode !== 'stopped') return false;
    busy = true;
    requestVersion++;
    $('#quick-settings').inert = true;
    $('#quick-error').textContent = 'Сохранение…';
    try {
      if (!(await privacyPage.check())) return false;
      const result = (await chrome.runtime.sendMessage({
        type: 'MANAGER',
        action,
        ...extra,
        privacyRevision: privacyPage.revision(),
      })) as { ok?: boolean; error?: string } | null;
      if (!result?.ok) throw Error(result?.error || 'Не удалось сохранить параметры.');
      if (!(await privacyPage.check())) return false;
      const stored = (await requestManagerData(privacyPage)) as Pick<
        ManagerStoredData,
        'chatProfiles' | 'savedProfiles'
      >;
      profiles = stored.chatProfiles || {};
      presets = stored.savedProfiles || {};
      tempProfiles = (await chrome.storage.session.get('manager')).manager?.tempProfiles || {};
      $('#quick-error').textContent = '';
      return true;
    } catch (error) {
      $('#quick-error').textContent = (error as Error).message || 'Не удалось сохранить параметры.';
      return false;
    } finally {
      busy = false;
      $('#quick-settings').inert = false;
    }
  }
  $('#quick-preset').addEventListener('change', syncPresetActions);
  $('#quick-preset-load').addEventListener('click', () => {
    const name = $('#quick-preset').value;
    if (!Object.hasOwn(presets, name)) return;
    confirmDiscard(() => {
      if (!Object.hasOwn(presets, name)) return;
      fillEditor(automationSettings(globalSettings, presets[name]));
      $('#quick-source').textContent = 'Черновик: ' + name;
    });
  });
  async function changePreset(operation: 'create' | 'rename' | 'delete') {
    const selected = $('#quick-preset').value;
    const create = operation === 'create';
    const remove = operation === 'delete';
    const name = (
      create ? $('#quick-preset-name').value : remove ? selected : $('#quick-rename').value
    ).trim();
    if (!name || (!create && !Object.hasOwn(presets, selected))) {
      showEditorError(
        'profiles',
        create ? '#quick-preset-name' : '#quick-rename',
        'Укажите название профиля.',
      );
      return;
    }
    if (remove && $('#quick-preset-delete').textContent === 'Удалить') {
      $('#quick-preset-delete').textContent = 'Подтвердить удаление';
      return;
    }
    const draft = readEditorSettings();
    if (create && !validateEditor(draft)) return;
    if (
      await profileRequest('PRESET', {
        name,
        remove,
        ...(create
          ? { settings: draft, createOnly: true }
          : remove
            ? {}
            : { previousName: selected }),
      })
    ) {
      refreshPresets(remove ? '' : name);
      $('#quick-preset-name').value = '';
      $('#quick-profile-notice').textContent = remove ? 'Профиль удалён.' : 'Профиль сохранён.';
      activateEditorSection('profiles');
    }
  }
  for (const [id, operation] of [
    ['save', 'create'],
    ['rename', 'rename'],
    ['delete', 'delete'],
  ] as const) {
    $('#quick-preset-' + id).addEventListener('click', () => changePreset(operation));
  }
  $('#quick-strategy').addEventListener('change', updatePolicyHelp);
  $('#quick-missing').addEventListener('change', updatePolicyHelp);
  $('#quick-prompt-select').addEventListener('change', () =>
    loadPrompt($('#quick-prompt-select').value as PromptKey),
  );
  $('#quick-prompt-reset').addEventListener('click', () => {
    $('#quick-prompt-text').value = DEFAULTS[promptKey!];
    updatePromptPreview();
  });
  $('#quick-variable').addEventListener('change', () => {
    const select = $('#quick-variable');
    const field = $('#quick-prompt-text');
    const token = '{{' + select.value + '}}';
    if (
      select.value &&
      field.value.length - (field.selectionEnd - field.selectionStart) + token.length <=
        field.maxLength
    ) {
      field.setRangeText(token, field.selectionStart, field.selectionEnd, 'end');
      field.focus();
    }
    select.value = '';
    updatePromptPreview();
  });
  $('#quick-settings').addEventListener('input', () => {
    clearDiscard();
    resetUiFieldErrors($('#quick-settings'));
    $('#quick-error').textContent = '';
    updatePromptPreview();
  });
  function showEditorError(section: string, selector: string | null, message: string) {
    clearDiscard();
    activateEditorSection(section);
    const field = selector && $(selector);
    if (field && !field.closest('[hidden]')) {
      field.closest('details')?.setAttribute('open', '');
      showFieldError(field, message);
      $('#quick-error').textContent = 'Проверьте выделенное поле.';
      field.focus();
    } else $('#quick-error').textContent = message;
  }
  function validateEditor(next: AutomationSettings) {
    resetUiFieldErrors($('#quick-settings'));
    const failure = popupEditorError(next);
    $('#quick-error').textContent = '';
    if (!failure) return true;
    const { error, section, selector, prompt } = failure;
    if (promptKey && prompt) loadPrompt(prompt);
    if ($('#quick-tab-' + section).hidden) {
      showEditorError('main', null, error);
      return false;
    }
    showEditorError(section, selector, error);
    return false;
  }
  $('#quick-settings').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || !editing || latest?.mode !== 'stopped') return;
    const next = readEditorSettings();
    clearDiscard();
    if (!validateEditor(next)) return;
    if ($('#quick-scope').value === 'chat') {
      if (
        !(await profileRequest('PROFILE', {
          id: tabId,
          route: currentRoute,
          name: currentProfile()?.name || '',
          settings: next,
        }))
      )
        return;
      runMode = null;
      runOverrides = {};
    } else {
      runMode = next.automationMode;
      runOverrides = next;
    }
    settings = resolveSettings();
    closeEditor();
    render(latest);
    $('#edit-settings').focus();
  });
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (!privacyPage.active()) return;
    if (area === 'session' && changes.manager) {
      const next = changes.manager.newValue?.tempProfiles || {};
      const changed =
        profileKey?.startsWith('tab:') &&
        JSON.stringify(tempProfiles[profileKey!]) !== JSON.stringify(next[profileKey!]);
      tempProfiles = next;
      if (!changed) return;
    } else if (
      area === 'local' &&
      (changes.settingsChangeRevision ||
        changes.chatProfiles ||
        changes.smartAttempts ||
        changes.smartJournalRevision ||
        changes.savedProfiles ||
        changes.managerDataRevision)
    ) {
      if (changes.smartAttempts && privacyPage.revision() === 0)
        smartAttempts = changes.smartAttempts.newValue || {};
      if (changes.smartJournalRevision && (privacyPage.revision() as number) > 0) {
        await update();
        return;
      }
      if (changes.settingsChangeRevision) {
        try {
          globalSettings = (await requestGlobalSettings(privacyPage)).settings;
        } catch {
          initialized = false;
          fail('Не удалось обновить настройки. Откройте расширение снова.');
          return;
        }
      }
      if (changes.chatProfiles || changes.savedProfiles || changes.managerDataRevision) {
        try {
          const stored = (await requestManagerData(privacyPage)) as Pick<
            ManagerStoredData,
            'chatProfiles' | 'savedProfiles'
          >;
          profiles = stored.chatProfiles || {};
          presets = stored.savedProfiles || {};
          if (editing) refreshPresets();
        } catch {
          initialized = false;
          fail('Не удалось обновить профили. Откройте расширение снова.');
          return;
        }
      }
    } else return;
    if (!privacyPage.active()) return;
    settings = resolveSettings();
    applyTheme(globalSettings.theme || DEFAULTS.theme);
    if (latest) render(latest);
  });
  init().catch(() => fail('Не удалось прочитать настройки или открыть вкладку.'));
  setInterval(update, 1500);
}
