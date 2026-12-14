import { mountFixture } from './fixture';
import { mountSummaryFixture } from './summary-fixture';
import { mountVanillaSummary } from './vanilla-summary';
import { mountVanillaCards } from './vanilla-cards';

mountFixture((record) =>
  mountVanillaCards(
    document.querySelector('#chat-list')!,
    (id, action) => record(id + ':' + action),
    (id, checked) => record(id + ':select:' + checked),
  ),
);

mountSummaryFixture(mountVanillaSummary);
