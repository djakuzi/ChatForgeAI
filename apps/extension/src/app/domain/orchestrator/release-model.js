'use strict';

/** @param {unknown} value */
function orchestratorGitHubRepo(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(value))
    throw Error('Expected public GitHub repository owner/name');
  if (value.split('/')[1] === '.' || value.split('/')[1] === '..' || value.length > 200)
    throw Error('Invalid GitHub repository');
  return value;
}

/**
 * @param {unknown} value
 * @param {unknown} repository
 * @returns {string[]}
 */
function orchestratorWorkflows(value, repository) {
  const files = value ?? [];
  if (!Array.isArray(files) || files.length > 10) throw Error('Expected up to 10 CI workflows');
  if (files.length && !repository) throw Error('CI workflows require a GitHub repository');
  const validated = [];
  for (const file of files) {
    if (
      typeof file !== 'string' ||
      !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}\.ya?ml$/.test(file) ||
      file.includes('..')
    )
      throw Error('Invalid CI workflow filename');
    validated.push(file);
  }
  if (new Set(files).size !== files.length) throw Error('Duplicate CI workflow');
  return validated;
}

/** @param {unknown} value */
function orchestratorReleaseTag(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(value))
    throw Error('Expected a simple GitHub release tag');
  if (value.includes('..') || value.endsWith('.') || value.endsWith('.lock'))
    throw Error('Invalid GitHub release tag');
  return value;
}

/**
 * @param {unknown} value
 * @returns {value is import('./release-model.type').ReleaseBump}
 */
function orchestratorIsReleaseBump(value) {
  return value === 'major' || value === 'minor' || value === 'patch';
}

/**
 * @param {unknown} input
 * @returns {import('./release-model.type').ReleasePlan}
 */
function orchestratorReleasePlan(input) {
  const candidate =
    input && typeof input === 'object'
      ? /** @type {Record<string, unknown>} */ (input)
      : {};
  const { baseTag, initialTag, bump } = candidate;
  if (baseTag === null) {
    const initial =
      typeof initialTag === 'string' &&
      initialTag.match(/^(v?)(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/);
    if (
      !initial ||
      typeof initialTag !== 'string' ||
      !orchestratorIsReleaseBump(bump) ||
      initial
        .slice(2)
        .map(Number)
        .some((part) => !Number.isSafeInteger(part))
    )
      throw Error('First SemVer release requires baseTag: null, initialTag and bump');
    return { baseTag: null, initialTag, bump, targetTag: initialTag };
  }
  const match =
    typeof baseTag === 'string' &&
    baseTag.match(/^(v?)(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/);
  if (!match || typeof baseTag !== 'string' || !orchestratorIsReleaseBump(bump))
    throw Error('Expected stable SemVer baseTag and major, minor or patch bump');
  const parts = match.slice(2).map(Number);
  if (parts.some((part) => !Number.isSafeInteger(part))) throw Error('Invalid SemVer component');
  const index = ['major', 'minor', 'patch'].indexOf(bump);
  parts[index]++;
  if (!Number.isSafeInteger(parts[index])) throw Error('SemVer component overflow');
  parts.fill(0, index + 1);
  return { baseTag, bump, targetTag: match[1] + parts.join('.') };
}
