import type { PopupLog } from './view.type';

function formatTime(time: number) {
  return new Date(time).toLocaleTimeString('ru-RU', { hour12: false });
}

export function popupVisibleLogs(logs: PopupLog[], filter: string) {
  return logs
    .slice(-40)
    .filter((entry) => filter === 'all' || (entry.level || 'info') === filter)
    .reverse();
}

export function popupLogRow(entry: PopupLog) {
  const level = ['warning', 'success', 'debug'].includes(entry.level as string)
    ? (entry.level as 'warning' | 'success' | 'debug')
    : 'info';
  return {
    time: formatTime(entry.time),
    icon:
      'ui-icon log-level-' +
      level +
      ' icon-' +
      (level === 'warning' ? 'alert' : level === 'success' ? 'check' : 'info'),
    message: entry.message,
    title: {
      warning: 'Предупреждение',
      success: 'Успех',
      debug: 'Отладка',
      info: 'Информация',
    }[level],
  };
}

export function popupLogText(logs: PopupLog[]) {
  return logs
    .map((entry) => formatTime(entry.time) + ' [' + (entry.level || 'info') + '] ' + entry.message)
    .join('\n');
}
