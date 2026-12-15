import { createApp } from 'vue';
import { mountDashboardView } from '../../../src/app/dashboard/ui/mount-dashboard';
import { mountDashboardEditor } from '../../../src/app/dashboard/ui/mount-editor';
import DashboardLog from './DashboardLog.vue';
import DashboardQueue from './DashboardQueue.vue';
import { mountAuxiliaryFixture } from './auxiliary-fixture';
import { mountEditorFixture } from './editor-fixture';
import { mountFixture } from './fixture';

mountFixture(mountDashboardView);
mountDashboardEditor(document.querySelector('#profile-dialog')!);
mountEditorFixture();
createApp(DashboardQueue).mount('#scheduler-section');
const log = createApp(DashboardLog).mount('#log-dialog') as unknown as {
  render: (entries: string[]) => void;
};
mountAuxiliaryFixture(log.render);
