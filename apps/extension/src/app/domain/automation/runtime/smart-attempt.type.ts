import type { ChatContext } from '../../../../core/integrations/chatgpt/type';
import type { CheckpointState, JournalRequest, SmartJournal } from './smart-journal.type';
import type { SetPhase, StopRun, SubmissionAttempt } from './type';

export type SmartAttemptOptions = {
  journal: Pick<SmartJournal, 'durableRoute' | 'setCheckpoint'> & {
    request: JournalRequest<'SMART_ATTEMPT_RESERVE' | 'SMART_ATTEMPT_CONFIRM'>;
  };
  getToken: () => string | null;
  isCurrent: (token: string | null, attempt: SubmissionAttempt) => boolean;
  isRunning: () => boolean;
  checkpointState: () => CheckpointState;
  setPhase: SetPhase;
  stop: StopRun;
  refresh: () => void;
};

export type SmartAttemptService = Readonly<{
  reserve: (owned: SubmissionAttempt) => void;
  confirm: (owned: SubmissionAttempt, ctx: ChatContext) => void;
}>;
