import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { mountOptions } from '../../../src/app/options/options-controller';
import OptionsApp from './OptionsApp.vue';
import { useOptionsAppearanceStore } from './appearance-store';
import { useOptionsDraftStore } from './draft-store';
import { useOptionsNavigationStore } from './navigation-store';

const form = document.querySelector('#settings');
const navigation = document.querySelector('.settings-nav');
if (!form || !navigation) throw Error('Missing Options app mount points');
// Keep the workspace shell and its pre-existing notice center outside Vue ownership.
navigation.replaceChildren();
const pinia = createPinia();
createApp(OptionsApp).use(pinia).mount(form);
const store = useOptionsDraftStore(pinia);
const navigationStore = useOptionsNavigationStore(pinia);
const appearanceStore = useOptionsAppearanceStore(pinia);
mountOptions(store.render, navigationStore.render, appearanceStore.render);
