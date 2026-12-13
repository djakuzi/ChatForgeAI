// The future Chrome adapter supplies concrete native tab and event types.
export type TabsTool<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged> = Readonly<{
  get: (id: number) => Promise<TTab>;
  query: (query: TQuery) => Promise<TTab[]>;
  create: (properties: TCreate) => Promise<TTab>;
  update: (id: number, properties: TUpdate) => Promise<TTab | undefined>;
  onCreated: (listener: (tab: TTab) => void) => () => void;
  onRemoved: (listener: (id: number, info: TRemoved) => void) => () => void;
  onUpdated: (listener: (id: number, change: TChanged, tab: TTab) => void) => () => void;
}>;
