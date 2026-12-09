'use strict';
const form = document.querySelector('#settings');
const notice = document.querySelector('#notice');
const messages = {
  smartGuidance: 'Не более 4000 символов.',
  smartWaitInitial: 'Укажите целое число от 5 до 600 секунд.',
  smartWaitMax: 'Укажите целое число от 5 до 600 секунд.',
  smartWaitChecks: 'Укажите целое число от 1 до 20.',
  smartWaitMinutes: 'Укажите целое число от 1 до 60 минут.',
  smartErrorRetries: 'Укажите целое число от 0 до 5.',
  smartClarifications: 'Укажите целое число от 0 до 3.',
  message: 'Введите сообщение в одной строке.',
  delay: 'Укажите число от 0 до 3600 секунд.',
  maxIterations: 'Укажите целое число от 1 до 10000.',
  maxRunMinutes: 'Укажите целое число от 0 до 10080 минут.',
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
  updateSmartPreview();
}
function read() {
  return {
    automationMode: form.elements.automationMode.value,
    smartGuidance: form.elements.smartGuidance.value,
    smartStartEnabled: form.elements.smartStartEnabled.checked,
    ...Object.fromEntries(
      [...SMART_TASK_TEMPLATE_FIELDS, 'smartStrategy', 'smartMissingStatus'].map((key) => [
        key,
        form.elements[key].value,
      ]),
    ),
    ...Object.fromEntries(
      Object.values(SMART_TASK_MARKER_FIELDS).map((key) => [key, form.elements[key].value]),
    ),
    smartWaitInitial: Number(form.elements.smartWaitInitial.value),
    smartWaitMax: Number(form.elements.smartWaitMax.value),
    smartWaitChecks: Number(form.elements.smartWaitChecks.value),
    smartWaitMinutes: Number(form.elements.smartWaitMinutes.value),
    smartErrorRetries: Number(form.elements.smartErrorRetries.value),
    smartRecoveryEnabled: form.elements.smartRecoveryEnabled.checked,
    smartRecoveryChecks: Number(form.elements.smartRecoveryChecks.value),
    smartRecoveryDelay: Number(form.elements.smartRecoveryDelay.value),
    smartRecoveryBackoff: form.elements.smartRecoveryBackoff.checked,
    smartClarifications: Number(form.elements.smartClarifications.value),
    message: form.elements.message.value,
    delay: Math.round(Number(form.elements.delay.value) * 1000),
    stopWord: form.elements.stopWord.value,
    maxIterations: Number(form.elements.maxIterations.value),
    maxRunMinutes: Number(form.elements.maxRunMinutes.value),
    debug: form.elements.debug.checked,
    caseSensitive: form.elements.caseSensitive.checked,
    matchMode: form.elements.matchMode.value,
    uiTimeout: Number(form.elements.uiTimeout.value) * 1000,
    logLimit: Number(form.elements.logLimit.value),
    theme: form.elements.theme.value,
  };
}
function updateSmartPreview() {
  const settings = read();
  const error = validateSettings(settings);
  document.querySelector('#smart-start-preview').value =
    error ||
    (settings.smartStartEnabled
      ? smartTaskStartPrompt(settings.smartGuidance, settings)
      : 'Стартовые инструкции не будут отправлены.');
}
function fieldIsInvalid(field) {
  return (
    !field.validity.valid || (['message', 'stopWord'].includes(field.name) && !field.value.trim())
  );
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
    showUiNotice(
      notice,
      'Не удалось загрузить настройки. Попробуйте открыть страницу снова.',
      'error',
      'Настройки',
      'inline',
    );
  }
}
form.addEventListener('input', (event) => {
  updateSmartPreview();
  const field = event.target;
  if (field.getAttribute('aria-invalid') !== 'true' || fieldIsInvalid(field)) return;
  field.removeAttribute('aria-invalid');
  document.getElementById(field.name + '-error').textContent = '';
});
form.addEventListener('change', (event) => {
  if (event.target.name === 'theme') applyTheme(form.elements.theme.value);
  updateSmartPreview();
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearErrors();
  showUiNotice(notice, '', 'info', 'Настройки', 'inline');
  const settings = read();
  const invalid = Object.entries(messages).find(([name]) => fieldIsInvalid(form.elements[name]));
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
    const heading = field.closest('section, details')?.querySelector('[id$="-title"]');
    if (heading)
      setActiveSettingsLink(settingsLinks.find((link) => link.hash === '#' + heading.id));
    field.focus();
    return;
  }
  const error = validateSettings(settings);
  if (error) {
    showUiNotice(notice, error, 'error', 'Настройки', 'inline');
    return;
  }
  try {
    await chrome.storage.local.set({ settings });
    showUiNotice(
      notice,
      'Сохранено. Тема обновлена; параметры автоматизации применятся при следующем запуске.',
      'success',
      'Настройки',
      'inline',
    );
  } catch {
    showUiNotice(
      notice,
      'Не удалось сохранить настройки. Попробуйте ещё раз.',
      'error',
      'Настройки',
      'inline',
    );
  }
});
document.querySelector('#reset-smart-prompts').addEventListener('click', () => {
  for (const key of [...SMART_TASK_TEMPLATE_FIELDS, 'smartStrategy', 'smartMissingStatus'])
    form.elements[key].value = DEFAULTS[key];
  form.elements.smartStartEnabled.checked = DEFAULTS.smartStartEnabled;
  updateSmartPreview();
});
document.querySelector('#reset').addEventListener('click', () => {
  fill(DEFAULTS);
  clearErrors();
  showUiNotice(
    notice,
    'Значения восстановлены. Нажмите «Сохранить настройки».',
    'info',
    'Настройки',
    'inline',
  );
});
const settingsLinks = [...document.querySelectorAll('.settings-nav a')];
function setActiveSettingsLink(active) {
  if (!active) return;
  for (const link of settingsLinks) {
    if (link === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
function syncSettingsNavigation() {
  const active = settingsLinks.find((link) => link.hash === location.hash) || settingsLinks[0];
  setActiveSettingsLink(active);
  if (active.hash === '#diagnostics-title') {
    document.querySelector('.advanced').open = true;
  }
}
for (const link of settingsLinks) {
  link.addEventListener('click', () => {
    setActiveSettingsLink(link);
    if (link.hash === '#diagnostics-title') document.querySelector('.advanced').open = true;
  });
}
window.addEventListener('hashchange', syncSettingsNavigation);
syncSettingsNavigation();
load();
