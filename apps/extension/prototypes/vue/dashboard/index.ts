import { mountDashboardAuxiliary } from '../../../src/app/view/dashboard/ui/mount-auxiliary';
import { mountDashboardView } from '../../../src/app/view/dashboard/ui/mount-dashboard';
import { mountDashboardEditor } from '../../../src/app/view/dashboard/ui/mount-editor';
import { mountAuxiliaryFixture } from './auxiliary-fixture';
import { mountEditorFixture } from './editor-fixture';
import { mountFixture } from './fixture';

mountFixture(mountDashboardView);
mountDashboardEditor(document.querySelector('#profile-dialog')!);
mountEditorFixture();
const renderLog = mountDashboardAuxiliary(
  document.querySelector('#scheduler-section')!,
  document.querySelector('#log-dialog')!,
);
mountAuxiliaryFixture(renderLog);
