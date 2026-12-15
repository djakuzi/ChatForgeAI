import { mountDashboardCards } from './mount-cards';
import { mountDashboardHistory } from './mount-history';
import { mountDashboardSummary } from './mount-summary';
import type { DashboardView, DashboardViewMount } from './dashboard-view.type';

export const mountDashboardView: DashboardViewMount = (targets, handlers): DashboardView => {
  const cards = mountDashboardCards(targets.cards, handlers.onCardAction, handlers.onCardSelect);
  let summary: ReturnType<typeof mountDashboardSummary> | undefined;
  try {
    summary = mountDashboardSummary(
      targets.toolbar,
      targets.metrics,
      handlers.onSelectAll,
      handlers.onGroupAction,
    );
    const history = mountDashboardHistory(
      targets.history,
      handlers.onSavedChatOpen,
      handlers.onSavedChatForget,
    );
    const mountedSummary = summary;
    return {
      renderCards: cards.render,
      renderSummary: mountedSummary.render,
      renderHistory: history.render,
      unmount() {
        history.unmount();
        mountedSummary.unmount();
        cards.unmount();
      },
    };
  } catch (error) {
    summary?.unmount();
    cards.unmount();
    throw error;
  }
};
