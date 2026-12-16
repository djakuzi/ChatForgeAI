import {
  orchestratorNeedsPreflight,
  orchestratorNode,
  orchestratorPrompt,
} from '../../domain/orchestrator/model';
import type { RecoveryAction, StoredOrchestratorTask } from '../../domain/orchestrator/model.type';
import { orchestratorTerminal } from '../../domain/orchestrator/repository/business-api';
import { orchestratorTaskStatuses } from './task-list-presenter';

export function orchestratorTaskDetail(
  task: StoredOrchestratorTask,
  previous: StoredOrchestratorTask | null | undefined,
  autoRunning: boolean,
) {
  const node = orchestratorNode(task);
  const changed =
    previous?.id !== task.id || previous?.step !== task.step || previous?.state !== task.state;
  const needsPreflight = orchestratorNeedsPreflight(task);
  const running = task.state === 'running';
  const stepStarted = task.autoTurn?.step === task.step;
  const attempts = (task.verificationAttempts || []).filter(
    (attempt) => attempt.step === task.step,
  );
  const recovery: { value: RecoveryAction; label: string }[] = [];
  if (task.state === 'blocked') recovery.push({ value: 'resume', label: 'Продолжить этап' });
  if (['running', 'blocked'].includes(task.state))
    recovery.push({ value: 'rotate', label: 'Запросить замену чата' });
  if (task.state === 'awaiting_verification')
    recovery.push({ value: 'reject_release', label: 'Вернуть на исправление' });
  const verification = task.verification;
  const checks = verification?.method === 'github' ? verification.checks : undefined;
  return {
    changed,
    state: task.state,
    heading: 'Задача ' + task.order,
    status: orchestratorTaskStatuses[task.state] + ' · ' + node.name + ' · Шаг ' + task.step,
    reason: task.reason || '',
    prompt: task.prompt,
    metrics:
      'Артефактов: ' +
      task.artifacts.length +
      ' · Исправлений: ' +
      task.reviews +
      ' · Ротаций: ' +
      task.rotations,
    revision: task.revision ? 'Ревизия: ' + task.revision : '',
    releasePlanHidden: !task.config.semver,
    releasePlan: task.releasePlan
      ? 'Релиз: ' +
        (task.releasePlan.baseTag ?? 'Первый релиз') +
        ' → ' +
        task.releasePlan.targetTag +
        ' (' +
        task.releasePlan.bump +
        ')'
      : 'План релиза ожидает решения Manager.',
    workflow: task.config.workflow.map((agent) => ({
      name: agent.name,
      active: agent.id === task.agentId,
    })),
    preflightHidden: !needsPreflight,
    autoHidden: !running && !autoRunning,
    autoRunDisabled: autoRunning || needsPreflight || stepStarted,
    autoStopHidden: !autoRunning,
    autoRecoverHidden: !task.autoTurn?.active || autoRunning,
    autoHint: stepStarted
      ? 'Шаг уже запускался. Повторная отправка запрещена; проверьте чат.'
      : 'Один запуск передаёт результаты между назначенными чатами.',
    handoffHidden: !running || needsPreflight || autoRunning,
    rotationHidden: task.state !== 'awaiting_session',
    verificationHidden: task.state !== 'awaiting_verification',
    attemptsHidden: !task.config.githubRepo,
    attempts: 'Попытки проверки: ' + attempts.length + ' / ' + task.config.limits.retries,
    lastError: attempts.at(-1)?.message || '',
    recovery,
    releaseEvidenceHidden: Boolean(task.config.githubRepo),
    releaseEvidenceRequired: !task.config.githubRepo,
    verifyLabel: task.config.githubRepo ? 'Проверить GitHub Release' : 'Отметить проверенным',
    preparedPrompt: running && !needsPreflight ? orchestratorPrompt(task) : '',
    cancelHidden: orchestratorTerminal(task.state),
    deleteHidden: !orchestratorTerminal(task.state),
    reportHidden: !verification,
    report: verification
      ? (verification.method === 'github' ? 'GitHub: ' : 'Ручная проверка: ') +
        verification.evidence +
        (checks?.length ? ' · CI: ' + checks.map((check) => check.file).join(', ') : '')
      : '',
  };
}
