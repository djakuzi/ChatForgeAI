// Test-only settings and route helpers used by the synthetic Chrome RPC fixtures.
import { sessionKey } from '../../src/app/domain/sessions/model';
import { DEFAULTS } from '../../src/app/domain/settings/settings';

Object.assign(globalThis, { DEFAULTS, sessionKey });
