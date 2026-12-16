// Keep the notice helper and Dashboard on the same module instance for layout tests.
import '../../src/app/view/dashboard/dashboard';
import { showUiNotice } from '../../src/app/shared/theme';

Object.assign(globalThis, { showUiNotice });
