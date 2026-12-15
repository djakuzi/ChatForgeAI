import type { SummaryMount } from './summary-fixture';

// Frozen native summary and toolbar projection, using existing Dashboard HTML.
export const mountVanillaSummary: SummaryMount = (targets, onSelect, onAction) => {
  const select = targets.toolbar.querySelector<HTMLInputElement>('#select-all')!;
  const buttons = [
    ['start-selected', 'START', 'startDisabled'],
    ['pause-selected', 'PAUSE', 'pauseDisabled'],
    ['resume-selected', 'RESUME', 'resumeDisabled'],
    ['stop-selected', 'STOP', 'stopDisabled'],
    ['stop-all', 'STOP_ALL', 'stopAllDisabled'],
  ] as const;
  select.addEventListener('change', () => onSelect(select.checked));
  for (const [id, action] of buttons)
    targets.toolbar
      .querySelector<HTMLButtonElement>('#' + id)!
      .addEventListener('click', () => onAction(action));
  return (metrics, controls) => {
    for (const key of ['total', 'running', 'paused', 'queued'] as const)
      targets.metrics.querySelector<HTMLElement>('#metric-' + key)!.textContent = String(
        metrics[key],
      );
    select.disabled = controls.selectDisabled;
    select.checked = controls.selectChecked;
    select.indeterminate = controls.selectIndeterminate;
    for (const [id, , key] of buttons)
      targets.toolbar.querySelector<HTMLButtonElement>('#' + id)!.disabled = controls[key];
  };
};
