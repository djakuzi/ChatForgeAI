'use strict';

// CSS handles system changes without a listener or a background task.
function applyTheme(value) {
  document.documentElement.dataset.theme = ['light', 'dark', 'system'].includes(value)
    ? value
    : 'system';
}
