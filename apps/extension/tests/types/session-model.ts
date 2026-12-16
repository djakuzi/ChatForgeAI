import { DEFAULTS } from '../../src/app/domain/settings/settings';
import { automationSettings, chatRoute, queueCandidate } from '../../src/app/domain/sessions/model';
import { summarizeManagerSession } from '../../src/app/domain/sessions/summary';

export function checkSessionModel() {
  const settings = automationSettings(DEFAULTS, { delay: 500 });
  const candidate = queueCandidate([{ id: 1 }], {}, 1);
  const snapshot = summarizeManagerSession({ mode: 'stopped' });
  // @ts-expect-error Queue capacity is numeric.
  queueCandidate([], {}, '1');
  // @ts-expect-error Route may be invalid.
  const route: string = chatRoute('https://example.com');
  return { settings, candidate, snapshot, route };
}
