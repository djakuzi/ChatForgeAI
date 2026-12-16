import type { LockingFactory, SerialExecutor } from './type';

// Each executor owns its own chain. A failed operation must not poison later work.
export function createSerialExecutor(): SerialExecutor {
  let chain: Promise<unknown> = Promise.resolve();
  return function execute<T>(operation: () => T | PromiseLike<T>): Promise<T> {
    const result = chain.then(operation, operation);
    chain = result.catch(() => {});
    return result;
  };
}

export const ToolLocking: LockingFactory = Object.freeze({ createSerialExecutor });

export type { SerialExecutor, LockingFactory } from './type';
