import type { JournalMessage, JournalReply } from './smart-journal.type';
import type { SessionReportMessage } from './reporter.type';
import type {
  ContentRuntimePort,
  ContentSender,
  OrchestratorPort,
} from './orchestrator-bridge.type';
import type { CommandRespond } from './controller-commands.type';
import type { RuntimePort } from '../../../../core/platform/tool/messaging/type';

export type ControllerMessage =
  | JournalMessage
  | SessionReportMessage
  | { type: 'LOCK_ACQUIRE' | 'LOCK_MOVE'; key: string; token: string }
  | { type: 'LOCK_RELEASE'; token: string };

// The receiver still validates the raw reply. The existing session services
// consume optional candidate fields, not proof of a successful operation.
export type ControllerReply = JournalReply | null | undefined;

export type ControllerRuntime = ContentRuntimePort &
  RuntimePort & {
    onConnect?: { addListener: (listener: (port: OrchestratorPort) => void) => void };
    onMessage: {
      addListener: (
        listener: (
          message: unknown,
          sender: ContentSender,
          respond: CommandRespond,
        ) => true | undefined,
      ) => void;
    };
  };

export type ContentStorageEvents = {
  onChanged?: {
    addListener: (listener: (changes: Record<string, unknown>, area: string) => void) => void;
  };
};
