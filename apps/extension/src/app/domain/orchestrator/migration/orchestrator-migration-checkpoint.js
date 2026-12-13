'use strict';

// Staged internal API for a fresh v3 migration. The coordinator must initialize the vault,
// fence legacy writers and select the protocol before calling begin. Not a runtime RPC.
/**
 * @param {import('./migration.type').MigrationCheckpointOptions} options
 * @returns {import('./migration.type').MigrationCheckpoint}
 */
function createOrchestratorMigrationCheckpoint({ admission, lifecycle, vault, lockApi, source }) {
  const namespace = 'orchestrator-migration-v3';
  /** @type {import('./migration.type').MigrationKind[]} */
  const kinds = ['projects', 'tasks', 'summaries'];
  const recordNamespaces = [
    'orchestrator-project',
    'orchestrator-task',
    'orchestrator-migration-summary',
  ];
  const limits = [50, 50000, 50000];
  /** @returns {import('./migration.type').MigrationPosition} */
  const initial = () => ({
    version: 3,
    generation: 0,
    phase: 0,
    after: null,
    counts: [0, 0, 0],
  });
  /**
   * @param {unknown} left
   * @param {unknown} right
   */
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  /**
   * @param {unknown} value
   * @returns {value is string}
   */
  const id = (value) => typeof value === 'string' && value.length > 0 && value.length <= 100;
  /**
   * @param {unknown} value
   * @returns {Record<string, unknown> | null}
   */
  const record = (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? /** @type {Record<string, unknown>} */ (value)
      : null;
  const encoder = new TextEncoder();
  /**
   * @param {unknown} input
   * @returns {import('./migration.type').MigrationPosition}
   */
  function validate(input) {
    // Candidate only; retain the exact stored object for proof equality and CAS.
    const value = /** @type {import('./migration.type').MigrationPosition | null | undefined} */ (
      input
    );
    /** @type {number[] | undefined} */
    const counts = value?.counts;
    if (
      !value ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      value.version !== 3 ||
      !Number.isSafeInteger(value.generation) ||
      value.generation < 0 ||
      value.generation > 100053 ||
      !Number.isInteger(value.phase) ||
      value.phase < 0 ||
      value.phase > 3 ||
      (value.after !== null && (!id(value.after) || value.phase === 3)) ||
      !Array.isArray(counts) ||
      counts.length !== 3 ||
      !counts.every(
        (count, index) =>
          Number.isSafeInteger(count) &&
          count >= 0 &&
          count <= limits[index] &&
          (index <= value.phase || count === 0),
      ) ||
      value.generation < value.phase + (value.after === null ? 0 : 1) ||
      value.generation > counts.reduce((sum, count) => sum + count, 0) + value.phase ||
      (value.after === null && value.phase < 3 && counts[value.phase] !== 0) ||
      (value.after !== null && counts[value.phase] === 0) ||
      (value.generation === 0 && !same(value, initial()))
    )
      throw Error('Invalid Orchestrator migration checkpoint');
    return value;
  }
  /**
   * @template T
   * @param {number} revision
   * @param {(storage: import('./migration.type').MigrationVault, check: import('./migration.type').MigrationCheck) => Promise<T>} action
   * @returns {Promise<T>}
   */
  async function run(revision, action) {
    const check = async () => {
      if (
        !Number.isSafeInteger(revision) ||
        revision <= 0 ||
        !(await admission.authorize(revision))
      )
        throw Error('Orchestrator migration not authorized');
    };
    return lockApi.request('auto-continue-orchestrator-records', async () => {
      await check();
      const storage = vault(() => lifecycle.authorize(revision));
      const result = await action(storage, check);
      await check();
      return result;
    });
  }
  /** @param {BufferSource} bytes */
  async function hash(bytes) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
      '',
    );
  }
  /**
   * @param {import('./migration.type').MigrationPosition} previous
   * @param {import('./migration.type').PositionedMigrationPage} page
   * @param {import('./migration.type').MigrationCheck} check
   */
  async function describe(previous, page, check) {
    if (
      previous.phase === 3 ||
      page?.kind !== kinds[previous.phase] ||
      page.after !== previous.after ||
      !Array.isArray(page.rows) ||
      page.rows.length > 16 ||
      (page.next !== null && (!page.rows.length || page.next !== page.rows.at(-1)?.id))
    )
      throw Error('Invalid Orchestrator migration page');

    const hashes = [];
    let last = previous.after;
    let size = 0;
    for (const row of page.rows) {
      if (!id(row?.id) || (last !== null && row.id <= last))
        throw Error('Invalid Orchestrator migration row order');
      last = row.id;
      const bytes = encoder.encode(JSON.stringify(row));
      size += bytes.byteLength;
      if (page.rows.length > 1 && size > 4 * 1024 * 1024)
        throw Error('Orchestrator migration page exceeds byte target');
      await check();
      hashes.push({ id: row.id, hash: await hash(bytes) });
    }
    const counts = [...previous.counts];
    counts[previous.phase] += page.rows.length;
    const next = validate({
      version: 3,
      generation: previous.generation + 1,
      phase: previous.phase + (page.next === null ? 1 : 0),
      after: page.next,
      counts,
    });
    /** @type {import('./migration.type').PageProof} */
    const proof = {
      version: 3,
      generation: next.generation,
      kind: page.kind,
      after: page.after,
      next: page.next,
      hashes,
    };
    return { next, proof };
  }

  /** @param {import('./migration.type').MigrationVault} storage */
  async function verification(storage) {
    const copy = validate(await storage.get(namespace, 'checkpoint'));
    if (copy.phase !== 3) throw Error('Orchestrator migration copy incomplete');
    const saved = await storage.get(namespace, 'verification');
    /** @type {import('./migration.type').VerificationCheckpoint | null} */
    const value =
      saved === undefined
        ? { version: 3, copyGeneration: copy.generation, position: initial(), projects: [] }
        : /** @type {import('./migration.type').VerificationCheckpoint | null} */ (saved);
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw Error('Invalid Orchestrator verification checkpoint');
    const position = validate(value.position);
    if (
      value.version !== 3 ||
      value.copyGeneration !== copy.generation ||
      position.generation > copy.generation ||
      position.counts.some((count, index) => count > copy.counts[index]) ||
      (position.phase === 3 && !same(position, copy)) ||
      !Array.isArray(value.projects) ||
      value.projects.length !== position.counts[0] ||
      new Set(value.projects.map((row) => row?.id)).size !== value.projects.length ||
      value.projects.some(
        (row) =>
          !id(row?.id) ||
          !Number.isSafeInteger(row.tasks) ||
          row.tasks < 0 ||
          row.tasks > 1000 ||
          !Number.isSafeInteger(row.summaries) ||
          row.summaries < 0 ||
          row.summaries > row.tasks ||
          typeof row.bucketDigest !== 'string' ||
          !/^[0-9a-f]{64}$/.test(row.bucketDigest),
      ) ||
      value.projects.reduce((sum, row) => sum + row.tasks, 0) !== position.counts[1] ||
      value.projects.reduce((sum, row) => sum + row.summaries, 0) !== position.counts[2] ||
      (position.phase === 3 && value.projects.some((row) => row.tasks !== row.summaries))
    )
      throw Error('Invalid Orchestrator verification checkpoint');
    return { copy, saved, value };
  }

  /** @param {Record<string, unknown>} row */
  const summary = (row) => ({
    id: row.id,
    projectId: row.projectId,
    order: row.order,
    createdAt: row.createdAt,
    title: row.title,
    state: row.state,
    agentId: row.agentId,
    step: row.step,
  });

  const bucketNamespace = 'orchestrator-summaries';
  const rootNamespace = 'orchestrator-control';
  /** @param {unknown} value */
  const digest = (value) => hash(encoder.encode(JSON.stringify(value)));

  /** @param {Record<string, unknown>} row */
  function validSummary(row) {
    return (
      Object.keys(row).every((key) => Object.hasOwn(summary(row), key)) &&
      typeof row.title === 'string' &&
      row.title.length <= 160 &&
      ['order', 'createdAt', 'step'].every(
        (key) => row[key] === undefined || Number.isSafeInteger(row[key]),
      ) &&
      ['state', 'agentId'].every((key) => row[key] === undefined || id(row[key]))
    );
  }

  /** @param {import('./migration.type').MigrationVault} storage */
  async function cleanup(storage) {
    const { copy, value: verified } = await verification(storage);
    if (verified.position.phase !== 3) throw Error('Orchestrator verification incomplete');
    const saved = await storage.get(namespace, 'cleanup');
    const position = validate(saved === undefined ? initial() : saved);
    if (
      position.generation > copy.generation ||
      position.counts.some((count, index) => count > copy.counts[index]) ||
      (position.phase === 3 && !same(position, copy))
    )
      throw Error('Invalid Orchestrator cleanup checkpoint');
    return { copy, verified, saved, position };
  }

  return Object.freeze({
    load(revision) {
      return run(revision, async (storage) => validate(await storage.get(namespace, 'checkpoint')));
    },
    begin(revision) {
      return run(revision, async (storage, check) => {
        if (
          (await storage.get(namespace, 'checkpoint')) !== undefined ||
          (await storage.get(namespace, 'completed')) !== undefined ||
          (await storage.get(rootNamespace, 'root')) !== undefined
        )
          throw Error('Orchestrator migration checkpoint already exists');
        const next = initial();
        await check();
        await storage.batch([{ namespace, id: 'checkpoint', expected: undefined, value: next }]);
        return next;
      });
    },
    loadVerification(revision) {
      return run(revision, async (storage) => (await verification(storage)).value);
    },
    verifyNext(revision, expected) {
      return run(revision, async (storage, check) => {
        const { copy, saved, value } = await verification(storage);
        if (!same(value, expected)) throw Error('Orchestrator verification checkpoint conflict');
        const previous = value.position;
        if (previous.phase === 3) throw Error('Orchestrator verification already complete');
        const kind = kinds[previous.phase];
        const page = await source(revision).page(kind, previous.after);
        const { next, proof } = await describe(
          previous,
          { kind, after: previous.after, ...page },
          check,
        );
        if (!same(await storage.get(namespace, 'page:' + next.generation), proof))
          throw Error('Orchestrator migration source proof mismatch');
        if (
          next.generation > copy.generation ||
          next.counts.some((count, index) => count > copy.counts[index])
        )
          throw Error('Orchestrator verification exceeds copy');
        const projects = value.projects.map((row) => ({ ...row }));
        /** @type {Map<string, import('./migration.type').MigrationBucket>} */
        const buckets = new Map();
        for (const row of page.rows) {
          await check();
          const protectedRow = await storage.get(recordNamespaces[previous.phase], row.id);
          if (!same(protectedRow, row)) throw Error('Orchestrator protected record mismatch');
          if (previous.phase === 0) {
            if ((await storage.get(bucketNamespace, row.id)) !== undefined)
              throw Error('Orchestrator migration bucket already exists');
            projects.push({ id: row.id, tasks: 0, summaries: 0, bucketDigest: await digest([]) });
            buckets.set(row.id, { expected: undefined, rows: [] });
          } else {
            const project = projects.find((item) => item.id === row.projectId);
            if (!project) throw Error('Orchestrator migration project missing');
            if (previous.phase === 1) {
              if (typeof row.prompt !== 'string' || ++project.tasks > 1000)
                throw Error('Invalid Orchestrator task history');
            } else {
              const task = record(await storage.get(recordNamespaces[1], row.id));
              if (
                !task ||
                typeof task.prompt !== 'string' ||
                !validSummary(row) ||
                !same(summary({ ...task, title: task.prompt.slice(0, 160) }), summary(row)) ||
                project.summaries >= project.tasks
              )
                throw Error('Orchestrator migration summary mismatch');
              if (!buckets.has(project.id)) {
                const expected = await storage.get(bucketNamespace, project.id);
                if (
                  !Array.isArray(expected) ||
                  expected.length !== project.summaries ||
                  (await digest(expected)) !== project.bucketDigest
                )
                  throw Error('Orchestrator migration bucket mismatch');
                buckets.set(project.id, { expected, rows: [...expected] });
              }
              const entry = buckets.get(project.id);
              if (!entry) throw Error('Orchestrator migration bucket missing');
              const bucket = entry.rows;
              if (bucket.length && bucket[bucket.length - 1].id >= row.id)
                throw Error('Orchestrator migration bucket order mismatch');
              bucket.push(row);
              project.summaries++;
            }
          }
        }
        if (
          next.phase === 3 &&
          (!same(next, copy) || projects.some((row) => row.tasks !== row.summaries))
        )
          throw Error('Orchestrator migration verification incomplete');
        /** @type {import('../repository/orchestrator-records.type').RecordChange[]} */
        const changes = [];
        for (const [id, bucket] of buckets) {
          await check();
          const project = projects.find((row) => row.id === id);
          if (!project) throw Error('Orchestrator migration project missing');
          project.bucketDigest = await digest(bucket.rows);
          changes.push({
            namespace: bucketNamespace,
            id,
            expected: bucket.expected,
            value: bucket.rows,
          });
        }
        const result = { ...value, position: next, projects };
        changes.push({ namespace, id: 'verification', expected: saved, value: result });
        await check();
        await storage.batch(changes);
        return result;
      });
    },
    loadCleanup(revision) {
      return run(revision, async (storage) => (await cleanup(storage)).position);
    },
    cleanupNext(revision, expected) {
      return run(revision, async (storage, check) => {
        const { copy, verified, saved, position } = await cleanup(storage);
        if (!same(position, expected)) throw Error('Orchestrator cleanup checkpoint conflict');
        if (position.phase === 3) throw Error('Orchestrator cleanup already complete');
        const proofId = 'page:' + (position.generation + 1);
        // Proof is still checked against the rebuilt digest before source deletion.
        const proof = /** @type {import('./migration.type').PageProof | null | undefined} */ (
          await storage.get(namespace, proofId)
        );
        if (
          proof?.version !== 3 ||
          proof.generation !== position.generation + 1 ||
          proof.kind !== kinds[position.phase] ||
          proof.after !== position.after ||
          !Array.isArray(proof.hashes) ||
          proof.hashes.length > 16 ||
          proof.hashes.some((entry) => !id(entry?.id))
        )
          throw Error('Invalid Orchestrator cleanup proof');
        /** @type {import('./migration.type').MigrationRow[]} */
        const rows = [];
        /** @type {Map<string, import('./migration.type').MigrationRow[]>} */
        const buckets = new Map();
        /** @type {import('../repository/orchestrator-records.type').RecordChange[]} */
        const changes = [];
        for (const entry of proof.hashes) {
          await check();
          const recordNamespace = recordNamespaces[position.phase];
          const candidate = record(await storage.get(recordNamespace, entry.id));
          if (candidate?.id !== entry.id)
            throw Error('Orchestrator cleanup protected record missing');
          const row = /** @type {import('./migration.type').MigrationRow} */ (candidate);
          rows.push(row);
          const projectId = position.phase === 0 ? row.id : row.projectId;
          if (typeof projectId !== 'string') throw Error('Orchestrator cleanup project missing');
          const project = verified.projects.find((item) => item.id === projectId);
          if (!project) throw Error('Orchestrator cleanup project missing');
          if (!buckets.has(projectId)) {
            const bucket = await storage.get(bucketNamespace, projectId);
            if (
              !Array.isArray(bucket) ||
              bucket.length !== project.summaries ||
              (await digest(bucket)) !== project.bucketDigest
            )
              throw Error('Orchestrator cleanup bucket mismatch');
            buckets.set(projectId, bucket);
          }
          if (position.phase !== 0) {
            if (position.phase === 1 && typeof row.prompt !== 'string')
              throw Error('Orchestrator cleanup summary mismatch');
            const prompt = /** @type {string} */ (row.prompt);
            const expectedSummary =
              position.phase === 1 ? summary({ ...row, title: prompt.slice(0, 160) }) : row;
            const bucket = buckets.get(projectId);
            if (!bucket) throw Error('Orchestrator cleanup bucket missing');
            const actualSummary = bucket.find((item) => item.id === row.id);
            if (!actualSummary || !same(summary(actualSummary), summary(expectedSummary)))
              throw Error('Orchestrator cleanup summary mismatch');
          }
          if (position.phase === 2)
            changes.push({ namespace: recordNamespace, id: row.id, expected: row, remove: true });
        }
        const { next, proof: rebuilt } = await describe(
          position,
          { kind: proof.kind, after: proof.after, rows, next: proof.next },
          check,
        );
        if (
          !same(proof, rebuilt) ||
          next.generation > copy.generation ||
          next.counts.some((count, index) => count > copy.counts[index]) ||
          (next.phase === 3 && !same(next, copy))
        )
          throw Error('Orchestrator cleanup proof mismatch');
        changes.push(
          { namespace, id: proofId, expected: proof, remove: true },
          { namespace, id: 'cleanup', expected: saved, value: next },
        );
        await check();
        await storage.batch(changes, {
          // Require enough remaining budget for the complete cleanup and root publication.
          // This is a capacity check, not a reservation across future requests.
          minimumWrites: copy.generation - position.generation + 2,
          async beforeCommit() {
            const receipt = await source(revision).clearPage(proof, check, digest);
            if (receipt !== next.generation) throw Error('Orchestrator cleanup receipt mismatch');
          },
        });
        return next;
      });
    },
    finalize(revision) {
      return run(revision, async (storage, check) => {
        const completed =
          /** @type {import('./migration.type').MigrationCompletion | null | undefined} */ (
            await storage.get(namespace, 'completed')
          );
        const root =
          /** @type {import('../repository/orchestrator-records.type').OrchestratorRoot | null | undefined} */ (
            await storage.get(rootNamespace, 'root')
          );
        const reader = source(revision);
        if (completed !== undefined) {
          if (
            completed?.version !== 3 ||
            !Number.isSafeInteger(completed.generation) ||
            completed.generation < 3 ||
            completed.generation > 100053 ||
            root?.version !== 1 ||
            root.generation !== 0 ||
            !Array.isArray(root.projectIds) ||
            root.projectIds.length > 50 ||
            !root.projectIds.every(id) ||
            new Set(root.projectIds).size !== root.projectIds.length ||
            (await digest(root)) !== completed.rootDigest
          )
            throw Error('Invalid completed Orchestrator migration');
          for (const key of ['checkpoint', 'verification', 'cleanup']) {
            if ((await storage.get(namespace, key)) !== undefined)
              throw Error('Conflicting completed Orchestrator migration');
          }
          if (
            (await reader.finishPagedCleanup(completed.generation, check)) !== completed.generation
          )
            throw Error('Orchestrator final cleanup receipt mismatch');
          return root;
        }
        if (root !== undefined) throw Error('Orchestrator migration root already exists');
        const { copy, verified, saved, position } = await cleanup(storage);
        if (position.phase !== 3 || !same(position, copy))
          throw Error('Orchestrator cleanup incomplete');
        for (const project of verified.projects) {
          await check();
          const row = record(await storage.get(recordNamespaces[0], project.id));
          const bucket = await storage.get(bucketNamespace, project.id);
          if (
            row?.id !== project.id ||
            !Array.isArray(bucket) ||
            bucket.length !== project.summaries ||
            (await digest(bucket)) !== project.bucketDigest
          )
            throw Error('Orchestrator final catalog mismatch');
        }
        /** @type {import('../repository/orchestrator-records.type').OrchestratorRoot} */
        const next = {
          version: 1,
          generation: 0,
          projectIds: verified.projects.map((project) => project.id),
        };
        const completion = {
          version: 3,
          generation: copy.generation,
          rootDigest: await digest(next),
        };
        await check();
        await storage.batch(
          [
            { namespace: rootNamespace, id: 'root', expected: undefined, value: next },
            { namespace, id: 'completed', expected: undefined, value: completion },
            { namespace, id: 'checkpoint', expected: copy, remove: true },
            { namespace, id: 'verification', expected: verified, remove: true },
            { namespace, id: 'cleanup', expected: saved, remove: true },
          ],
          {
            async beforeCommit() {
              if ((await reader.finishPagedCleanup(copy.generation, check)) !== copy.generation)
                throw Error('Orchestrator final cleanup receipt mismatch');
            },
          },
        );
        return next;
      });
    },
    append(revision, expected, page) {
      return run(revision, async (storage, check) => {
        const previous = validate(await storage.get(namespace, 'checkpoint'));
        if (!same(previous, expected)) throw Error('Orchestrator migration checkpoint conflict');
        const { next, proof } = await describe(previous, page, check);
        /** @type {import('../repository/orchestrator-records.type').RecordChange[]} */
        const changes = page.rows.map((row) => ({
          namespace: recordNamespaces[previous.phase],
          id: row.id,
          expected: undefined,
          value: row,
        }));
        changes.push(
          { namespace, id: 'page:' + next.generation, expected: undefined, value: proof },
          { namespace, id: 'checkpoint', expected: previous, value: next },
        );
        await check();
        await storage.batch(changes);
        return next;
      });
    },
  });
}
