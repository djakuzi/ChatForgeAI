import { mountVanillaCards } from './vanilla-cards';
import { mountVanillaHistory } from './vanilla-history';
import { mountVanillaSummary } from './vanilla-summary';
import type { DashboardViewMount } from '../../../src/app/view/dashboard/ui/dashboard-view.type';

export const mountVanillaView: DashboardViewMount = (targets, handlers) => {
  const cards = mountVanillaCards(targets.cards, handlers.onCardAction, handlers.onCardSelect);
  const summary = mountVanillaSummary(
    { metrics: targets.metrics, toolbar: targets.toolbar },
    handlers.onSelectAll,
    handlers.onGroupAction,
  );
  const history = mountVanillaHistory(
    targets.history,
    handlers.onSavedChatOpen,
    handlers.onSavedChatForget,
  );
  return {
    renderCards: cards.render,
    renderSummary: summary,
    renderHistory: history.render,
    unmount() {
      history.unmount();
      cards.unmount();
      targets.metrics.replaceChildren();
      targets.toolbar.replaceChildren();
    },
  };
};
