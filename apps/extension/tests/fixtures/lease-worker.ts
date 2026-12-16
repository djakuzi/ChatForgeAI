// Test-only composition: the same shared lease graph and registration order as the worker.
import '../../src/app/domain/automation/smart/journal-rpc';
import '../../src/app/domain/sessions/runtime/lease-rpc';
import '../../src/app/domain/privacy/runtime/shutdown';

export { DEFAULTS } from '../../src/app/domain/settings/settings';
export { privacyStopState } from '../../src/app/domain/privacy/runtime/stop-state';
