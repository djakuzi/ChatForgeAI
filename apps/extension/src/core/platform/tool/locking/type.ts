export type SerialExecutor = <T>(operation: () => T | PromiseLike<T>) => Promise<Awaited<T>>;
