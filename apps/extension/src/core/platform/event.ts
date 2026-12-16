export type EventPort<TArgs extends unknown[]> = {
  addListener: (listener: (...args: TArgs) => void) => void;
  removeListener: (listener: (...args: TArgs) => void) => void;
};

export function subscribe<TArgs extends unknown[]>(
  event: EventPort<TArgs>,
  listener: (...args: TArgs) => void,
): () => void {
  event.addListener(listener);
  return () => event.removeListener(listener);
}
