'use strict';

// Smart Task v1 is deliberately independent of the legacy stop-word policy.
var SMART_TASK_MARKERS = Object.freeze(
  /** @type {import('../runtime/type').SmartMarker[]} */ (Object.keys(SMART_TASK_MARKER_FIELDS)),
);

/**
 * @param {unknown} response
 * @param {import('../runtime/type').SmartSettings} [settings]
 * @returns {import('../runtime/type').SmartMarker | null}
 */
function parseSmartTaskStatus(response, settings = {}) {
  if (typeof response !== 'string') return null;
  const lines = response.trimEnd().split(/\r?\n/);
  const marker = /** @type {string} */ (lines.at(-1)).trim();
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
  let fence = null;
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

/**
 * @param {string} response
 * @param {import('../runtime/type').SmartSettings} [settings]
 */
function smartTaskHasMarker(response, settings = {}) {
  const lower = response.toLocaleLowerCase();
  return SMART_TASK_MARKERS.some((id) =>
    [id, smartMarker(id, settings)].some((value) => lower.includes(value.toLocaleLowerCase())),
  );
}

// The App interprets status values; the DOM integration only verifies structure.
/**
 * @param {import('../../../../core/integrations/chatgpt/type').ChatGptAdapter['hasStandaloneFinalParagraph']} hasStandaloneFinalParagraph
 * @returns {import('../runtime/type').SmartStatusReader}
 */
function createSmartStatusReader(hasStandaloneFinalParagraph) {
  /** @type {import('../runtime/type').SmartStatusReader} */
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
