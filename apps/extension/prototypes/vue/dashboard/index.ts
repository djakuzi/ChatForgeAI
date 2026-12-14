import { mountDashboardCards } from '../../../src/app/dashboard/ui/mount-cards';
import { mountFixture } from './fixture';
import { mountSummaryFixture } from './summary-fixture';
import { mountVueSummary } from './mount-summary';

mountFixture((record) =>
  mountDashboardCards(
    document.querySelector('#chat-list')!,
    (id, action) => record(id + ':' + action),
    (id, checked) => record(id + ':select:' + checked),
  ),
);

mountSummaryFixture(mountVueSummary);
