import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { mountOptions } from '../../../src/app/options/options-controller';
import OptionsPreview from './OptionsPreview.vue';
import { useOptionsPreviewStore } from './preview-store';

const target = document.querySelector('#smart-start-preview')?.parentElement;
if (!target) throw Error('Missing Options preview mount point');
const pinia = createPinia();
createApp(OptionsPreview).use(pinia).mount(target);
const store = useOptionsPreviewStore(pinia);
mountOptions(store.render);
