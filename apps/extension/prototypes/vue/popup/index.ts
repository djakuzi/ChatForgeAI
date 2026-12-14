import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { createPopupView } from '../../../src/app/popup/view';
import { mountFixture } from './fixture';
import PopupChecks from './PopupChecks.vue';
import PopupJournal from './PopupJournal.vue';
import PopupParameters from './PopupParameters.vue';
import PopupStatusPanel from './PopupStatusPanel.vue';
import { usePopupListsStore } from './lists-store';
import { usePopupParametersStore } from './parameters-store';
import { usePopupStatusStore } from './status-store';

const pinia = createPinia();
createApp(PopupParameters).use(pinia).mount('#parameter-summary');
createApp(PopupChecks).use(pinia).mount('#checks');
createApp(PopupJournal).use(pinia).mount('#log');
createApp(PopupStatusPanel).use(pinia).mount('.run-panel');
const store = usePopupParametersStore(pinia);
const lists = usePopupListsStore(pinia);
const status = usePopupStatusStore(pinia);
mountFixture(
  createPopupView(store.render, {
    checks: lists.renderChecks,
    logs: lists.renderLogs,
    status: status.render,
  }),
);
