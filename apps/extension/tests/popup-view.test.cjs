const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');

function setup() {
  const elements = new Map();
  const element = () => ({
    dataset: {},
    textContent: '',
    hidden: false,
    disabled: false,
    children: [],
    setAttribute() {},
    append(...items) {
      this.children.push(...items);
    },
    replaceChildren() {
      this.children = [];
    },
  });
  const document = {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, element());
      return elements.get(selector);
    },
    createElement: element,
    createTextNode: (text) => ({ textContent: text }),
  };
  const context = vm.createContext({ document, Date });
  vm.runInContext(readRuntimeSource('src/app/domain/settings/settings.ts'), context);
  vm.runInContext(readRuntimeSource('src/app/domain/automation/smart/prompts.ts'), context);
  vm.runInContext(readRuntimeSource('src/app/popup/view.ts'), context);
  return { view: context.createPopupView(), get: (name) => elements.get(`#${name}`) };
}
const settings = { message: 'Дальше', delay: 3000, stopWord: 'TASK_COMPLETED', maxIterations: 20 };
function status(overrides = {}) {
  return {
    mode: 'stopped',
    phase: 'Остановлено',
    reason: 'Запуск ещё не выполнялся',
    checks: [],
    logs: [],
    route: '/',
    iterations: 0,
    maxIterations: 20,
    settings,
    ...overrides,
  };
}

test('shows the next action and only relevant controls', () => {
  const f = setup();
  f.view.render(status(), false, settings);
  assert.equal(f.get('phase').textContent, 'Готов к запуску');
  assert.equal(f.get('start').hidden, false);
  assert.equal(f.get('pause').hidden, true);
  f.view.render(status({ mode: 'paused', phase: 'Пауза' }), false, settings);
  assert.equal(f.get('start').hidden, true);
  assert.equal(f.get('pause').textContent, 'Продолжить');
  assert.equal(f.get('stop').hidden, false);
});

test('explains a failed readiness check and disables starting', () => {
  const f = setup();
  f.view.render(
    status({ checks: [{ label: 'Поле ввода', state: 'bad', detail: 'В поле есть черновик.' }] }),
    false,
    settings,
  );
  assert.equal(f.get('phase').textContent, 'Требуется внимание');
  assert.equal(f.get('reason').textContent, 'В поле есть черновик.');
  assert.equal(f.get('start').disabled, true);
});

test('uses active run parameters even when saved settings change', () => {
  const f = setup();
  f.view.render(
    status({ mode: 'running', phase: 'Генерация', settings: { ...settings, message: 'Ещё' } }),
    false,
    { ...settings, message: 'Новое' },
  );
  assert.equal(f.get('param-message').textContent, 'Ещё');
});

test('shows confirmed iterations and hides progress before a run', () => {
  const f = setup();
  f.view.render(status(), false, settings);
  assert.equal(f.get('progress').hidden, true);
  f.view.render(status({ mode: 'running', iterations: 3 }), false, settings);
  assert.equal(f.get('progress').hidden, false);
  assert.equal(f.get('progress').value, 3);
  assert.equal(f.get('progress').max, 20);
});

test('uncertain send is more important than earlier successful sends', () => {
  const f = setup();
  f.view.render(status({ verified: true, attemptUncertain: true }), false, settings);
  assert.match(f.get('confidence').textContent, /не подтверждена/);
});

test('compact checks preserve blocking details and journal filter/copy are bounded', () => {
  const f = setup();
  const logs = Array.from({ length: 60 }, (_, i) => ({
    time: i,
    message: 'Event ' + i,
    level: i === 59 ? 'warning' : 'info',
  }));
  f.view.render(
    status({
      checks: [
        { label: 'Страница', state: 'ok', detail: 'Успешно' },
        { label: 'Поле', state: 'bad', detail: 'Черновик' },
      ],
      logs,
    }),
    false,
    settings,
  );
  assert.equal(f.get('checks-summary').textContent, 'Проблем: 1');
  assert.equal(f.get('checks').children[0].children.length, 1);
  assert.equal(f.get('checks').children[1].children[1].textContent, 'Черновик');
  assert.equal(f.get('log').children.length, 40);
  assert.equal(f.get('log-count').textContent, '60');
  f.view.setFilter('warning');
  assert.equal(f.get('log').children.length, 1);
  assert.match(f.view.copyText(), /Event 59/);
  assert.doesNotMatch(f.view.copyText(), /Event 58/);
});

test('shows active smart continuation and completion marker from the run snapshot', () => {
  const f = setup();
  f.view.render(
    status({
      mode: 'running',
      phase: 'Генерация',
      settings: {
        ...settings,
        automationMode: 'smart',
        smartStrategy: 'contextual',
        smartContinuation: 'Проверяй изменения.',
        smartCompletedMarker: 'DONE',
      },
    }),
    false,
    { ...settings, smartCompletedMarker: 'NEW' },
  );
  assert.equal(f.get('param-message').textContent, 'Проверяй изменения.');
  assert.equal(f.get('param-stop').textContent, 'DONE');
  assert.equal(f.get('param-stop-label').textContent, 'Маркер завершения');
});

test('shows technical recovery cause rather than generic generation status', () => {
  const f = setup();
  f.view.render(
    status({
      mode: 'running',
      technicalRecovery: {
        reason: 'Нет соединения',
        check: 2,
        limit: 3,
        dueAt: Date.now() + 10000,
      },
    }),
    false,
    settings,
  );
  assert.equal(f.get('phase').textContent, 'Восстановление');
  assert.match(f.get('reason').textContent, /Нет соединения\. Проверка 2 из 3/);
});

test('shows limit termination rather than completed work and freezes elapsed time', () => {
  const f = setup();
  f.view.render(
    status({
      stateCode: 'limit',
      stopCode: 'time_limit',
      reason: 'Достигнут лимит времени запуска.',
      startedAt: 1000,
      endedAt: 61000,
      deadlineAt: 61000,
      iterations: 3,
    }),
    false,
    { ...settings, maxRunMinutes: 1 },
  );
  assert.equal(f.get('phase').textContent, 'Достигнут лимит');
  assert.equal(f.get('run-time').textContent, 'Время: 0:01:00');
  assert.equal(f.get('param-time-limit').textContent, '1 мин.');
  assert.equal(f.get('status-icon').dataset.tone, 'warning');
});

test('offers saved session separately and displays restored pause instructions', () => {
  const f = setup();
  f.view.render(status({ canRestore: true }), false, settings);
  assert.equal(f.get('restore').hidden, false);
  assert.equal(f.get('phase').textContent, 'Есть сохранённая сессия');
  f.view.render(
    status({ mode: 'paused', restored: true, reason: 'Проверьте ответ.' }),
    false,
    settings,
  );
  assert.equal(f.get('restore').hidden, true);
  assert.equal(f.get('reason').textContent, 'Проверьте ответ.');
  assert.equal(f.get('pause').textContent, 'Продолжить');
});
