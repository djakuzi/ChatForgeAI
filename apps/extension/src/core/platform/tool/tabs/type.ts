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

type EventPort<TArgs extends unknown[]> = {
  addListener: (listener: (...args: TArgs) => void) => void;
  removeListener: (listener: (...args: TArgs) => void) => void;
};

export type TabsPlatform<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged> = {
  tabs: Omit<
    TabsTool<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged>,
    'onCreated' | 'onRemoved' | 'onUpdated'
  > & {
    onCreated: EventPort<[TTab]>;
    onRemoved: EventPort<[number, TRemoved]>;
    onUpdated: EventPort<[number, TChanged, TTab]>;
  };
};

export type TabsFactory = Readonly<{
  create: <TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged>(
    api: TabsPlatform<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged>,
  ) => TabsTool<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged>;
}>;
