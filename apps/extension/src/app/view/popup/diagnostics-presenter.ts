import type { DiagnosticCheck } from '../../../core/integrations/chatgpt/type';

export function popupChecks(checks: DiagnosticCheck[]) {
  const bad = checks.filter((check) => check.state === 'bad').length;
  const ok = checks.filter((check) => check.state === 'ok').length;
  return {
    summary: bad ? 'Проблем: ' + bad : checks.length ? ok + ' / ' + checks.length : 'Нет данных',
    tone: bad ? 'warning' : ok && ok === checks.length ? 'success' : 'neutral',
    rows: checks.map((check) => ({
      ...check,
      icon:
        'ui-icon check-' +
        check.state +
        ' icon-' +
        (check.state === 'ok' ? 'check' : check.state === 'bad' ? 'alert' : 'clock'),
      labelState:
        check.state === 'ok' ? 'Готово' : check.state === 'bad' ? 'Проверьте' : 'Ожидание',
    })),
  };
}
