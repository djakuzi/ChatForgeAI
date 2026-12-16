import type { MigrationStatus } from '../api/orchestrator-access.type';
import type {
  OrchestratorRoot,
  RecordChange,
  RecordsAuthorization,
} from '../repository/orchestrator-records.type';

export type MigrationKind = 'projects' | 'tasks' | 'summaries';
export type MigrationMarker = 'copying' | 'committing' | 'ready' | 'v3-initializing' | 'v3';
export type MigrationCheck = () => Promise<void>;
export type MigrationDigest = (value: unknown) => Promise<string>;

// The source validates record identity, not the complete business schema.
export type MigrationRow = Record<string, unknown> & { id: string };
export type MigrationPage = { rows: MigrationRow[]; next: string | null };
export type PositionedMigrationPage = MigrationPage & {
  kind: MigrationKind;
  after: string | null;
};

export type RowHash = { id: string; hash: string };
export type MigrationHashes = Record<MigrationKind, RowHash[]>;

export type PageProof = {
  version: 3;
  generation: number;
  kind: MigrationKind;
  after: string | null;
  next: string | null;
  hashes: RowHash[];
};

export type MigrationPosition = {
  version: 3;
  generation: number;
  phase: 0 | 1 | 2 | 3;
  after: string | null;
  counts: [number, number, number];
};

export type VerificationProject = {
  id: string;
  tasks: number;
  summaries: number;
  bucketDigest: string;
};

export type VerificationCheckpoint = {
  version: 3;
  copyGeneration: number;
  position: MigrationPosition;
  projects: VerificationProject[];
};

export type MigrationManifest = { version: 2; digest: string; projectIds: string[] };

export type LegacySource = {
  page: (
    kind: MigrationKind,
    after?: string | null,
    limit?: number,
    byteTarget?: number,
  ) => Promise<MigrationPage>;
  cleanupReceipt: () => Promise<boolean>;
  clearHashed: (
    expected: MigrationHashes,
    beforeClear: MigrationCheck,
    hashRow: MigrationDigest,
  ) => Promise<unknown>;
  clearPage: (
    proof: PageProof,
    beforeClear: MigrationCheck,
    hashRow: MigrationDigest,
  ) => Promise<number>;
  finishPagedCleanup: (generation: number, beforeClear: MigrationCheck) => Promise<number>;
};

export type MigrationVault = {
  initialize: (options: { allowCreate: boolean }) => Promise<unknown>;
  get: (namespace: string, id: string) => Promise<unknown>;
  batch: (
    changes: RecordChange[],
    options?: { minimumWrites?: number; beforeCommit?: MigrationCheck },
  ) => Promise<unknown>;
};

export type MigrationPorts = {
  admission: { authorize: RecordsAuthorization };
  lifecycle: { authorize: RecordsAuthorization };
  legacy: {
    get: (keys: string[]) => Promise<Record<string, unknown>>;
    set: (flags: Record<string, MigrationMarker>) => Promise<unknown>;
  };
  vault: (authorize: () => Promise<boolean>) => MigrationVault;
  lockApi: { request: <T>(name: string, action: () => Promise<T>) => Promise<T> };
};

export type LegacyMigrationOptions = MigrationPorts & {
  source: Pick<LegacySource, 'page' | 'cleanupReceipt' | 'clearHashed'>;
};

export type LegacyMigration = Readonly<{ migrate: (revision: number) => Promise<void> }>;

export type MigrationCheckpoint = Readonly<{
  begin: (revision: number) => Promise<MigrationPosition>;
  load: (revision: number) => Promise<MigrationPosition>;
  append: (
    revision: number,
    expected: MigrationPosition,
    page: PositionedMigrationPage,
  ) => Promise<MigrationPosition>;
  loadVerification: (revision: number) => Promise<VerificationCheckpoint>;
  verifyNext: (
    revision: number,
    expected: VerificationCheckpoint,
  ) => Promise<VerificationCheckpoint>;
  loadCleanup: (revision: number) => Promise<MigrationPosition>;
  cleanupNext: (revision: number, expected: MigrationPosition) => Promise<MigrationPosition>;
  finalize: (revision: number) => Promise<OrchestratorRoot>;
}>;

export type MigrationCoordinatorOptions = MigrationPorts & {
  source: (revision: number) => Pick<LegacySource, 'page'>;
  checkpoint: MigrationCheckpoint;
  legacyMigration: LegacyMigration;
};

export type MigrationCoordinator = Readonly<{
  advance: (revision: number) => Promise<MigrationStatus>;
}>;

export type MigrationCheckpointOptions = Pick<
  MigrationPorts,
  'admission' | 'lifecycle' | 'vault' | 'lockApi'
> & {
  source: (revision: number) => Pick<LegacySource, 'page' | 'clearPage' | 'finishPagedCleanup'>;
};

export type MigrationBucket = { expected: unknown; rows: MigrationRow[] };

export type MigrationCompletion = { version: 3; generation: number; rootDigest: string };

export type LegacySourceOptions = {
  authorize: () => Promise<boolean>;
  databaseApi?: Pick<IDBFactory, 'open'>;
  keyRange?: Pick<typeof IDBKeyRange, 'lowerBound'>;
};

export type LegacyTransactionAction<T> = (
  tx: IDBTransaction,
  finish: (value: T) => void,
  abort: (error: unknown) => void,
) => void;
