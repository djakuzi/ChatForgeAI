import { ToolPermissions } from '../../core/platform/tool/permissions';
import { managerConfig, runOutcome } from '../domain/sessions/model';
import { DEFAULTS, SMART_TASK_TEMPLATE_FIELDS, runStateLabel } from '../domain/settings/settings';
import { createPrivacyPage, requestManagerData } from '../privacy/page-gate';
import { applyTheme, resetUiFieldErrors, showUiNotice } from '../theme';
import type { PermissionsPlatform } from '../../core/platform/tool/permissions/type';
import type { RuntimePort } from '../../core/platform/tool/messaging/type';
import type { LogEntry } from '../domain/automation/runtime/log.type';
import type { AutomationSettings } from '../domain/automation/runtime/type';
import type { ManagedChatTab } from '../domain/chat/runtime/type';
import type {
  ManagerCommand,
  ManagerListResult,
} from '../domain/sessions/api/manager-commands.type';
import type { ManagerSession, SessionState } from '../domain/sessions/type';
import type { ManagerTabChange } from '../domain/sessions/runtime/lifecycle.type';
import type { ManagerStoredData } from '../domain/sessions/repository/manager-storage.type';

import {
  dashboardCard,
  dashboardControls,
  dashboardHistory,
  dashboardMetrics,
  dashboardMode,
  dashboardName,
  dashboardProfile,
  dashboardSavedChats,
  dashboardSettings,
} from './dashboard-presenter';
import type { CardMode, DashboardState } from './dashboard-presenter';
import {
  dashboardEditorDraft,
  dashboardEditorPreview,
  dashboardEditorSettings,
  dashboardProfileError,
  dashboardSmartFields,
} from './dashboard-editor-model';
import type { CardAction, DashboardCardMount } from './ui/card.type';

type CardRecord = { card: HTMLElement; check: HTMLInputElement; signature: string };
type DashboardReply<A extends ManagerCommand['action']> = A extends 'LIST'
  ? ManagerListResult
  : A extends 'LOG'
    ? { logs: LogEntry[] }
    : { ok: true };
type Change<T> = { oldValue?: T; newValue?: T };
type DashboardChanges = {
  manager?: Change<SessionState>;
  chatHistory?: Change<ManagerSession[]>;
} & Record<string, Change<unknown> | undefined>;

declare const chrome: PermissionsPlatform & {
  runtime: RuntimePort & { openOptionsPage: () => Promise<unknown> };
  tabs: {
    update: (id: number, options: { active: boolean }) => Promise<{ windowId?: number }>;
    create: (options: { url: string }) => Promise<unknown>;
    onCreated: { addListener: (listener: () => void) => void };
    onRemoved: { addListener: (listener: () => void) => void };
    onUpdated: { addListener: (listener: (id: number, change: ManagerTabChange) => void) => void };
  };
  windows: { update: (id: number, options: { focused: boolean }) => Promise<unknown> };
  storage: {
    onChanged: {
      addListener: (listener: (changes: DashboardChanges, area: string) => Promise<void>) => void;
    };
  };
};

type DashboardControls = Record<
  | '#select-all'
  | '#parallel-limit'
  | '#start-delay'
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
  | '#chat-stop'
  | '#chat-case'
  | '#chat-name'
  | '#inherit'
  | '#preset-name',
  HTMLInputElement
> &
  Record<'#chat-mode' | '#chat-match' | '#preset', HTMLSelectElement> &
  Record<'#chat-guidance' | '#smart-start-preview', HTMLTextAreaElement> &
  Record<
    | '#start-selected'
    | '#pause-selected'
    | '#resume-selected'
    | '#stop-selected'
    | '#stop-all'
    | '#delete-preset',
    HTMLButtonElement
  > & {
    '#profile-fields': HTMLFieldSetElement;
    '#profile-dialog': HTMLDialogElement;
    '#log-dialog': HTMLDialogElement;
  };

