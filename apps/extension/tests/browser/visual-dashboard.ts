// Keep the notice helper and Dashboard on the same module instance for layout tests.
import '../../src/app/dashboard/dashboard';
import { showUiNotice } from '../../src/app/theme';

Object.assign(globalThis, { showUiNotice });
