import { createApp } from 'vue';
import { createPinia } from 'pinia';
import DashboardCards from './DashboardCards.vue';
import { useDashboardCardStore } from './card-store';
import { mountFixture } from './fixture';
import type { CardAction } from './fixture';

mountFixture((record) => {
  const pinia = createPinia();
  const app = createApp(DashboardCards, {
    onAction: (id: number, action: CardAction) => record(id + ':' + action),
    onSelect: (id: number, checked: boolean) => record(id + ':select:' + checked),
  });
  app.use(pinia);
  const store = useDashboardCardStore(pinia);
  app.mount('#chat-list');
  return { render: store.render };
});
