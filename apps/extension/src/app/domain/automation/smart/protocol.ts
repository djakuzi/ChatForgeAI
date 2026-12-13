import type { ChatGptAdapter } from '../../../../core/integrations/chatgpt/type';
import { SMART_TASK_MARKER_FIELDS, smartMarker } from '../../settings/settings';
import type { SmartMarker, SmartSettings, SmartStatusReader } from '../runtime/type';

// Smart Task v1 is deliberately independent of the legacy stop-word policy.
export const SMART_TASK_MARKERS = Object.freeze(
  Object.keys(SMART_TASK_MARKER_FIELDS) as SmartMarker[],
);

export function parseSmartTaskStatus(
  response: unknown,
  settings: SmartSettings = {},
): SmartMarker | null {
  if (typeof response !== 'string') return null;
  const lines = response.trimEnd().split(/\r?\n/);
  const marker = (lines.at(-1) as string).trim();
  const status = SMART_TASK_MARKERS.find((id) => smartMarker(id, settings) === marker);
  if (!status) return null;
  // Also reject contradictory legacy markers after changing a profile.
  const markers = new Set(
    SMART_TASK_MARKERS.flatMap((id) => [id, smartMarker(id, settings)]).map((value) =>
      value.toLocaleLowerCase(),
    ),
  );
  // Reject ambiguous standalone markers and markers inside literal fenced examples.
  // The DOM integration must additionally reject code/quote/list nodes.
  let fence: string | null = null;
  let count = 0;
  for (const line of lines) {
    const delimiter = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (delimiter) {
      const [, run, suffix] = delimiter;
      if (!fence) fence = run;
      else if (run[0] === fence[0] && run.length >= fence.length && !suffix.trim()) fence = null;
      continue;
    }
    if (!fence && markers.has(line.trim().toLocaleLowerCase())) count++;
  }
  return !fence && count === 1 ? status : null;
}

export function smartTaskHasMarker(response: string, settings: SmartSettings = {}) {
  const lower = response.toLocaleLowerCase();
  return SMART_TASK_MARKERS.some((id) =>
    [id, smartMarker(id, settings)].some((value) => lower.includes(value.toLocaleLowerCase())),
  );
}

// The App interprets status values; the DOM integration only verifies structure.
export function createSmartStatusReader(
  hasStandaloneFinalParagraph: ChatGptAdapter['hasStandaloneFinalParagraph'],
): SmartStatusReader {
  return function readSmartTaskStatus(turn, response, settings) {
    const marker = parseSmartTaskStatus(response, settings);
    if (!marker) return smartTaskHasMarker(response, settings) ? null : 'NO_STATUS';
    if (!hasStandaloneFinalParagraph(turn, smartMarker(marker, settings))) return null;
    if (settings?.smartDisabledMarkers?.includes(marker)) {
      return ['TASK_CONFIRMATION', 'TASK_NEEDS_INPUT', 'TASK_BLOCKED'].includes(marker)
        ? 'DISABLED_SAFETY'
        : 'NO_STATUS';
    }
    return marker;
  };
}
