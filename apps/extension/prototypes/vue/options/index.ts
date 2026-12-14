import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { mountOptions } from '../../../src/app/options/options-controller';
import OptionsAppearance from './OptionsAppearance.vue';
import OptionsContinuation from './OptionsContinuation.vue';
import OptionsDiagnostics from './OptionsDiagnostics.vue';
import OptionsLimits from './OptionsLimits.vue';
import OptionsMarkers from './OptionsMarkers.vue';
import OptionsNavigation from './OptionsNavigation.vue';
import OptionsPrompts from './OptionsPrompts.vue';
import OptionsRecovery from './OptionsRecovery.vue';
import OptionsSmartTask from './OptionsSmartTask.vue';
import OptionsStop from './OptionsStop.vue';
import { useOptionsAppearanceStore } from './appearance-store';
import { useOptionsDraftStore } from './draft-store';
import { useOptionsNavigationStore } from './navigation-store';

const prompts = document.querySelector('[aria-labelledby="prompts-title"] .section-fields');
if (!prompts) throw Error('Missing Options prompts mount point');
const navigation = document.querySelector('.settings-nav');
if (!navigation) throw Error('Missing Options navigation mount point');
const appearance = document.querySelector('.theme-picker');
if (!appearance) throw Error('Missing Options appearance mount point');
const smart = document.querySelector('[aria-labelledby="smart-title"] .section-fields');
if (!smart) throw Error('Missing Options Smart Task mount point');
const recovery = document.querySelector('[aria-labelledby="recovery-title"] .section-fields');
if (!recovery) throw Error('Missing Options recovery mount point');
const markers = document.querySelector('[aria-labelledby="markers-title"] .section-fields');
if (!markers) throw Error('Missing Options markers mount point');
const pinia = createPinia();
for (const [selector, component] of [
  ['[aria-labelledby="continuation-title"] .section-fields', OptionsContinuation],
  ['[aria-labelledby="limits-title"] .section-fields', OptionsLimits],
  ['[aria-labelledby="stop-title"] .section-fields', OptionsStop],
  ['.advanced-content', OptionsDiagnostics],
] as const) {
  const section = document.querySelector(selector);
  if (!section) throw Error('Missing Options mount point: ' + selector);
  createApp(component).use(pinia).mount(section);
}
createApp(OptionsRecovery).use(pinia).mount(recovery);
createApp(OptionsMarkers).use(pinia).mount(markers);
createApp(OptionsSmartTask).use(pinia).mount(smart);
createApp(OptionsAppearance).use(pinia).mount(appearance);
createApp(OptionsNavigation).use(pinia).mount(navigation);
createApp(OptionsPrompts).use(pinia).mount(prompts);
const store = useOptionsDraftStore(pinia);
const navigationStore = useOptionsNavigationStore(pinia);
const appearanceStore = useOptionsAppearanceStore(pinia);
mountOptions(store.render, navigationStore.render, appearanceStore.render);
