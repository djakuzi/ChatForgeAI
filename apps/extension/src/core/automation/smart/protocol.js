'use strict';

// Smart Task v1 is deliberately independent of the legacy stop-word policy.
const SMART_TASK_MARKERS = Object.freeze([
  'TASK_CONTINUE',
  'TASK_COMPLETED',
  'TASK_WAITING',
  'TASK_CONFIRMATION',
  'TASK_NEEDS_INPUT',
  'TASK_ERROR',
  'TASK_BLOCKED',
]);

function parseSmartTaskStatus(response) {
  if (typeof response !== 'string') return null;
  const lines = response.trimEnd().split(/\r?\n/);
  const marker = lines.at(-1).trim();
  if (!SMART_TASK_MARKERS.includes(marker)) return null;
  // Reject ambiguous standalone markers and markers inside literal fenced examples.
  // The DOM integration must additionally reject code/quote/list nodes.
  let fence = null;
  let count = 0;
  for (const line of lines) {
    const delimiter = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (delimiter) {
      const [, run, suffix] = delimiter;
      if (!fence) fence = run;
      else if (run[0] === fence[0] && run.length >= fence.length && !suffix.trim())
        fence = null;
      continue;
    }
    if (!fence && SMART_TASK_MARKERS.includes(line.trim())) count++;
  }
  return !fence && count === 1 ? marker : null;
}
