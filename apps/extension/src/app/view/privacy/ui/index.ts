import { createPinia } from 'pinia';
import { createApp } from 'vue';
import PrivacyPage from './PrivacyPage.vue';

createApp(PrivacyPage).use(createPinia()).mount('#app');
