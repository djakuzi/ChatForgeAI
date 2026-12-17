import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import verifyAudienceNavigation from '../src/navigation/verifyAudienceNavigation.ts';

const users = ['users', 'users/installation', 'users/automation', 'users/orchestrator', 'users/support', 'extension/settings', 'extension/settings/sections/parameters', 'extension/settings/sections/states', 'extension/multiChat', 'extension/multiChat/sections/dashboard', 'extension/multiChat/sections/profiles', 'extension/multiChat/sections/lifecycle', 'legal', 'legal/privacy-policy', 'legal/terms-of-use', 'legal/data-disclosure', 'legal/changelog', 'changelog'];
const developers = ['developers', 'developers/multi-chat', 'extension/architecture', 'extension/multiChat/sections/architecture', 'extension/orchestrator', 'about', 'contributing'];

function fixture(baseUrl, run) {
  const outDir = mkdtempSync(join(tmpdir(), 'docs-audience-'));
  const navbar = `<nav class="navbar navbar--fixed-top"><a href="${baseUrl}users/">Users</a><a href="${baseUrl}developers/">Developers</a></nav>`;
  const sidebar = (audience, href = audience) => `<aside class="theme-doc-sidebar-container"><span data-docs-audience="${audience}"></span><a href="${baseUrl}${href}/">Link</a></aside>`;
  const pagination = (href) => `<a href="${baseUrl}${href}/" class="pagination-nav__link pagination-nav__link--next">Next</a>`;
  const write = (route, html) => {
    mkdirSync(join(outDir, route), { recursive: true });
    writeFileSync(join(outDir, route, 'index.html'), html);
  };
  const verify = () => verifyAudienceNavigation(baseUrl).postBuild({ outDir });
  try {
    write('', navbar);
    write('search', navbar);
    for (const route of users) write(route, navbar + sidebar('users') + pagination('users/installation'));
    for (const route of developers) write(route, navbar + sidebar('developers') + pagination('extension/architecture'));
    run({ outDir, navbar, sidebar, pagination, write, verify });
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
}

for (const base of ['/ChatForgeAI/docs/', '/ChatForgeAI/docs/development/']) {
  test(`valid navigation: ${base}`, () => fixture(base, ({ verify }) => assert.doesNotThrow(verify)));
  test(`wrong sidebar: ${base}`, () => fixture(base, ({ navbar, sidebar, write, verify }) => {
    write('users', navbar + sidebar('developers'));
    assert.throws(verify, /Wrong sidebar/);
  }));
  test(`cross-audience sidebar link: ${base}`, () => fixture(base, ({ navbar, sidebar, write, verify }) => {
    write('users', navbar + sidebar('users', 'extension/multiChat/sections/architecture'));
    assert.throws(verify, /Cross-audience sidebar link/);
  }));
  test(`cross-audience pagination: ${base}`, () => fixture(base, ({ navbar, sidebar, pagination, write, verify }) => {
    write('developers', navbar + sidebar('developers') + pagination('users/installation'));
    assert.throws(verify, /Cross-audience pagination link/);
  }));
  test(`missing route: ${base}`, () => fixture(base, ({ outDir, verify }) => {
    rmSync(join(outDir, 'extension/settings/sections/states'), { recursive: true });
    assert.throws(verify, /Missing public documentation route/);
  }));
  test(`missing navbar entry despite content link: ${base}`, () => fixture(base, ({ sidebar, write, verify }) => {
    write('users', `<nav class="navbar"><a href="${base}users/">Users</a></nav><a href="${base}developers/">Developers</a>` + sidebar('users'));
    assert.throws(verify, /Missing audience entry link/);
  }));
  test(`archived plans are not public routes: ${base}`, () => fixture(base, ({ navbar, sidebar, write, verify }) => {
    write('plans', navbar + sidebar('developers'));
    assert.throws(verify, /Archived plans must not be published/);
  }));
  test(`unclassified user route: ${base}`, () => fixture(base, ({ navbar, sidebar, write, verify }) => {
    write('users/new', navbar + sidebar('users'));
    assert.throws(verify, /Assign user documentation route explicitly/);
  }));
}
