import { activeMode, automationSettings, sessionKey } from '../domain/sessions/model';
import type { RunMode } from '../domain/automation/runtime/type';
import type { ManagedChatTab } from '../domain/chat/runtime/type';
import type { ManagerListResult } from '../domain/sessions/api/manager-commands.type';

export type DashboardState = Omit<ManagerListResult, 'nextAt'> & { nextAt?: number };
export type CardMode = RunMode | 'ready' | 'queued' | 'complete';

export function dashboardProfile(data: DashboardState, tab: ManagedChatTab) {
  const key = sessionKey(tab.route, tab.id);
  const profile = key.startsWith('tab:') ? data.tempProfiles?.[key] : data.profiles[key];
  return key.startsWith('tab:') && profile?.route !== tab.route ? undefined : profile;
}

export function dashboardSettings(data: DashboardState, tab: ManagedChatTab) {
  return automationSettings(data.settings, dashboardProfile(data, tab)?.settings);
}

export function dashboardMode(data: DashboardState, tab: ManagedChatTab): CardMode {
  if (data.queue.some((item) => item.id === tab.id)) return 'queued';
  const session = data.sessions[tab.id];
  if (!session) return 'ready';
  if (session.route !== tab.route && !activeMode(session.mode)) return 'ready';
  if (
    session.mode === 'stopped' &&
    (session.stateCode === 'completed' ||
      (!session.stateCode &&
        /стоп-слово|Smart Task: задача завершена/i.test(session.reason || '')))
  )
    return 'complete';
  return session.mode;
}

export function dashboardName(data: DashboardState, tab: ManagedChatTab) {
  return dashboardProfile(data, tab)?.name || tab.title || 'ChatGPT';
}

export function dashboardControls(
  data: DashboardState,
  selected: ReadonlySet<number>,
  busy: boolean,
  permission: boolean,
) {
  const ids = data.tabs.filter((tab) => selected.has(tab.id));
  const mode = (tab: ManagedChatTab) => dashboardMode(data, tab);
  return {
    selectDisabled: !data.tabs.length,
    selectChecked: Boolean(data.tabs.length && ids.length === data.tabs.length),
    selectIndeterminate: Boolean(ids.length && ids.length < data.tabs.length),
    startDisabled:
      busy ||
      !permission ||
      !ids.some((tab) => ['ready', 'stopped', 'complete'].includes(mode(tab))),
    pauseDisabled: busy || !ids.some((tab) => mode(tab) === 'running'),
    resumeDisabled:
      busy ||
      !ids.some(
        (tab) =>
          mode(tab) === 'paused' &&
          (!data.sessions[tab.id]?.smartHold || data.sessions[tab.id]?.canResume),
      ),
    stopDisabled: busy || !ids.some((tab) => activeMode(mode(tab)) || mode(tab) === 'queued'),
    stopAllDisabled:
      busy || !data.tabs.some((tab) => activeMode(mode(tab)) || mode(tab) === 'queued'),
  };
}

export function dashboardMetrics(data: DashboardState) {
  const counts = { running: 0, paused: 0, queued: 0 };
  for (const tab of data.tabs) {
    const state = dashboardMode(data, tab);
    if (state === 'starting') counts.running++;
    if (Object.hasOwn(counts, state)) counts[state as keyof typeof counts]++;
  }
  return {
    ...counts,
    total: data.tabs.length,
    capacity: 'Занято ' + (counts.running + counts.paused) + ' из ' + data.config.limit + ' слотов',
    emptyHidden: Boolean(data.tabs.length),
  };
}
