import { mountDashboardCards } from './mount-cards';
import { mountDashboardSummary } from './mount-summary';
import type { DashboardView, DashboardViewMount } from './dashboard-view.type';

export const mountDashboardView: DashboardViewMount = (targets, handlers): DashboardView => {
  const cards = mountDashboardCards(
    targets.cards,
    handlers.onCardAction,
    handlers.onCardSelect,
  );
  let summary: ReturnType<typeof mountDashboardSummary>;
  try {
    summary = mountDashboardSummary(
      targets.toolbar,
      targets.metrics,
      handlers.onSelectAll,
      handlers.onGroupAction,
    );
  } catch (error) {
    cards.unmount();
    throw error;
  }
  return {
    renderCards: cards.render,
    renderSummary: summary.render,
    unmount() {
      summary.unmount();
      cards.unmount();
    },
  };
};
