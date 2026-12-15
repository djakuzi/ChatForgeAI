import { createApp } from 'vue';
import { mountDashboardView } from '../../../src/app/dashboard/ui/mount-dashboard';
import DashboardEditor from './DashboardEditor.vue';
import { mountEditorFixture } from './editor-fixture';
import { mountFixture } from './fixture';

mountFixture(mountDashboardView);
createApp(DashboardEditor).mount('#profile-dialog');
mountEditorFixture();
