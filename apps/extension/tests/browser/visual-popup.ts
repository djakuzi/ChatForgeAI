// Render-only popup preview. Do not initialize the actual popup controller.
import '../../src/app/shared/theme';
import { createPopupView } from '../../src/app/view/popup/view';

Object.assign(globalThis, { createPopupView });
