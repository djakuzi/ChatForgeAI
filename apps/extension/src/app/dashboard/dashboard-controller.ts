import { ToolPermissions } from '../../core/platform/tool/permissions';
import { managerConfig, runOutcome } from '../domain/sessions/model';
import { DEFAULTS, runStateLabel } from '../domain/settings/settings';
import { createPrivacyPage, requestManagerData } from '../privacy/page-gate';
import { applyTheme, resetUiFieldErrors, showUiNotice } from '../theme';
import type { PermissionsPlatform } from '../../core/platform/tool/permissions/type';
import type { RuntimePort } from '../../core/platform/tool/messaging/type';
import type { LogEntry } from '../domain/automation/runtime/log.type';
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
  dashboardSavedChats,
  dashboardSettings,
} from './dashboard-presenter';
import type { DashboardState } from './dashboard-presenter';
import { mountDashboardEditorController } from './dashboard-editor-controller';
import { createDashboardRefresh } from './dashboard-refresh';
import type { CardAction } from './ui/card.type';
import type { DashboardGroupAction, DashboardViewMount } from './ui/dashboard-view.type';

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

type DashboardControls = Record<'#parallel-limit' | '#start-delay', HTMLInputElement> &
  Record<'#profile-dialog' | '#log-dialog', HTMLDialogElement>;

export function mountDashboard(mountView: DashboardViewMount) {
  const $ = <K extends string>(selector: K) =>
    document.querySelector<HTMLElement>(selector) as K extends keyof DashboardControls
      ? DashboardControls[K]
      : HTMLElement;
  const selected = new Set<number>();
  let dashboardView: ReturnType<DashboardViewMount> | undefined;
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
  let permission = false;
  let busy = false;
  let timer: number | null = null;
  const privacyPage = createPrivacyPage(() => {
    clearTimeout(timer as number);
    dashboardView?.unmount();
    dashboardView = undefined;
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
    if (!dashboardView || !privacyPage.active()) return;
    dashboardView.renderSummary(
      dashboardMetrics(data),
      dashboardControls(data, selected, busy, permission),
    );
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
  function cardAction(id: number, type: CardAction) {
    if (!privacyPage.active()) return;
    const tab = data.tabs.find((item) => item.id === id);
    if (!tab) return;
    if (type === 'EDIT') return editor.open(tab);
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
  function selectAll(checked: boolean) {
    if (!privacyPage.active()) return;
    selected.clear();
    if (checked) data.tabs.forEach((tab) => selected.add(tab.id));
    renderCards();
    controls();
  }
  function groupAction(type: DashboardGroupAction) {
    if (!privacyPage.active()) return;
    const state = dashboardControls(data, selected, busy, permission);
    const disabled =
      type === 'START'
        ? state.startDisabled
        : type === 'PAUSE'
          ? state.pauseDisabled
          : type === 'RESUME'
            ? state.resumeDisabled
            : type === 'STOP'
              ? state.stopDisabled
              : state.stopAllDisabled;
    if (disabled) return;
    return action(type, type === 'STOP_ALL' ? [] : [...selected]);
  }
  function renderCards() {
    if (!privacyPage.active()) return;
    const tabs = new Map(data.tabs.map((tab) => [tab.id, tab]));
    for (const id of selected) if (!tabs.has(id)) selected.delete(id);
    cardOrder = cardOrder.filter((id) => tabs.has(id));
    for (const tab of data.tabs) if (!cardOrder.includes(tab.id)) cardOrder.push(tab.id);
    dashboardView ??= mountView(
      {
        cards: $('#chat-list'),
        metrics: $('.manager-metrics[aria-label="Сводка"]'),
        toolbar: $('.manager-toolbar'),
        history: {
          historyList: $('#history-list'),
          historyMetrics: $('.manager-metrics[aria-label="Статистика сохранённых запусков"]'),
          historySummary: $('#history-summary'),
          savedChats: $('#saved-chats'),
        },
      },
      {
        onCardAction: cardAction,
        onCardSelect: cardSelection,
        onSelectAll: selectAll,
        onGroupAction: groupAction,
        onSavedChatOpen: openSavedChat,
        onSavedChatForget: forgetSavedChat,
      },
    );
    dashboardView.renderCards(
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
    renderCards();
    const metrics = dashboardMetrics(data);
    $('#capacity').textContent = metrics.capacity;
    $('#empty').hidden = metrics.emptyHidden;
    controls();
  }
  function openSavedChat(url: string) {
    if (!privacyPage.active()) return;
    return chrome.tabs.create({ url });
  }
  async function forgetSavedChat(key: string) {
    if (!privacyPage.active()) return;
    try {
      await request('FORGET', { key });
      await refresh();
    } catch (error) {
      message((error as Error).message);
    }
  }
  function renderHistory() {
    if (!dashboardView || !privacyPage.active()) return;
    dashboardView.renderHistory(dashboardHistory(data.history), dashboardSavedChats(data.profiles));
  }
  function refreshLater() {
    if (!privacyPage.active()) return;
    clearTimeout(timer as number);
    timer = setTimeout(refresh, 200);
  }
  async function refreshData() {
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
    }
  }
  const refresh = createDashboardRefresh(refreshData);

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
  const editor = mountDashboardEditorController($('#profile-dialog'), {
    readState: () => data,
    saveProfile: (payload) => request('PROFILE', payload),
    savePreset: (payload) => request('PRESET', payload),
    refresh,
  });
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
