type QueueScenario = 'default' | 'boundary' | 'invalid';
type LogScenario = 'loading' | 'empty' | 'entries' | 'error';

export function mountAuxiliaryFixture(renderLog?: (entries: string[]) => void) {
  const form = document.querySelector<HTMLFormElement>('#scheduler')!;
  const limit = form.querySelector<HTMLInputElement>('#parallel-limit')!;
  const delay = form.querySelector<HTMLInputElement>('#start-delay')!;
  const dialog = document.querySelector<HTMLDialogElement>('#log-dialog')!;
  const list = dialog.querySelector('#chat-log')!;
  const events: { limit: number; stagger: number }[] = [];
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    events.push({ limit: Number(limit.value), stagger: Math.round(Number(delay.value) * 1000) });
  });
  dialog.querySelector('#close-log')!.addEventListener('click', () => dialog.close());

  function renderQueue(scenario: QueueScenario) {
    events.length = 0;
    limit.value = scenario === 'boundary' ? '20' : scenario === 'invalid' ? '0' : '3';
    delay.value = scenario === 'boundary' ? '60' : '2.5';
  }
  function showLog(scenario: LogScenario) {
    const entries = {
      loading: ['Загрузка…'],
      empty: ['Журнал пуст.'],
      entries: ['12:00:00 · Запуск', '12:00:01 · Пауза', '12:00:02 · Остановлено'],
      error: ['Нет ответа от менеджера.'],
    }[scenario];
    if (renderLog) renderLog(entries);
    else
      list.replaceChildren(
        ...entries.map((entry) => {
          const item = document.createElement('li');
          item.textContent = entry;
          return item;
        }),
      );
    if (!dialog.open) dialog.showModal();
  }
  Object.assign(globalThis, {
    renderDashboardQueue: renderQueue,
    dashboardQueueEvents: () => [...events],
    renderDashboardLog: showLog,
    closeDashboardLog: () => dialog.close(),
  });
  renderQueue('default');
}
