import { mountDashboardView } from '../../../src/app/dashboard/ui/mount-dashboard';
import { mountDashboardEditor } from '../../../src/app/dashboard/ui/mount-editor';
import { mountEditorFixture } from './editor-fixture';
import { mountFixture } from './fixture';

mountFixture(mountDashboardView);
mountDashboardEditor(document.querySelector('#profile-dialog')!);
mountEditorFixture();
