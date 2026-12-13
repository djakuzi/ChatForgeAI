import type { AlarmEvent, AlarmsTool } from '../../../../core/platform/tool/alarms/type';
import type { ManagerConfig, SessionState } from '../type';

export type QueueSchedulerOptions = {
  alarmTool: Pick<AlarmsTool, 'clear' | 'scheduleOnce'>;
  getConfig: () => Promise<ManagerConfig>;
  isStopping: () => boolean;
  authorize: () => Promise<boolean>;
  onDue: () => void;
};

export type QueueScheduler = Readonly<{
  arm: (state: SessionState) => Promise<void>;
  cancel: () => Promise<void>;
  onAlarm: (event: Pick<AlarmEvent, 'name'>) => void;
}>;
