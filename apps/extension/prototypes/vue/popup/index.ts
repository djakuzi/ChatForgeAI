import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { createPopupView } from '../../../src/app/popup/view';
import { mountFixture } from './fixture';
import PopupChecks from './PopupChecks.vue';
import PopupEditorLimits from './PopupEditorLimits.vue';
import PopupEditorMain from './PopupEditorMain.vue';
import PopupEditorMarkers from './PopupEditorMarkers.vue';
import PopupEditorProfiles from './PopupEditorProfiles.vue';
import PopupEditorPrompts from './PopupEditorPrompts.vue';
import PopupEditorProtection from './PopupEditorProtection.vue';
import PopupJournal from './PopupJournal.vue';
import PopupParameters from './PopupParameters.vue';
import PopupStatusPanel from './PopupStatusPanel.vue';
import { usePopupListsStore } from './lists-store';
import { usePopupParametersStore } from './parameters-store';
import { usePopupStatusStore } from './status-store';

const pinia = createPinia();
createApp(PopupEditorMain).use(pinia).mount('#quick-main');
createApp(PopupEditorLimits).use(pinia).mount('#quick-limits');
createApp(PopupEditorProtection).use(pinia).mount('#quick-protection');
createApp(PopupEditorMarkers).use(pinia).mount('#quick-markers');
createApp(PopupEditorPrompts).use(pinia).mount('#quick-prompts');
createApp(PopupEditorProfiles).use(pinia).mount('#quick-profiles');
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
