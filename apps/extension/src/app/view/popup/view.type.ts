import type {
  PublicControllerStatus,
} from '../../domain/automation/runtime/controller-status.type';
import type { LogEntry } from '../../domain/automation/runtime/log.type';
import type { AutomationSettings } from '../../domain/automation/runtime/type';

export type PopupSettings = AutomationSettings & { smartContinuation?: string | null };
export type PopupLog = Omit<LogEntry, 'level'> & { level?: LogEntry['level'] };
type RequiredStatusFields = 'mode' | 'reason' | 'checks' | 'iterations' | 'maxIterations';
export type PopupStatus = Pick<PublicControllerStatus, RequiredStatusFields> &
  Partial<Omit<PublicControllerStatus, RequiredStatusFields | 'settings' | 'logs' | 'rejected'>> & {
    settings?: Partial<PopupSettings>;
    logs?: PopupLog[];
    canRestore?: boolean;
    editing?: boolean;
    settingsSource?: string;
    smartReview?: boolean;
  };
