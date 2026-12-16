import {
  createChatGptAdapter,
  createChatGptComposer,
  observeChatGptPage,
} from '../../src/core/integrations/chatgpt/index';
import type {
  ChatContext,
  ChatGptAdapter,
  ChatGptComposer,
  ChatGptObserverOptions,
} from '../../src/core/integrations/chatgpt/type';

export function checkChatGptIntegration(options: ChatGptObserverOptions) {
  const adapter: ChatGptAdapter = createChatGptAdapter({
    localThreads: new Map<string, string>(),
    getCreation: () => null,
  });
  const ctx: ChatContext = adapter.context();
  const composer: ChatGptComposer = createChatGptComposer(adapter);
  if (ctx.editor && ctx.turn && !adapter.blocked(ctx)) {
    const response: string = adapter.readFinalResponse(ctx.turn);
    const result = composer.insert(ctx.editor, response);
    const inserted: boolean = result.inserted;
    void inserted;
  }
  const dispose: () => void = observeChatGptPage(options);
  dispose();
  // @ts-expect-error Route identifiers can be absent.
  const id: string = ctx.route.id;
  // @ts-expect-error A nullable editor must be checked before insertion.
  composer.insert(ctx.editor, 'message');
  // @ts-expect-error A nullable turn must be checked before reading.
  adapter.readFinalResponse(ctx.turn);
  // @ts-expect-error A raw DOM state is not a validated generation enum.
  const state: 'complete' | 'in_progress' = ctx.state;
  // @ts-expect-error Core does not interpret Smart Task markers.
  adapter.readSmartTaskStatus(ctx.turn, 'TASK_CONTINUE');
  return { id, state };
}
