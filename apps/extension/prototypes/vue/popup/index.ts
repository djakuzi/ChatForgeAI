import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { createPopupView } from '../../../src/app/popup/view';
import { mountFixture } from './fixture';
import PopupParameters from './PopupParameters.vue';
import { usePopupParametersStore } from './parameters-store';

const pinia = createPinia();
createApp(PopupParameters).use(pinia).mount('#parameter-summary');
const store = usePopupParametersStore(pinia);
mountFixture(createPopupView(store.render));
