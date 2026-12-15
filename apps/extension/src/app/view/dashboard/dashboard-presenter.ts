import {
  activeMode,
  automationSettings,
  historyStats,
  sessionKey,
} from '../../domain/sessions/model';
import { runDuration, runStateLabel } from '../../domain/settings/settings';
import type { AutomationSettings, RunMode } from '../../domain/automation/runtime/type';
import type { ManagedChatTab } from '../../domain/chat/runtime/type';
import type { ManagerSession } from '../../domain/sessions/type';
import type { ManagerListResult } from '../../domain/sessions/api/manager-commands.type';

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
      (!session.stateCode && /стоп-слово|Smart Task: задача завершена/i.test(session.reason || '')))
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

const labels: Record<CardMode, string> = {
  ready: 'Готов к запуску',
  queued: 'В очереди',
  starting: 'Подключение',
  running: 'Работает',
  paused: 'Пауза',
  stopped: 'Остановлен',
  complete: 'Завершён',
};

export function dashboardCard(
  state: CardMode,
  settings: AutomationSettings,
  session: ManagerSession | undefined,
  busy: boolean,
  permission: boolean,
) {
  const status =
    state === 'queued' || state === 'ready'
      ? labels[state]
      : session?.stateCode
        ? runStateLabel(session as Parameters<typeof runStateLabel>[0])
        : labels[state] || state;
  let detail =
    state === 'queued'
      ? 'Ожидает свободный слот.'
      : session?.reason || session?.phase || 'Запустите наблюдение за следующей генерацией.';
  if (state === 'running' && session?.smartWaiting) {
    const wait = session.smartWaiting;
    const time = new Date(wait.dueAt).toLocaleTimeString('ru-RU', { hour12: false });
    detail = `Ожидание события · проверка ${wait.check}/${wait.limit} в ${time}`;
  }
  if (state === 'running' && session?.technicalRecovery) {
    const recovery = session.technicalRecovery;
    const time = new Date(recovery.dueAt).toLocaleTimeString('ru-RU', { hour12: false });
    detail = `${recovery.reason} · проверка ${recovery.check}/${recovery.limit} в ${time}`;
  }
  if (session?.attemptUncertain) detail += ' Отправка не подтверждена; проверьте чат через Popup.';
  if (activeMode(state) && session?.deadlineAt)
    detail += ' · до ' + new Date(session.deadlineAt).toLocaleTimeString();
  const historical = activeMode(state) || state === 'complete' || state === 'stopped';
  const count = historical ? session?.iterations || 0 : 0;
  const max = historical
    ? session?.maxIterations || settings.maxIterations
    : settings.maxIterations;
  const parameters =
    settings.automationMode === 'smart'
      ? 'Следующий запуск: Smart Task · ' + settings.maxIterations + ' отправок'
      : 'Следующий запуск: ' +
        settings.message +
        ' · ' +
        settings.delay / 1000 +
        ' сек. · ' +
        settings.stopWord;
  const primaryAction: 'RESUME' | 'PAUSE' | 'START' =
    state === 'paused' ? 'RESUME' : state === 'running' ? 'PAUSE' : 'START';
  return {
    status,
    detail,
    count,
    max,
    progress: Math.min(count, max),
    parameters,
    primaryAction,
    primaryLabel: state === 'paused' ? 'Продолжить' : state === 'running' ? 'Пауза' : 'Запустить',
    primaryDisabled:
      busy ||
      state === 'queued' ||
      state === 'starting' ||
      (!permission && !activeMode(state)) ||
      Boolean(state === 'paused' && session?.smartHold && !session.canResume),
    stopDisabled: busy || (!activeMode(state) && state !== 'queued'),
  };
}

export function dashboardHistory(history: readonly ManagerSession[]) {
  const stats = historyStats(history);
  const duration = stats.timed
    ? runDuration({ startedAt: 0, endedAt: stats.duration }) + ' (' + stats.timed + ' запусков)'
    : 'нет данных';
  const summary =
    'Подтверждённых отправок: ' +
    stats.iterations +
    ' · Прочие остановки: ' +
    stats.other +
    ' · Проверок восстановления: ' +
    stats.recoveryChecks +
    ' · Суммарное время: ' +
    duration;
  const entries = history.map(
    (item) =>
      new Date(item.endedAt as number).toLocaleString() +
      ' · ' +
      item.iterations +
      ' отправок · ' +
      (runDuration(item) ? runDuration(item) + ' · ' : '') +
      (item.reason || runStateLabel(item as Parameters<typeof runStateLabel>[0])),
  );
  return {
    stats,
    summary,
    entries: entries.length ? entries : ['Завершённых запусков пока нет.'],
  };
}

export function dashboardSavedChats(profiles: DashboardState['profiles']) {
  return Object.entries(profiles)
    .filter(([key]) => key.startsWith('chat:'))
    .map(([key, profile]) => {
      const id = key.slice(5);
      return {
        key,
        name: profile.name || 'Чат ' + id.slice(0, 8),
        url: 'https://chatgpt.com' + (profile.route || '/c/' + encodeURIComponent(id)),
      };
    });
}
