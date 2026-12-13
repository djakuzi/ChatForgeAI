export type ReleaseBump = 'major' | 'minor' | 'patch';

export type ReleasePlan =
  | { baseTag: null; initialTag: string; bump: ReleaseBump; targetTag: string }
  | { baseTag: string; bump: ReleaseBump; targetTag: string };
