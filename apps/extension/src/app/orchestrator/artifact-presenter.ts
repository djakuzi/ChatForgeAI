import type { TaskArtifact } from '../domain/orchestrator/model.type';

export function orchestratorArtifactList(
  artifacts: TaskArtifact[],
  previousValue: string,
  changed: boolean,
) {
  return {
    hidden: !artifacts.length,
    value: changed ? String(artifacts.length - 1) : previousValue,
    options: artifacts.map((artifact, index) => ({
      value: String(index),
      label:
        artifact.step +
        ' · ' +
        artifact.agentId +
        ' · ' +
        artifact.status +
        (artifact.source === 'operator' ? ' · оператор' : ''),
    })),
  };
}

export function orchestratorArtifact(
  artifacts: TaskArtifact[] | undefined,
  selectedValue: string,
) {
  const artifact = artifacts?.[Number(selectedValue)];
  return {
    output: artifact?.output || '',
    copyDisabled: !artifact,
  };
}
