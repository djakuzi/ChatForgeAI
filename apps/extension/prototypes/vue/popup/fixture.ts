import { DEFAULTS } from '../../../src/app/domain/settings/settings';
import type { AutomationSettings } from '../../../src/app/domain/automation/runtime/type';
import type { createPopupView, PopupStatus } from '../../../src/app/popup/view';

function status(overrides: Partial<PopupStatus> = {}): PopupStatus {
  return {
    mode: 'stopped',
    reason: null,
    checks: [],
    iterations: 0,
    maxIterations: 20,
    route: '/c/fixture',
    ...overrides,
  };
}

const scenarios: Record<string, { status: PopupStatus; settings: AutomationSettings }> = {
  classic: {
    status: status(),
    settings: { ...DEFAULTS, message: 'Classic fixture', delay: 2500, maxRunMinutes: 0 },
  },
  active: {
    status: status({
      mode: 'running',
      phase: 'Генерация',
      iterations: 3,
      maxIterations: 7,
      settings: {
        automationMode: 'smart',
        smartStrategy: 'contextual',
        smartContinuation: 'Active snapshot fixture',
        smartCompletedMarker: 'DONE',
        smartDisabledMarkers: [],
        maxRunMinutes: 15,
      },
    }),
    settings: { ...DEFAULTS, message: 'Saved fixture', maxIterations: 99 },
  },
  disabled: {
    status: status(),
    settings: {
      ...DEFAULTS,
      automationMode: 'smart',
      smartDisabledMarkers: ['TASK_COMPLETED'],
      message: 'Disabled marker fixture',
    },
  },
  long: {
    status: status(),
    settings: {
      ...DEFAULTS,
      message: 'Длинное сообщение для проверки переноса строки в компактном Popup. '.repeat(3),
      delay: 5000,
      maxIterations: 42,
      maxRunMinutes: 90,
    },
  },
};

export function mountFixture(view: ReturnType<typeof createPopupView>) {
  Object.assign(globalThis, {
    renderPopupFixture(name: string) {
      const fixture = scenarios[name];
      if (!fixture) throw Error('Unknown Popup fixture: ' + name);
      view.render(fixture.status, false, fixture.settings);
    },
  });
}
