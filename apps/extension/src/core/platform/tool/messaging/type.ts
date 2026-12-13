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