export function mountDashboard(mountCards?: DashboardCardMount) {
  const $ = <K extends string>(selector: K) =>
    document.querySelector<HTMLElement>(selector) as K extends keyof DashboardControls
      ? DashboardControls[K]
      : HTMLElement;
  const selected = new Set<number>();
  const cards = new Map<number, CardRecord>();
  let vueCards: ReturnType<DashboardCardMount> | undefined;
  let cardOrder: number[] = [];
  let data: DashboardState = {
    tabs: [],
    sessions: {},
    queue: [],
    profiles: {},
    tempProfiles: {},
    revision: 0,
    presets: {},
    history: [],
    settings: {},
    config: managerConfig(),
  };
  let editing: ManagedChatTab | null = null;
  let permission = false;
  let busy = false;
  let loading = false;
  let dirty = false;
  let timer: number | null = null;
  const privacyPage = createPrivacyPage(() => {
    clearTimeout(timer as number);
    dirty = false;
    vueCards?.unmount();
    vueCards = undefined;
    cardOrder = [];
  });
  const origins = ['https://chatgpt.com/*'];
  const permissionTool = ToolPermissions.create(chrome);
  function element<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    text?: string,
    className?: string,
  ): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(label: string, action: () => unknown, primary = false) {
    const node = element(
      'button',
      label,
      'button ' + (primary ? 'button-primary' : 'button-secondary'),
    );
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }
  function message(text = '') {
    showUiNotice($('#manager-notice'), text, 'error', 'Все чаты');
  }
  async function request<A extends ManagerCommand['action']>(
    action: A,
    extra: Record<string, unknown> = {},
  ): Promise<DashboardReply<A>> {
    if (!(await privacyPage.check())) throw Error('Обработка данных недоступна.');
    const result = (await chrome.runtime.sendMessage({
      type: 'MANAGER',
      action,
      ...extra,
      privacyRevision: privacyPage.revision(),
    })) as (DashboardReply<A> & { error?: string }) | null;
    if (!privacyPage.active()) throw Error('Обработка данных недоступна.');
    if (!result || result.error) throw Error(result?.error || 'Нет ответа от менеджера.');
    return result;
  }
  function profileFor(tab: ManagedChatTab) {
    return dashboardProfile(data, tab);
  }
  function effective(tab: ManagedChatTab) {
    return dashboardSettings(data, tab);
  }
  function mode(tab: ManagedChatTab) {
    return dashboardMode(data, tab);
  }
  function name(tab: ManagedChatTab) {
    return dashboardName(data, tab);
  }
  function controls() {
    const state = dashboardControls(data, selected, busy, permission);
    $('#select-all').disabled = state.selectDisabled;
    $('#select-all').checked = state.selectChecked;
    $('#select-all').indeterminate = state.selectIndeterminate;
    $('#start-selected').disabled = state.startDisabled;
    $('#pause-selected').disabled = state.pauseDisabled;
    $('#resume-selected').disabled = state.resumeDisabled;
    $('#stop-selected').disabled = state.stopDisabled;
    $('#stop-all').disabled = state.stopAllDisabled;
  }
  async function action(type: 'START' | 'PAUSE' | 'RESUME' | 'STOP' | 'STOP_ALL', ids: number[]) {
    if (busy) return;
    busy = true;
    message();
    render();
    try {
      await request(type, { ids });
    } catch (error) {
      message((error as Error).message);
    } finally {
      busy = false;
      await refresh();
    }
  }
  async function openTab(id: number) {
    try {
      if (!(await privacyPage.check())) return;
      const tab = await chrome.tabs.update(id, { active: true });
      if (tab?.windowId !== undefined) await chrome.windows.update(tab.windowId, { focused: true });
    } catch {
      message('Вкладка уже закрыта.');
      await refresh();
    }
  }
  function buildCard(
    tab: ManagedChatTab,
    state: CardMode,
    settings: AutomationSettings,
    session?: ManagerSession,
  ) {
    const card = element('article', undefined, 'chat-card');
    card.dataset.mode = state;
    const heading = element('div', undefined, 'chat-heading');
    const label = element('label');
    const check = element('input');
    check.type = 'checkbox';
    check.checked = selected.has(tab.id);
    check.addEventListener('change', () => {
      if (check.checked) selected.add(tab.id);
      else selected.delete(tab.id);
      controls();
    });
    const view = dashboardCard(state, settings, session, busy, permission);
    label.append(check, element('h3', name(tab)));
    heading.append(label, element('span', view.status, 'chat-state'));
    const detail = element('p', view.detail, 'chat-detail');
    const counts = element('div', undefined, 'chat-count');
    counts.append(
      element('span', 'Подтверждённые отправки'),
      element('strong', view.count + ' / ' + view.max),
    );
    const progress = element('progress');
    progress.max = view.max;
    progress.value = view.progress;
    progress.setAttribute('aria-label', 'Подтверждённые отправки');
    const parameters = element('p', view.parameters, 'chat-parameters');
    const footer = element('div', undefined, 'chat-footer');
    const primary = button(view.primaryLabel, () => action(view.primaryAction, [tab.id]), true);
    primary.disabled = view.primaryDisabled;
    const stop = button('Стоп', () => action('STOP', [tab.id]));
    stop.disabled = view.stopDisabled;
    footer.append(
      primary,
      stop,
      button('Параметры', () => edit(tab)),
      button('Журнал', () => logs(tab)),
      button('Открыть', () => openTab(tab.id)),
    );
    card.append(heading, detail, counts, progress, parameters, footer);
    return { card, check };
  }
  function renderVanillaCards() {
    const visible = new Set(data.tabs.map((tab) => tab.id));
    for (const [id, record] of cards) {
      if (!visible.has(id)) {
        record.card.remove();
        cards.delete(id);
        selected.delete(id);
      }
    }
    for (const tab of data.tabs) {
      const state = mode(tab);
      const settings = effective(tab);
      const session = data.sessions[tab.id];
      const signature = JSON.stringify([
        tab,
        state,
        name(tab),
        settings,
        session,
        busy,
        permission,
      ]);
      const previous = cards.get(tab.id);
      if (previous?.signature === signature) continue;
      const next = buildCard(tab, state, settings, session);
      const focused = previous?.card.contains(document.activeElement);
      const focusIndex = focused
        ? [...previous!.card.querySelectorAll<HTMLElement>('button,input')].indexOf(
            document.activeElement as HTMLElement,
          )
        : -1;
      if (previous) previous.card.replaceWith(next.card);
      else $('#chat-list').append(next.card);
      cards.set(tab.id, { ...next, signature });
      if (focusIndex >= 0)
        next.card
          .querySelectorAll<HTMLElement>('button,input')
          [focusIndex]?.focus({ preventScroll: true });
    }
  }
  function cardAction(id: number, type: CardAction) {
    if (!privacyPage.active()) return;
    const tab = data.tabs.find((item) => item.id === id);
    if (!tab) return;
    if (type === 'EDIT') return edit(tab);
    if (type === 'LOG') return logs(tab);
    if (type === 'OPEN') return openTab(id);
    const view = dashboardCard(mode(tab), effective(tab), data.sessions[id], busy, permission);
    if (type === 'STOP' ? view.stopDisabled : view.primaryDisabled || view.primaryAction !== type)
      return;
    return action(type, [id]);
  }
  function cardSelection(id: number, checked: boolean) {
    if (!privacyPage.active() || !data.tabs.some((tab) => tab.id === id)) return;
    if (checked) selected.add(id);
    else selected.delete(id);
    controls();
  }
  function renderVueCards() {
    if (!mountCards || !privacyPage.active()) return;
    const tabs = new Map(data.tabs.map((tab) => [tab.id, tab]));
    for (const id of selected) if (!tabs.has(id)) selected.delete(id);
    cardOrder = cardOrder.filter((id) => tabs.has(id));
    for (const tab of data.tabs) if (!cardOrder.includes(tab.id)) cardOrder.push(tab.id);
    vueCards ??= mountCards($('#chat-list'), cardAction, cardSelection);
    vueCards.render(
      cardOrder.map((id) => {
        const tab = tabs.get(id)!;
        const state = mode(tab);
        return {
          ...dashboardCard(state, effective(tab), data.sessions[id], busy, permission),
          id,
          mode: state,
          name: name(tab),
          selected: selected.has(id),
        };
      }),
    );
  }
  function render() {
    $('#permission-panel').hidden = permission;
    if (mountCards) renderVueCards();
    else renderVanillaCards();
    const metrics = dashboardMetrics(data);
    $('#metric-total').textContent = String(metrics.total);
    $('#metric-running').textContent = String(metrics.running);
    $('#metric-paused').textContent = String(metrics.paused);
    $('#metric-queued').textContent = String(metrics.queued);
    $('#capacity').textContent = metrics.capacity;
    $('#empty').hidden = metrics.emptyHidden;
    controls();
  }
  function renderHistory() {
    const view = dashboardHistory(data.history);
    for (const key of ['total', 'completed', 'limit', 'attention'] as const)
      $('#history-' + key).textContent = String(view.stats[key]);
    $('#history-summary').textContent = view.summary;
    $('#history-list').replaceChildren(...view.entries.map((entry) => element('li', entry)));
    const known = dashboardSavedChats(data.profiles);
    $('#saved-chats').replaceChildren(
      ...known.map(({ key, name, url }) => {
        const row = element('div', undefined, 'chat-footer');
        row.append(
          element('span', name),
          button('Открыть', () => chrome.tabs.create({ url })),
        );
        row.append(
          button('Удалить', async () => {
            try {
              await request('FORGET', { key });
              await refresh();
            } catch (error) {
              message((error as Error).message);
            }
          }),
        );
        return row;
      }),
    );
    if (!known.length) $('#saved-chats').textContent = 'Нет сохранённых настроек чатов.';
  }
  function refreshLater() {
    if (!privacyPage.active()) return;
    clearTimeout(timer as number);
    timer = setTimeout(refresh, 200);
  }
  async function refresh() {
    if (loading) {
      dirty = true;
      return;
    }
    loading = true;
    try {
      if (!(await privacyPage.check())) return;
      permission = await permissionTool.contains({ origins });
      const incoming = await request('LIST');
      if ((incoming.revision || 0) < (data.revision || 0)) {
        Object.assign(incoming, {
          sessions: data.sessions,
          queue: data.queue,
          tempProfiles: data.tempProfiles,
          revision: data.revision,
        });
      }
      data = incoming;
      applyTheme(data.settings.theme || DEFAULTS.theme);
      if (!$('#scheduler').contains(document.activeElement)) {
        $('#parallel-limit').value = String(data.config.limit);
        $('#start-delay').value = String(data.config.stagger / 1000);
        resetUiFieldErrors($('#scheduler'));
      }
      render();
      renderHistory();
    } catch (error) {
      message((error as Error).message);
    } finally {
      loading = false;
      if (dirty) {
        dirty = false;
        refreshLater();
      }
    }
  }
  function syncSmartFields() {
    const hidden = $('#chat-mode').value !== 'smart';
    $('#chat-smart-fields').hidden = hidden;
    for (const field of $('#chat-smart-fields').querySelectorAll<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >('input, textarea, select'))
      field.disabled = hidden;
  }
  let preservedDisabledMarkers: AutomationSettings['smartDisabledMarkers'] = [];
  function fillFields(settings: AutomationSettings) {
    const draft = dashboardEditorDraft(data.settings, settings);
    preservedDisabledMarkers = draft.smartDisabledMarkers;
    $('#chat-mode').value = draft.automationMode;
    $('#chat-guidance').value = draft.smartGuidance;
    for (const key of dashboardSmartFields)
      (document.getElementById(key) as HTMLInputElement).value = draft.smartFields[key];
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
    $('#chat-stop').value = draft.stopWord;
    $('#chat-match').value = draft.matchMode;
    $('#chat-case').checked = draft.caseSensitive;
    updateSmartPreview();
  }
  function readFields() {
    return dashboardEditorSettings(data.settings, {
      smartDisabledMarkers: preservedDisabledMarkers,
      automationMode: $('#chat-mode').value,
      smartGuidance: $('#chat-guidance').value,
      smartStartEnabled: $('#smartStartEnabled').checked,
      smartFields: Object.fromEntries(
        dashboardSmartFields.map((key) => [
          key,
          (document.getElementById(key) as HTMLInputElement).value,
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
      stopWord: $('#chat-stop').value,
      matchMode: $('#chat-match').value,
      caseSensitive: $('#chat-case').checked,
    });
  }
  function updateSmartPreview() {
    $('#smart-start-preview').value = dashboardEditorPreview(readFields());
  }
  function presets() {
    const names = Object.keys(data.presets);
    const options = [
      new Option('Выберите профиль', ''),
      ...names.map((name) => new Option(name, name)),
    ];
    $('#preset').replaceChildren(...options);
    $('#delete-preset').disabled = true;
  }
  function edit(tab: ManagedChatTab) {
    editing = tab;
    const profile = profileFor(tab);
    $('#chat-name').value = profile?.name || '';
    $('#inherit').checked = !profile?.settings;
    $('#profile-fields').disabled = $('#inherit').checked;
    $('#preset-name').value = '';
    $('#profile-error').textContent = '';
    fillFields(effective(tab));
    presets();
    $('#profile-dialog').showModal();
  }
  async function saveProfile(remove = false) {
    if (!editing) return;
    const settings = readFields();
    const inherit = $('#inherit').checked;
    const error = dashboardProfileError(settings, inherit, remove);
    if (error) {
      $('#profile-error').textContent = error;
      return;
    }
    try {
      await request('PROFILE', {
        id: editing.id,
        route: editing.route,
        name: $('#chat-name').value,
        inherit,
        settings,
        remove,
      });
      $('#profile-dialog').close();
      await refresh();
    } catch (error) {
      $('#profile-error').textContent = (error as Error).message;
    }
  }
  async function presetAction(remove: boolean) {
    try {
      const name = remove ? $('#preset').value : $('#preset-name').value;
      await request('PRESET', { name, settings: readFields(), remove });
      await refresh();
      presets();
    } catch (error) {
      $('#profile-error').textContent = (error as Error).message;
    }
  }
  async function logs(tab: ManagedChatTab) {
    $('#chat-log').replaceChildren(element('li', 'Загрузка…'));
    $('#log-dialog').showModal();
    try {
      const result = await request('LOG', { id: tab.id, route: tab.route });
      $('#chat-log').replaceChildren(
        ...(result.logs.length
          ? result.logs.map((item) =>
              element(
                'li',
                new Date(item.time).toLocaleTimeString('ru-RU', { hour12: false }) +
                  ' · ' +
                  item.message,
              ),
            )
          : [element('li', 'Журнал пуст.')]),
      );
    } catch (error) {
      $('#chat-log').replaceChildren(element('li', (error as Error).message));
    }
  }
  $('#grant').addEventListener('click', async () => {
    if (!privacyPage.active()) return;
    try {
      await permissionTool.request({ origins });
      await refresh();
    } catch (error) {
      message((error as Error).message);
    }
  });
  $('#refresh').addEventListener('click', refresh);
  $('#new-chat').addEventListener('click', async () => {
    if (await privacyPage.check()) await chrome.tabs.create({ url: 'https://chatgpt.com/' });
  });
  $('#orchestrator').addEventListener('click', () => (location.href = 'orchestrator.html'));
  $('#global-settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('#select-all').addEventListener('change', (event) => {
    selected.clear();
    if ((event.target as HTMLInputElement).checked)
      data.tabs.forEach((tab) => selected.add(tab.id));
    if (mountCards) renderVueCards();
    else for (const [id, record] of cards) record.check.checked = selected.has(id);
    controls();
  });
  for (const type of ['START', 'PAUSE', 'RESUME', 'STOP'] as const) {
    $('#' + type.toLowerCase() + '-selected').addEventListener('click', () =>
      action(type, [...selected]),
    );
  }
  $('#stop-all').addEventListener('click', () => action('STOP_ALL', []));
  $('#scheduler').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await request('CONFIG', {
        config: {
          limit: Number($('#parallel-limit').value),
          stagger: Math.round(Number($('#start-delay').value) * 1000),
        },
      });
      await refresh();
    } catch (error) {
      message((error as Error).message);
    }
  });
  $('#chat-mode').addEventListener('change', syncSmartFields);
  $('#profile-fields').addEventListener('input', updateSmartPreview);
  $('#profile-fields').addEventListener('change', updateSmartPreview);
  $('#reset-smart-prompts').addEventListener('click', () => {
    for (const key of [
      ...SMART_TASK_TEMPLATE_FIELDS,
      'smartStrategy',
      'smartMissingStatus',
    ] as const)
      (document.getElementById(key) as HTMLInputElement).value = DEFAULTS[key];
    $('#smartStartEnabled').checked = DEFAULTS.smartStartEnabled;
    updateSmartPreview();
  });
  $('#inherit').addEventListener('change', () => {
    $('#profile-fields').disabled = $('#inherit').checked;
    resetUiFieldErrors($('#profile-fields'));
    $('#profile-error').textContent = '';
  });
  $('#preset').addEventListener('change', () => {
    const key = $('#preset').value;
    $('#delete-preset').disabled = !Object.hasOwn(data.presets, key);
    if (Object.hasOwn(data.presets, key)) fillFields(data.presets[key]);
  });
  $('#save-preset').addEventListener('click', () => presetAction(false));
  $('#delete-preset').addEventListener('click', () => presetAction(true));
  $('#profile-form').addEventListener(
    'invalid',
    (event) => {
      const details = (event.target as HTMLElement).closest('details');
      if (details) details.open = true;
    },
    true,
  );
  $('#profile-form').addEventListener('submit', (event) => {
    event.preventDefault();
    saveProfile();
  });
  $('#forget-profile').addEventListener('click', () => saveProfile(true));
  $('#close-profile').addEventListener('click', () => $('#profile-dialog').close());
  $('#close-log').addEventListener('click', () => $('#log-dialog').close());
  $('#clear-history').addEventListener('click', async () => {
    try {
      await request('CLEAR_HISTORY');
      await refresh();
    } catch (error) {
      message((error as Error).message);
    }
  });
  function notifyRun(item: ManagerSession, tone: 'success' | 'warning') {
    const tab = data.tabs.find((tab) => tab.route === item.route);
    showUiNotice(
      $('#run-notice'),
      item.reason ||
        runStateLabel(item as Parameters<typeof runStateLabel>[0]) ||
        'Проверьте состояние запуска.',
      tone,
      tab ? name(tab) : 'Автоматизация чата',
    );
  }
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (!privacyPage.active()) return;
    if (
      area === 'session' &&
      changes.manager?.newValue &&
      (changes.manager.newValue.revision || 0) >= (data.revision || 0)
    ) {
      const previous = changes.manager.oldValue?.sessions || {};
      for (const [id, item] of Object.entries(changes.manager.newValue.sessions || {})) {
        if (item.mode === 'paused' && item.smartHold && !previous[id]?.smartHold)
          notifyRun(item, 'warning');
      }
      Object.assign(data, changes.manager.newValue);
      render();
    }
    if (area === 'local' && changes.managerDataRevision) {
      try {
        const stored = await requestManagerData(privacyPage);
        const previous = data.history[0];
        data.history = (stored as Pick<ManagerStoredData, 'chatHistory'>).chatHistory;
        const item = data.history[0];
        if (item && JSON.stringify(item) !== JSON.stringify(previous)) {
          const outcome = runOutcome(item);
          if (outcome !== 'other') notifyRun(item, outcome === 'completed' ? 'success' : 'warning');
        }
        renderHistory();
      } catch {
        // Refresh will surface a failed repository read without using plaintext fallback.
      }
    }
    if (area === 'local' && changes.chatHistory && privacyPage.revision() === 0) {
      data.history = changes.chatHistory.newValue || [];
      const item = data.history[0];
      if (item && JSON.stringify(item) !== JSON.stringify(changes.chatHistory.oldValue?.[0])) {
        const outcome = runOutcome(item);
        if (outcome !== 'other') notifyRun(item, outcome === 'completed' ? 'success' : 'warning');
      }
      renderHistory();
    }
    if (
      area === 'local' &&
      [
        'settingsChangeRevision',
        'managerConfig',
        'chatProfiles',
        'savedProfiles',
        'managerDataRevision',
      ].some((key) => changes[key])
    )
      refreshLater();
  });
  chrome.tabs.onCreated.addListener(refreshLater);
  chrome.tabs.onRemoved.addListener(refreshLater);
  chrome.tabs.onUpdated.addListener((_id, change) => {
    if (change.url || change.status === 'complete') refreshLater();
  });
  permissionTool.onAdded(refreshLater);
  permissionTool.onRemoved(refreshLater);
  refresh();
}
