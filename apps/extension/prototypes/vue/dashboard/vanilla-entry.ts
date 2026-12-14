import { mountFixture } from './fixture';
import type { CardAction, CardRow } from '../../../src/app/dashboard/ui/card.type';

// Frozen card markup from dashboard.ts; only the transport is replaced by event recording.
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

mountFixture((record) => {
  const list = document.querySelector('#chat-list')!;
  function buildCard(row: CardRow) {
    const card = element('article', undefined, 'chat-card');
    card.dataset.mode = row.mode;
    const heading = element('div', undefined, 'chat-heading');
    const label = element('label');
    const check = element('input');
    check.type = 'checkbox';
    check.checked = row.selected;
    check.addEventListener('change', () => record(row.id + ':select:' + check.checked));
    label.append(check, element('h3', row.name));
    heading.append(label, element('span', row.status, 'chat-state'));
    const detail = element('p', row.detail, 'chat-detail');
    const counts = element('div', undefined, 'chat-count');
    counts.append(
      element('span', 'Подтверждённые отправки'),
      element('strong', row.count + ' / ' + row.max),
    );
    const progress = element('progress');
    progress.max = row.max;
    progress.value = row.progress;
    progress.setAttribute('aria-label', 'Подтверждённые отправки');
    const parameters = element('p', row.parameters, 'chat-parameters');
    const footer = element('div', undefined, 'chat-footer');
    function button(text: string, action: CardAction, primary = false, disabled = false) {
      const node = element(
        'button',
        text,
        'button ' + (primary ? 'button-primary' : 'button-secondary'),
      );
      node.type = 'button';
      node.disabled = disabled;
      node.addEventListener('click', () => record(row.id + ':' + action));
      return node;
    }
    footer.append(
      button(row.primaryLabel, row.primaryAction, true, row.primaryDisabled),
      button('Стоп', 'STOP', false, row.stopDisabled),
      button('Параметры', 'EDIT'),
      button('Журнал', 'LOG'),
      button('Открыть', 'OPEN'),
    );
    card.append(heading, detail, counts, progress, parameters, footer);
    return card;
  }
  return {
    render: (rows) => list.replaceChildren(...rows.map(buildCard)),
  };
});
