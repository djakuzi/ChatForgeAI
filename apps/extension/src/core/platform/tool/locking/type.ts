export type SerialExecutor = <T>(operation: () => T | PromiseLike<T>) => Promise<T>;

export type LockingFactory = Readonly<{ createSerialExecutor: () => SerialExecutor }>;
