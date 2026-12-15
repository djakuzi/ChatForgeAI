import type {
  CardAction,
  CardRow,
  DashboardCardMount,
} from '../../../src/app/view/dashboard/ui/card.type';

// Test-only reference. Frozen Vanilla markup and keyed DOM replacement/focus restoration.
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

export const mountVanillaCards: DashboardCardMount = (root, onAction, onSelect) => {
  const cards = new Map<
    number,
    { card: HTMLElement; check: HTMLInputElement; signature: string }
  >();
  function buildCard(row: CardRow) {
    const card = element('article', undefined, 'chat-card');
    card.dataset.mode = row.mode;
    const heading = element('div', undefined, 'chat-heading');
    const label = element('label');
    const check = element('input');
    check.type = 'checkbox';
    check.checked = row.selected;
    check.addEventListener('change', () => onSelect(row.id, check.checked));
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
      node.addEventListener('click', () => onAction(row.id, action));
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
    return { card, check };
  }
  return {
    render(rows) {
      const visible = new Set(rows.map((row) => row.id));
      for (const [id, record] of cards) {
        if (!visible.has(id)) {
          record.card.remove();
          cards.delete(id);
        }
      }
      for (const row of rows) {
        const { selected, ...presentation } = row;
        const signature = JSON.stringify(presentation);
        const previous = cards.get(row.id);
        if (previous?.signature === signature) {
          previous.check.checked = selected;
          continue;
        }
        const next = buildCard(row);
        const focusIndex = previous?.card.contains(document.activeElement)
          ? [...previous.card.querySelectorAll<HTMLElement>('button,input')].indexOf(
              document.activeElement as HTMLElement,
            )
          : -1;
        if (previous) previous.card.replaceWith(next.card);
        else root.append(next.card);
        cards.set(row.id, { ...next, signature });
        if (focusIndex >= 0)
          next.card
            .querySelectorAll<HTMLElement>('button,input')
            [focusIndex]?.focus({ preventScroll: true });
      }
    },
    unmount() {
      root.replaceChildren();
      cards.clear();
    },
  };
};
