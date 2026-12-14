import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { mountOptions } from '../../../src/app/options/options-controller';
import OptionsNavigation from './OptionsNavigation.vue';
import OptionsPreview from './OptionsPreview.vue';
import { useOptionsNavigationStore } from './navigation-store';
import { useOptionsPreviewStore } from './preview-store';

const target = document.querySelector('#smart-start-preview')?.parentElement;
if (!target) throw Error('Missing Options preview mount point');
const navigation = document.querySelector('.settings-nav');
if (!navigation) throw Error('Missing Options navigation mount point');
const pinia = createPinia();
createApp(OptionsNavigation).use(pinia).mount(navigation);
createApp(OptionsPreview).use(pinia).mount(target);
const store = useOptionsPreviewStore(pinia);
const navigationStore = useOptionsNavigationStore(pinia);
mountOptions(store.render, navigationStore.render);
