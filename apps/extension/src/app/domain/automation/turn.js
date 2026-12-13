'use strict';

// A turn belongs to a run only while its route, key and conversation identity match.
/**
 * @param {import('../../../core/integrations/chatgpt/type').ChatContext} expected
 * @param {import('../../../core/integrations/chatgpt/type').ChatContext} current
 */
function sameTurn(expected, current) {
  return Boolean(
    expected.route.path === current.route.path &&
    expected.key === current.key &&
    (expected.id === current.id ||
      (expected.id?.startsWith('local-chatgpt:') && current.id === current.route.id)),
  );
}
