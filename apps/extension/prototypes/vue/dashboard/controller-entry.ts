import { mountDashboard } from '../../../src/app/dashboard/dashboard-controller';
import { mountVanillaCards } from './vanilla-cards';

// Test-only Vanilla reference for installed-controller parity.
mountDashboard(mountVanillaCards);
