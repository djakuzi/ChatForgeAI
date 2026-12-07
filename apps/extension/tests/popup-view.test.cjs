const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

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
  vm.runInContext(fs.readFileSync('src/app/popup/view.js', 'utf8'), context);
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
