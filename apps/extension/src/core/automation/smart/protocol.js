'use strict';

// Smart Task v1 is deliberately independent of the legacy stop-word policy.
var SMART_TASK_MARKERS = Object.freeze(Object.keys(SMART_TASK_MARKER_FIELDS));

function parseSmartTaskStatus(response, settings = {}) {
  if (typeof response !== 'string') return null;
  const lines = response.trimEnd().split(/\r?\n/);
  const marker = lines.at(-1).trim();
  const status = SMART_TASK_MARKERS.find((id) => smartMarker(id, settings) === marker);
  if (!status) return null;
  const markers = new Set(SMART_TASK_MARKERS.map((id) => smartMarker(id, settings)));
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
    if (!fence && markers.has(line.trim())) count++;
  }
  return !fence && count === 1 ? status : null;
}
