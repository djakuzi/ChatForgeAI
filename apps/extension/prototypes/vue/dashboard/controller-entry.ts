import { mountDashboard } from '../../../src/app/view/dashboard/dashboard-controller';
import { mountVanillaView } from './vanilla-view';

// Test-only Vanilla reference for installed-controller parity.
mountDashboard(mountVanillaView, (entries) => {
  document.querySelector('#chat-log')!.replaceChildren(
    ...entries.map((entry) => {
      const item = document.createElement('li');
      item.textContent = entry;
      return item;
    }),
  );
});
