'use strict';

// Suppress duplicate reports; a late failure must not invalidate a newer report.
/**
 * @param {import('./reporter.type').SessionReporterOptions} options
 * @returns {import('./reporter.type').SessionReporter}
 */
function createSessionReporter({ instanceId, canReport, snapshot, getPrivacyRevision, send }) {
  let lastReport = '';
  let reportSequence = 0;

  function report() {
    if (!canReport()) return;
    const current = snapshot();
    const signature = JSON.stringify(current);
    if (signature === lastReport) return;
    lastReport = signature;
    const sequence = ++reportSequence;
    try {
      send({
        type: 'SESSION_REPORT',
        privacyRevision: getPrivacyRevision(),
        snapshot: { ...current, instanceId, reportSequence },
      }).then(
        (result) => {
          if (result?.ok === false && reportSequence === sequence) lastReport = '';
        },
        () => {
          if (reportSequence === sequence) lastReport = '';
        },
      );
    } catch {
      lastReport = '';
    }
  }

  return Object.freeze({ report, sequence: () => reportSequence });
}
