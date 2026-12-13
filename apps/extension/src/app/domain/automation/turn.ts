import type { ChatContext } from '../../../core/integrations/chatgpt/type';

// A turn belongs to a run only while its route, key and conversation identity match.
export function sameTurn(expected: ChatContext, current: ChatContext): boolean {
  return Boolean(
    expected.route.path === current.route.path &&
    expected.key === current.key &&
    (expected.id === current.id ||
      (expected.id?.startsWith('local-chatgpt:') && current.id === current.route.id)),
  );
}
