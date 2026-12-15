import { mountVanillaCards } from './vanilla-cards';
import { mountVanillaSummary } from './vanilla-summary';
import type { DashboardViewMount } from '../../../src/app/dashboard/ui/dashboard-view.type';

export const mountVanillaView: DashboardViewMount = (targets, handlers) => {
  const cards = mountVanillaCards(targets.cards, handlers.onCardAction, handlers.onCardSelect);
  const summary = mountVanillaSummary(
    { metrics: targets.metrics, toolbar: targets.toolbar },
    handlers.onSelectAll,
    handlers.onGroupAction,
  );
  return {
    renderCards: cards.render,
    renderSummary: summary,
    unmount() {
      cards.unmount();
      targets.metrics.replaceChildren();
      targets.toolbar.replaceChildren();
    },
  };
};
