import { mountFixture } from './fixture';
import { mountHistoryFixture } from './history-fixture';
import { mountVanillaHistory } from './vanilla-history';
import { mountVanillaView } from './vanilla-view';

mountFixture(mountVanillaView);

mountHistoryFixture(mountVanillaHistory);
