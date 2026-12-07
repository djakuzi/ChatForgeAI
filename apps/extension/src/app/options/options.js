'use strict';
const form = document.querySelector('#settings');
const notice = document.querySelector('#notice');
const messages = {
  message: 'Введите сообщение в одной строке.',
  delay: 'Укажите число от 0 до 3600 секунд.',
  maxIterations: 'Укажите целое число от 1 до 10000.',
  stopWord: 'Введите стоп-слово в одной строке.',
  uiTimeout: 'Укажите целое число от 3 до 120 секунд.',
  logLimit: 'Укажите целое число от 20 до 1000.',
};
function fill(settings) {
  for (const [key, value] of Object.entries(settings)) {
    const field = form.elements[key];
    if (!field) continue;
    if (key === 'theme') {
      field.value = ['light', 'dark', 'system'].includes(value) ? value : DEFAULTS.theme;
      continue;
    }
    if (field.type === 'checkbox') field.checked = value;
    else field.value = ['delay', 'uiTimeout'].includes(key) ? value / 1000 : value;
  }
  applyTheme(form.elements.theme.value);
}
function read() {
  return {
    message: form.elements.message.value,
    delay: Math.round(Number(form.elements.delay.value) * 1000),
    stopWord: form.elements.stopWord.value,
    maxIterations: Number(form.elements.maxIterations.value),
    debug: form.elements.debug.checked,
    caseSensitive: form.elements.caseSensitive.checked,
    matchMode: form.elements.matchMode.value,
    uiTimeout: Number(form.elements.uiTimeout.value) * 1000,
    logLimit: Number(form.elements.logLimit.value),
    theme: form.elements.theme.value,
  };
}
function clearErrors() {
  for (const field of form.querySelectorAll('[aria-invalid]'))
    field.removeAttribute('aria-invalid');
  for (const error of form.querySelectorAll('.field-error')) error.textContent = '';
}
async function load() {
  try {
    fill({ ...DEFAULTS, ...(await chrome.storage.local.get('settings')).settings });
  } catch {
    notice.textContent = 'Не удалось загрузить настройки. Попробуйте открыть страницу снова.';
  }
}
form.addEventListener('change', (event) => {
  if (event.target.name === 'theme') applyTheme(form.elements.theme.value);
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearErrors();
  notice.textContent = '';
  const settings = read();
  const invalid = Object.entries(messages).find(([name]) => {
    const field = form.elements[name];
    return (
      !field.checkValidity() || (['message', 'stopWord'].includes(name) && !field.value.trim())
    );
  });
  if (invalid) {
    const [name, message] = invalid;
    const field = form.elements[name];
    field.setAttribute('aria-invalid', 'true');
    const error = document.getElementById(`${name}-error`);
    error.textContent = message;
    field.setAttribute(
      'aria-describedby',
      [...new Set([...(field.getAttribute('aria-describedby') || '').split(/\s+/), error.id])]
        .filter(Boolean)
        .join(' '),
    );
    field.closest('details')?.setAttribute('open', '');
    field.focus();
    return;
  }
  const error = validateSettings(settings);
  if (error) {
    notice.textContent = error;
    return;
  }
  try {
    await chrome.storage.local.set({ settings });
    notice.textContent =
      'Сохранено. Тема обновлена; параметры автоматизации применятся при следующем запуске.';
  } catch {
    notice.textContent = 'Не удалось сохранить настройки. Попробуйте ещё раз.';
  }
});
document.querySelector('#reset').addEventListener('click', () => {
  fill(DEFAULTS);
  clearErrors();
  notice.textContent = 'Значения восстановлены. Нажмите «Сохранить настройки».';
});
load();
