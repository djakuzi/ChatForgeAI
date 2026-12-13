'use strict';

// Each executor owns its own chain. A failed operation must not poison later work.
/** @returns {import('./type').SerialExecutor} */
function createSerialExecutor() {
  /** @type {Promise<unknown>} */
  let chain = Promise.resolve();
  return function execute(operation) {
    const result = chain.then(operation, operation);
    chain = result.catch(() => {});
    return result;
  };
}
