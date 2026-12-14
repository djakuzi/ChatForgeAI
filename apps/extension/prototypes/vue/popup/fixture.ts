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
      checks: [
        { state: 'ok', label: 'Страница', detail: 'Поддерживаемый адрес' },
        { state: 'wait', label: 'Ответ', detail: 'Ожидание генерации' },
      ],
      logs: Array.from({ length: 60 }, (_, index) => ({
        time: index * 1000,
        message: 'Fixture event ' + index,
        level: index === 0 || index === 59 ? 'warning' : 'info',
      })),
      logCount: 60,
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
    status: status({
      checks: [{ state: 'bad', label: 'Поле', detail: 'В поле есть черновик' }],
    }),
    settings: {
      ...DEFAULTS,
      automationMode: 'smart',
      smartDisabledMarkers: ['TASK_COMPLETED'],
      message: 'Disabled marker fixture',
    },
  },
  review: {
    status: status({ smartReview: true, attemptUncertain: true }),
    settings: { ...DEFAULTS, automationMode: 'smart' },
  },
  held: {
    status: status({
      mode: 'paused',
      reason: 'Требуется проверка',
      smartHold: true,
      canResume: false,
      iterations: 3,
      attemptUncertain: true,
    }),
    settings: { ...DEFAULTS, automationMode: 'smart' },
  },
  restore: {
    status: status({ canRestore: true }),
    settings: { ...DEFAULTS, automationMode: 'smart' },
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
  const filter = document.querySelector<HTMLSelectElement>('#log-filter')!;
  filter.addEventListener('change', () => view.setFilter(filter.value));
  let selected: string | null = null;
  let busy = false;
  function renderSelected() {
    if (!selected) return;
    const fixture = scenarios[selected];
    view.render(fixture.status, busy, fixture.settings);
  }
  document.querySelector('#review-ack')!.addEventListener('change', renderSelected);
  Object.assign(globalThis, {
    failPopupFixture() {
      view.fail('Fixture connection failure');
    },
    copyPopupFixture() {
      return view.copyText();
    },
    renderPopupFixture(name: string, pending = false) {
      filter.value = 'all';
      view.setFilter('all');
      const fixture = scenarios[name];
      if (!fixture) throw Error('Unknown Popup fixture: ' + name);
      selected = name;
      busy = pending;
      renderSelected();
    },
  });
}
