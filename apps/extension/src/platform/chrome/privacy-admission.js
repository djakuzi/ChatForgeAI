'use strict';

// Read the persistent state for each admission. Never cache an accepted policy in the worker.
// Revision zero is reserved for the existing unpublished draft's regression mode.
function createPrivacyAdmission(lifecycle, { draftPreview = false } = {}) {
  async function capture() {
    try {
      const state = await lifecycle.get();
      if (state.stopPending !== false) return null;
      if (
        draftPreview === true &&
        state.active === false &&
        state.status === 'required' &&
        state.revision === 0
      )
        return 0;
      if (
        state.active !== true ||
        state.status !== 'accepted' ||
        !Number.isSafeInteger(state.revision) ||
        state.revision <= 0
      )
        return null;
      return (await lifecycle.authorize(state.revision)) === true ? state.revision : null;
    } catch {
      return null;
    }
  }

  return Object.freeze({
    capture,
    async authorize(expectedRevision) {
      const revision = await capture();
      return revision !== null && (expectedRevision === undefined || revision === expectedRevision);
    },
  });
}
