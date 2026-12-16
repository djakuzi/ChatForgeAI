import { mountDashboard } from './dashboard-controller';
import { mountDashboardAuxiliary } from './ui/mount-auxiliary';
import { mountDashboardView } from './ui/mount-dashboard';
import { mountDashboardEditor } from './ui/mount-editor';

const editor = document.querySelector('#profile-dialog');
const queue = document.querySelector('#scheduler-section');
const log = document.querySelector('#log-dialog');
if (!editor || !queue || !log) throw Error('Missing Dashboard mount targets');
mountDashboardEditor(editor);
mountDashboard(mountDashboardView, mountDashboardAuxiliary(queue, log));
