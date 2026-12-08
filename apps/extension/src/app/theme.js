'use strict';

// CSS handles system changes without a listener or a background task.
function applyTheme(value) {
  document.documentElement.dataset.theme = ['light', 'dark', 'system'].includes(value)
    ? value
    : 'system';
}

const uiNotices = new WeakMap();

// Present existing UI messages without changing task state or retaining conversation content.
function showUiNotice(message, text, tone = 'info', context = '', placement = 'floating') {
  let state = uiNotices.get(message);
  if (!state) {
    const box = document.createElement('div');
    box.className = 'ui-notice';
    box.dataset.placement = placement;
    const title = document.createElement('span');
    title.className = 'ui-notice-title';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'ui-notice-close';
    close.setAttribute('aria-label', 'Закрыть уведомление');
    message.before(box);
    message.classList.add('ui-notice-message');
    box.append(title, close, message);
    state = { box, title, timer: null };
    close.addEventListener('click', () => {
      clearTimeout(state.timer);
      box.hidden = true;
    });
    uiNotices.set(message, state);
  }
  clearTimeout(state.timer);
  state.box.dataset.tone = tone;
  const labels = { error: 'Ошибка', warning: 'Внимание', success: 'Готово', info: 'Информация' };
  state.title.textContent = [labels[tone], context].filter(Boolean).join(' · ');
  message.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  message.setAttribute('aria-live', tone === 'error' ? 'assertive' : 'polite');
  state.box.hidden = !text;
  message.textContent = text;
  if (tone === 'success') state.timer = setTimeout(() => (state.box.hidden = true), 6000);
}
