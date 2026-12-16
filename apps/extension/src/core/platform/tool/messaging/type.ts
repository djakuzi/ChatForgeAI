// Transport does not validate replies or retry uncertain delivery.
export type RuntimeMessaging = Readonly<{
  sendRuntime: (message: unknown) => Promise<unknown>;
}>;

export type TabMessaging = Readonly<{
  sendTab: (tabId: number, message: unknown, options?: TabMessageOptions) => Promise<unknown>;
}>;

export type TabMessageOptions = {
  frameId?: number;
  documentId?: string;
};

export type MessagingTool = RuntimeMessaging & TabMessaging;

export type RuntimePort = {
  sendMessage: (message: unknown) => Promise<unknown>;
};

export type TabMessagePort = {
  sendMessage: TabMessaging['sendTab'];
};

export type MessagingPlatform = {
  runtime?: RuntimePort;
  tabs?: TabMessagePort;
};

export type MessagingFactory = Readonly<{
  create: {
    (api: { runtime: RuntimePort; tabs: TabMessagePort }): MessagingTool;
    (api: { runtime: RuntimePort }): RuntimeMessaging;
    (api: { tabs: TabMessagePort }): TabMessaging;
  };
}>;
