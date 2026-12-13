'use strict';

// Each executor owns its own chain. A failed operation must not poison later work.
function createSerialExecutor() {
  let chain = Promise.resolve();
  return function execute(operation) {
    const result = chain.then(operation, operation);
    chain = result.catch(() => {});
    return result;
  };
}
