import { mountDashboard } from './dashboard-controller';
import { mountDashboardView } from './ui/mount-dashboard';
import { mountDashboardEditor } from './ui/mount-editor';

const editor = document.querySelector('#profile-dialog');
if (!editor) throw Error('Missing Dashboard editor mount target');
mountDashboardEditor(editor);
mountDashboard(mountDashboardView);
