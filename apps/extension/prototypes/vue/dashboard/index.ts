import { mountDashboardView } from '../../../src/app/dashboard/ui/mount-dashboard';
import { mountFixture } from './fixture';
import { mountHistoryFixture } from './history-fixture';
import { mountVueHistory } from './mount-history';

mountFixture(mountDashboardView);

mountHistoryFixture(mountVueHistory);
