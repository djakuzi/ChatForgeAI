// Render-only popup preview. Do not initialize the actual popup controller.
import '../../src/app/theme';
import { createPopupView } from '../../src/app/popup/view';

Object.assign(globalThis, { createPopupView });
