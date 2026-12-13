// Test-only adapter for direct DOM contract assertions.
import { createChatGptComposer } from '../../src/core/integrations/chatgpt';

Object.assign(globalThis, { createChatGptComposer });
