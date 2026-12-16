import { createApp } from 'vue';
import { createPinia } from 'pinia';
import DashboardCards from './DashboardCards.vue';
import { useDashboardCardStore } from './card-store';
import type { CardAction, DashboardCardView } from './card.type';

export function mountDashboardCards(
  root: Element,
  onAction: (id: number, action: CardAction) => void,
  onSelect: (id: number, checked: boolean) => void,
): DashboardCardView & { unmount: () => void } {
  const pinia = createPinia();
  const app = createApp(DashboardCards, { onAction, onSelect });
  app.use(pinia);
  const store = useDashboardCardStore(pinia);
  app.mount(root);
  return {
    render: store.render,
    unmount() {
      store.render([]);
      app.unmount();
      store.$dispose();
    },
  };
}
