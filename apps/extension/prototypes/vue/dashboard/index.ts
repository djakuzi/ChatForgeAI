import { mountDashboardCards } from '../../../src/app/dashboard/ui/mount-cards';
import { mountFixture } from './fixture';

mountFixture((record) =>
  mountDashboardCards(
    document.querySelector('#chat-list')!,
    (id, action) => record(id + ':' + action),
    (id, checked) => record(id + ':select:' + checked),
  ),
);
