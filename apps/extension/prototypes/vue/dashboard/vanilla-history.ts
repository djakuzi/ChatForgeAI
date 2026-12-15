import type { HistoryMount } from '../../../src/app/view/dashboard/ui/dashboard-view.type';

export const mountVanillaHistory: HistoryMount = (targets, onOpen, onForget) => ({
  render(projection, savedChats) {
    const stats = [
      ['total', 'Запусков'],
      ['completed', 'Завершено'],
      ['limit', 'Достигнут лимит'],
      ['attention', 'Требуют внимания'],
    ] as const;
    targets.historyMetrics.replaceChildren(
      ...stats.map(([key, label]) => {
        const row = document.createElement('div');
        const title = document.createElement('span');
        title.textContent = label;
        const value = document.createElement('strong');
        value.id = 'history-' + key;
        value.textContent = String(projection.stats[key]);
        row.append(title, value);
        return row;
      }),
    );
    targets.historySummary.textContent = projection.summary;
    targets.historyList.replaceChildren(
      ...projection.entries.map((entry) => {
        const item = document.createElement('li');
        item.textContent = entry;
        return item;
      }),
    );
    if (!savedChats.length) {
      targets.savedChats.textContent = 'Нет сохранённых настроек чатов.';
      return;
    }
    targets.savedChats.replaceChildren(
      ...savedChats.map((chat) => {
        const row = document.createElement('div');
        row.className = 'chat-footer';
        const name = document.createElement('span');
        name.textContent = chat.name;
        const open = document.createElement('button');
        open.className = 'button button-secondary';
        open.type = 'button';
        open.textContent = 'Открыть';
        open.addEventListener('click', () => onOpen(chat.url));
        const forget = document.createElement('button');
        forget.className = 'button button-secondary';
        forget.type = 'button';
        forget.textContent = 'Удалить';
        forget.addEventListener('click', () => onForget(chat.key));
        row.append(name, open, forget);
        return row;
      }),
    );
  },
  unmount() {
    targets.historyMetrics.replaceChildren();
    targets.historySummary.replaceChildren();
    targets.historyList.replaceChildren();
    targets.savedChats.replaceChildren();
  },
});
