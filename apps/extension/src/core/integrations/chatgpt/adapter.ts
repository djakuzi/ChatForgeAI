import type {
  ChatContext,
  ChatGptAdapter,
  ChatGptAdapterOptions,
  ChatRoute,
  CreationEvidence,
  DiagnosticCheck,
} from './type';

export function createChatGptAdapter({
  localThreads,
  getCreation,
}: ChatGptAdapterOptions): ChatGptAdapter {
  const S = {
    form: 'form[data-chatgpt-composer]',
    editor: '[data-composer-markdown][contenteditable="true"]',
    thread: '[data-chatgpt-conversation-selection-target]',
    map: '[data-map-composer-conversation]',
    turn: '[data-turn-key]',
    state: '[data-talvt-turn-state]',
    body: '[data-final-response] [data-response-body], [data-final-response][data-response-body]',
    send: 'button[type="submit"]',
    stop: '[data-testid="stop-button"], button[aria-label="Остановить"], button[aria-label="Stop"], button[aria-label="Stop generating"], button[aria-label="Остановить генерацию"]',
    modal:
      '[aria-modal="true"], [role="alertdialog"], dialog[open], [role="dialog"][data-state="open"]:not([aria-modal="false"])',
    notice: '[role="alert"], [role="status"], [aria-live="assertive"]',
    challenge:
      'iframe[title*="captcha" i], iframe[aria-label*="captcha" i], iframe[title*="human verification" i], iframe[title*="security challenge" i], input[type="password"]',
  };
  const interrupted = new Set([
    'cancelled',
    'canceled',
    'error',
    'failed',
    'interrupted',
    'blocked',
    'incomplete',
  ]);
  const serviceNotice =
    /rate limit|usage limit|message limit|too many requests|quota exceeded|captcha|verify (?:that )?you(?: are|'re) human|human verification|security check|sign in (?:again|to continue)|log in (?:again|to continue)|session expired|authentication required|проверка безопасности|подтвердите,? что вы человек|войдите (?:снова|в аккаунт|чтобы продолжить)|сессия истекла|try again|something went wrong|network error|error generating|confirm (?:this|the) action|лимит|попробуйте (?:снова|позже|ещё раз)|произошла ошибка|ошибка (?:сети|генерации)|подтвердите действие/i;
  const action =
    /^(?:allow(?: once| always)?|always allow|deny|approve|reject|confirm|retry|try again|разрешить(?: один раз| всегда)?|отклонить|подтвердить|повторить попытку)(?:[.!…])?$/i;
  const visible = (node: Node | null | undefined) => {
    const el = node as Element | null | undefined;
    return Boolean(
      el?.isConnected &&
      !el.closest('[hidden], [inert], [aria-hidden="true"]') &&
      el.getClientRects().length &&
      getComputedStyle(el).visibility === 'visible',
    );
  };
  const all: ChatGptAdapter['all'] = (root, selector) => {
    const nodes = root.querySelectorAll<HTMLElement>(selector);
    return Array.from(nodes).filter(visible);
  };
  function lastVisible(root: ParentNode, selector: string): HTMLElement | null {
    const nodes = root.querySelectorAll<HTMLElement>(selector);
    for (let index = nodes.length - 1; index >= 0; index--) {
      if (visible(nodes[index])) return nodes[index];
    }
    return null;
  }
  function rememberLocal(route: string, id: string) {
    localThreads.delete(route);
    localThreads.set(route, id);
    while (localThreads.size > 16) {
      const oldest = localThreads.keys().next().value as string;
      localThreads.delete(oldest);
    }
  }
  function path(): ChatRoute {
    const pathname = location.pathname.replace(/\/+$/, '') || '/';
    const raw = pathname.match(/\/c\/([^/]+)$/)?.[1];
    let id = raw || null;
    try {
      if (raw) id = decodeURIComponent(raw);
    } catch {}
    return { path: pathname, id };
  }
  function allowed(p: string) {
    return p === '/' || /^\/c\/[^/]+$/.test(p) || /^\/g\/[^/]+(?:\/c\/[^/]+)?$/.test(p);
  }
  function context(): ChatContext {
    const r = path(),
      area = document.querySelector('[data-app-shell-active-page="true"]') || document;
    const forms = all(area, S.form),
      threads = all(area, S.thread);
    let id: string | null | undefined = r.id;
    if (
      r.id &&
      !threads.some((n) => n.getAttribute('data-chatgpt-conversation-selection-target') === id)
    ) {
      id = localThreads.get(r.path);
      if (!id && getCreation()?.path === r.path) {
        const creation = getCreation() as CreationEvidence;
        const local =
          Date.now() < creation.expires
            ? threads
                .map((n) => n.getAttribute('data-chatgpt-conversation-selection-target'))
                .filter(
                  (v) => v !== null && v.startsWith('local-chatgpt:') && !creation.previous.has(v),
                )
            : [];
        if (
          local.length === 1 &&
          forms.some(
            (f) => f.closest(S.map)?.getAttribute('data-map-composer-conversation') === local[0],
          )
        ) {
          id = local[0] as string;
          rememberLocal(r.path, id);
        }
      }
    } else if (r.id) {
      localThreads.delete(r.path);
    }
    const matchingThreads = id
      ? threads.filter((n) => n.getAttribute('data-chatgpt-conversation-selection-target') === id)
      : [];
    const matchingForms = id
      ? forms.filter((f) => f.closest(S.map)?.getAttribute('data-map-composer-conversation') === id)
      : forms.filter((f) => !f.closest(S.map));
    const thread = matchingThreads.length === 1 ? matchingThreads[0] : null,
      form = matchingForms.length === 1 ? matchingForms[0] : null;
    const editors = form ? all(form, S.editor) : [];
    // The latest structural turn is the only candidate. A hidden or ambiguous
    // tail must not make an older visible answer the current turn.
    const turns = thread ? Array.from(thread.querySelectorAll<HTMLElement>(S.turn)) : [];
    const candidate = turns.at(-1);
    const key = candidate?.getAttribute('data-turn-key');
    const turn =
      candidate &&
      key &&
      visible(candidate) &&
      turns.filter((node) => node.getAttribute('data-turn-key') === key).length === 1
        ? candidate
        : null;
    const prompts = turn ? all(turn, '[data-accepted-prompt-id]') : [];
    const promptId =
      prompts.length === 1 ? prompts[0].getAttribute('data-accepted-prompt-id') : null;
    const acceptedPromptId =
      promptId &&
      thread &&
      Array.from(thread.querySelectorAll('[data-accepted-prompt-id]')).filter(
        (node) => node.getAttribute('data-accepted-prompt-id') === promptId,
      ).length === 1
        ? promptId
        : null;
    // Independent message identity, when the UI exposes it uniquely.
    const userMessages = turn
      ? all(turn, '[data-message-author-role="user"][data-message-id]')
      : [];
    const messageId =
      userMessages.length === 1 ? userMessages[0].getAttribute('data-message-id') : null;
    const userMessageId =
      messageId &&
      thread &&
      Array.from(thread.querySelectorAll('[data-message-id]')).filter(
        (node) => node.getAttribute('data-message-id') === messageId,
      ).length === 1
        ? messageId
        : null;
    const states = turn
      ? [turn, ...turn.querySelectorAll(S.state)]
          .map((n) => n.getAttribute('data-talvt-turn-state'))
          .filter(Boolean)
      : [];
    return {
      route: r,
      id,
      thread,
      form,
      editor: editors.length === 1 ? editors[0] : null,
      turn,
      key: turn?.getAttribute('data-turn-key') || null,
      acceptedPromptId,
      userMessageId,
      mountedTurnKeys: turns.map((node) => node.getAttribute('data-turn-key') || ''),
      state: states.length === 1 ? states[0] : null,
      busy: Boolean(form && all(form, S.stop).length),
    };
  }
  function readFinalResponse(turn: HTMLElement) {
    return all(turn, S.body)
      .map((body) => body.innerText.trim())
      .filter(Boolean)
      .join('\n');
  }
  function hasStandaloneFinalParagraph(turn: HTMLElement, expectedText: string) {
    const body = all(turn, S.body)
      .filter((node) => node.innerText.trim())
      .at(-1);
    if (!body) return false;
    const paragraph = body.matches('p') ? body : lastVisible(body, 'p');
    // ChatGPT wraps streamed plain text in data-d-stream-run spans. These are
    // presentation wrappers, while Markdown formatting still adds other nodes.
    const plainText = (paragraph: HTMLElement) =>
      Array.from(paragraph.children).every(
        (child) =>
          child.matches('span[data-d-stream-run][data-d-text-flow="run"]') &&
          !child.children.length,
      );
    // innerText flattens Markdown. Accept only an unformatted standalone paragraph,
    // never a value from a code block, quote, list or table.
    return Boolean(
      paragraph &&
      paragraph.innerText.trim() === expectedText &&
      plainText(paragraph) &&
      !paragraph.closest('pre, code, blockquote, li, ul, ol, table, [role="listitem"]'),
    );
  }
  function text(editor: Node | null | undefined) {
    return (editor?.textContent || '').replace(/[\u200B\uFEFF]/g, '');
  }
  function draft(editor: HTMLElement | null | undefined) {
    return Boolean(
      text(editor) ||
      editor?.querySelector('[contenteditable="false"], img, video, audio, [data-type="mention"]'),
    );
  }
  // Do not inspect challenge frames or interact with sign-in fields. Stop on visible signals.
  function challengeVisible() {
    return all(document, S.challenge).length > 0;
  }
  function blocked(ctx: ChatContext) {
    if (challengeVisible())
      return 'Обнаружена проверка безопасности или форма входа. Проверьте чат вручную.';
    if (all(document, S.modal).length)
      return 'Открыто окно, требующее внимания. Закройте его и запустите снова.';
    if (
      all(document, S.notice).some(
        (n) =>
          serviceNotice.test(n.innerText) ||
          (n.innerText.trim() && n.matches('[role="alert"], [aria-live="assertive"]')),
      )
    )
      return 'Обнаружена ошибка, ограничение сервиса или запрос подтверждения. Проверьте чат.';
    if (
      ctx.turn &&
      all(ctx.turn, 'button, input, select, textarea, [role="button"]').some(
        (n) =>
          n.matches('input, select, textarea, button[type="submit"]') ||
          action.test((n.getAttribute('aria-label') || n.innerText || '').trim()),
      )
    )
      return 'Ответ требует действия пользователя или повторной попытки. Проверьте чат.';
    return null;
  }
  // A retry is only eligible in the failed current turn, not in an arbitrary toast
  // or in the assistant's rendered response. Unknown service notices fail closed.
  function retryControl(ctx: ChatContext) {
    if (
      !ctx.turn ||
      ctx.busy ||
      !['error', 'failed'].includes(ctx.state as string) ||
      readFinalResponse(ctx.turn) ||
      challengeVisible() ||
      all(document, S.modal).length
    )
      return null;
    const notices = all(document, S.notice).filter((node) => node.innerText.trim());
    const transient =
      /^(?:network error|ошибка сети)[.!]?(?:\s+(?:please try again|попробуйте снова)[.!]?)?$/i;
    // A generic failure or an unclassified notice is not evidence of a transient network error.
    if (!notices.length || notices.some((node) => !transient.test(node.innerText.trim())))
      return null;
    const controls = all(ctx.turn, 'button, input, select, textarea, [role="button"]').filter(
      (node) =>
        node.matches('input, select, textarea, button[type="submit"]') ||
        action.test((node.getAttribute('aria-label') || node.innerText || '').trim()),
    );
    if (controls.length !== 1) return null;
    const button = controls[0];
    const label = (button.getAttribute('aria-label') || button.innerText || '').trim();
    return button.matches('button:enabled') &&
      !button.closest('[aria-disabled="true"], [data-response-body]') &&
      /^(?:retry|try again|повторить попытку)[.!…]?$/i.test(label)
      ? button
      : null;
  }
  function checks(ctx: ChatContext = context()): DiagnosticCheck[] {
    const problem = blocked(ctx),
      hasDraft = Boolean(ctx.editor && draft(ctx.editor)),
      hasFinal = Boolean(ctx.turn && lastVisible(ctx.turn, S.body)),
      supported = location.hostname === 'chatgpt.com' && allowed(ctx.route.path);
    return [
      {
        label: 'Страница ChatGPT',
        state: supported ? 'ok' : 'bad',
        detail: supported
          ? 'Поддерживаемый адрес'
          : 'Откройте обычный чат или чат проекта на chatgpt.com.',
      },
      {
        label: 'Текущий диалог',
        state: !supported ? 'bad' : ctx.route.id ? (ctx.thread ? 'ok' : 'bad') : 'wait',
        detail: ctx.route.id
          ? ctx.thread
            ? 'Диалог определён'
            : 'Не удалось однозначно определить диалог. Дождитесь загрузки.'
          : 'Новый чат: ожидается первое сообщение.',
      },
      {
        label: 'Поле ввода',
        state: !ctx.editor || hasDraft ? 'bad' : 'ok',
        detail: !ctx.editor
          ? 'Поле не найдено или недоступно. Дождитесь загрузки.'
          : hasDraft
            ? 'В поле есть черновик или вложение. Сохраните или отправьте его самостоятельно.'
            : 'Пустое поле найдено.',
      },
      {
        label: 'Состояние генерации',
        state: ctx.state || ctx.busy ? 'ok' : 'wait',
        detail: ctx.state
          ? `Обнаружено состояние: ${ctx.state}.`
          : ctx.busy
            ? 'Обнаружена кнопка остановки.'
            : 'Пока не подтверждено; проверится во время ответа.',
      },
      {
        label: 'Финальный ответ',
        state: hasFinal ? 'ok' : 'wait',
        detail: hasFinal ? 'Область ответа найдена.' : 'Пока не обнаружен завершённый ответ.',
      },
      {
        label: 'Ошибки и подтверждения',
        state: problem ? 'bad' : 'ok',
        detail: problem || 'Видимых блокировок не обнаружено.',
      },
    ];
  }
  return {
    S,
    interrupted,
    visible,
    all,
    path,
    allowed,
    context,
    text,
    draft,
    blocked,
    checks,
    readFinalResponse,
    hasStandaloneFinalParagraph,
    retryControl,
    rememberLocal,
  };
}
