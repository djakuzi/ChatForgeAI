import type { JournalOperation } from '../runtime/smart-journal.type';
import type { ManagerMessageRuntime, ManagerMessageSender } from '../../sessions/type';
import type { ManagerHost } from '../../sessions/runtime/manager.type';
import type {
  SmartJournalEntry,
  SmartJournalStorage,
  SmartJournalStorageOptions,
} from './repository/smart-journal-storage.type';

// Only the operation name is validated at dispatch; fields remain unknown.
export type JournalRpcCandidate = Record<string, unknown> & { type: JournalOperation };

export type JournalTabSender = ManagerMessageSender & {
  tab: { id: number; url?: string };
};

export type JournalViewRecord = Pick<SmartJournalEntry, 'state' | 'attemptId'> & {
  checkpoint: {
    valid: true;
    route: string;
    turnKey: string;
    deadlineAt: number | null;
  } | null;
};

export type JournalRpcReply = {
  ok: boolean;
  reason?: string;
  uncertain?: boolean;
  checkpoint?: unknown;
  record?: JournalViewRecord | null;
};

export type JournalHost = Pick<ManagerHost, 'privacyAdmission'> & {
  smartJournalStorage: SmartJournalStorage;
};

export type JournalPlatform = {
  runtime: ManagerMessageRuntime<JournalRpcReply>;
  storage: {
    local: Pick<SmartJournalStorageOptions['legacy'], 'get' | 'set'>;
  };
};
