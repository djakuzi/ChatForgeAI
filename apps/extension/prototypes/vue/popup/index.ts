import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { createPopupView } from '../../../src/app/popup/view';
import { mountFixture } from './fixture';
import PopupChecks from './PopupChecks.vue';
import PopupJournal from './PopupJournal.vue';
import PopupParameters from './PopupParameters.vue';
import { usePopupListsStore } from './lists-store';
import { usePopupParametersStore } from './parameters-store';

const pinia = createPinia();
createApp(PopupParameters).use(pinia).mount('#parameter-summary');
createApp(PopupChecks).use(pinia).mount('#checks');
createApp(PopupJournal).use(pinia).mount('#log');
const store = usePopupParametersStore(pinia);
const lists = usePopupListsStore(pinia);
mountFixture(
  createPopupView(store.render, { checks: lists.renderChecks, logs: lists.renderLogs }),
);
