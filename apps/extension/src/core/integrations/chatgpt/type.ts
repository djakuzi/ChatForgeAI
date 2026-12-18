// DOM observations are evidence, not proof that an automation effect is permitted.
export type ChatRoute = { path: string; id: string | null };

export type CreationEvidence = {
  path: string;
  expires: number;
  previous: ReadonlySet<string | null>;
};

export type ChatContext = {
  route: ChatRoute;
  id: string | null | undefined;
  thread: HTMLElement | null;
  form: HTMLElement | null;
  editor: HTMLElement | null;
  turn: HTMLElement | null;
  key: string | null;
  // Ephemeral DOM evidence for observation only; never included in a session report.
  acceptedPromptId?: string | null;
  userMessageId?: string | null;
  mountedTurnKeys?: readonly string[];
  state: string | null;
  busy: boolean;
};

export type ChatSelectors = Record<
  | 'form'
  | 'editor'
  | 'thread'
  | 'map'
  | 'turn'
  | 'state'
  | 'body'
  | 'send'
  | 'stop'
  | 'modal'
  | 'notice'
  | 'challenge',
  string
>;

export type DiagnosticCheck = {
  label: string;
  state: 'ok' | 'bad' | 'wait';
  detail: string;
};

export type ChatGptAdapterOptions = {
  localThreads: Map<string, string>;
  getCreation: () => CreationEvidence | null | undefined;
};

export type ChatGptAdapter = {
  S: ChatSelectors;
  interrupted: ReadonlySet<string>;
  visible: (node: Node | null | undefined) => boolean;
  all: (root: ParentNode, selector: string) => HTMLElement[];
  path: () => ChatRoute;
  allowed: (path: string) => boolean;
  context: () => ChatContext;
  text: (editor: Node | null | undefined) => string;
  draft: (editor: HTMLElement | null | undefined) => boolean;
  blocked: (ctx: ChatContext) => string | null;
  checks: (ctx?: ChatContext) => DiagnosticCheck[];
  readFinalResponse: (turn: HTMLElement) => string;
  hasStandaloneFinalParagraph: (turn: HTMLElement, expectedText: string) => boolean;
  retryControl: (ctx: ChatContext) => HTMLElement | null;
  rememberLocal: (route: string, id: string) => void;
};

export type ComposerOptions = Pick<ChatGptAdapter, 'visible' | 'text'>;

export type ComposerAttempt = {
  phase: string;
  userEdited: boolean;
  inserted: boolean;
  editor: HTMLElement;
};

export type ComposerResult = {
  inserted: boolean;
  reason: 'focus' | 'input';
};

export type ChatGptComposer = {
  insert: (editor: HTMLElement, message: string, replaceDraft?: boolean) => ComposerResult;
  release: (attempt: ComposerAttempt | null | undefined, message: string | undefined) => void;
  matchesMultiline: (editor: HTMLElement | null | undefined, message: string) => boolean;
};

export type ChatGptObserverOptions = {
  selectors: Pick<ChatSelectors, 'editor' | 'form'>;
  draft: ChatGptAdapter['draft'];
  refresh: () => void;
  click: (event: MouseEvent) => void;
  edit: (event: Event) => void;
  manualSubmit: (form: Element | null) => void;
  formSubmit: (target: EventTarget | null) => void;
  pageHide: () => void;
};
