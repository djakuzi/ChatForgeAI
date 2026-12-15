import { mountDashboard } from '../../../src/app/dashboard/dashboard-controller';
import { mountVanillaView } from './vanilla-view';

// Test-only Vanilla reference for installed-controller parity.
mountDashboard(mountVanillaView);
