import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { createPopupView } from '../../../src/app/popup/view';
import PopupApp from './PopupApp.vue';
import { usePopupListsStore } from './lists-store';
import { usePopupParametersStore } from './parameters-store';
import { usePopupStatusStore } from './status-store';

export function mountPopupUi() {
  const targets = [
    '#quick-main',
    '#quick-limits',
    '#quick-protection',
    '#quick-markers',
    '#quick-prompts',
    '#quick-profiles',
    '#parameter-summary',
    '#checks',
    '#log',
    '.run-panel',
  ].map((selector) => document.querySelector(selector));
  const shell = document.querySelector('main.popup-shell');
  if (!shell || targets.some((target) => !target)) throw Error('Missing Popup mount targets');
  for (const target of targets) target!.replaceChildren();

  const root = document.createElement('div');
  root.id = 'popup-vue-root';
  root.hidden = true;
  shell.append(root);
  const pinia = createPinia();
  createApp(PopupApp).use(pinia).mount(root);
  const parameters = usePopupParametersStore(pinia);
  const lists = usePopupListsStore(pinia);
  const status = usePopupStatusStore(pinia);
  return createPopupView(parameters.render, {
    checks: lists.renderChecks,
    logs: lists.renderLogs,
    status: status.render,
  });
}
