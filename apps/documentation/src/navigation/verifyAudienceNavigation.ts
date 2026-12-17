import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from '@docusaurus/types';

type Audience = 'users' | 'developers';

// Keep the route contract independent of sections.ts so accidental reassignment fails.
const userRoutes = new Set([
  'users',
  'users/installation',
  'users/automation',
  'users/orchestrator',
  'users/support',
  'extension/settings',
  'extension/settings/sections/parameters',
  'extension/settings/sections/states',
  'extension/multiChat',
  'extension/multiChat/sections/dashboard',
  'extension/multiChat/sections/profiles',
  'extension/multiChat/sections/lifecycle',
  'legal',
  'legal/privacy-policy',
  'legal/terms-of-use',
  'legal/data-disclosure',
  'legal/changelog',
  'changelog',
]);

function audienceFor(route: string): Audience {
  if (userRoutes.has(route)) return 'users';
  if (/^plans(\/|$)/.test(route)) throw Error('Archived plans must not be published: ' + route);

  // New user-facing routes must be reviewed and added to the contract explicitly.
  if (/^(users|legal|extension\/settings)(\/|$)/.test(route)) {
    throw Error('Assign user documentation route explicitly: ' + route);
  }

  if (
    /^(developers|documentation|agents|workflow|extension)(\/|$)/.test(route) ||
    ['about', 'contributing'].includes(route)
  ) return 'developers';

  throw Error('Assign documentation route to an audience: ' + route);
}

function routeFromHref(href: string, baseUrl: string): string | undefined {
  return href.startsWith(baseUrl)
    ? href.slice(baseUrl.length).split(/[?#]/)[0].replace(/\/$/, '')
    : undefined;
}

function collectPages(root: string, dir = ''): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap(entry => {
    const route = dir ? dir + '/' + entry.name : entry.name;
    return entry.isDirectory() ? collectPages(root, route)
      : entry.name === 'index.html' ? [route] : [];
  });
}

export default function verifyAudienceNavigation(baseUrl: string): Plugin {
  return {
    name: 'verify-audience-navigation',
    postBuild({ outDir }) {
      const counts = { users: 0, developers: 0 };
      const checked = new Set<string>();
      for (const page of collectPages(outDir)) {
        const route = page.replace(/(?:\/)?index\.html$/, '');
        const html = readFileSync(join(outDir, page), 'utf8');
        assert.ok(!html.includes('class="auto-continue-app-version"'), 'Repeated application version: ' + page);
        if (route === '404') continue;
        const navbar = html.match(/<nav\b[^>]*class="[^"]*\bnavbar\b[^"]*"[^>]*>[\s\S]*?<\/nav>/)?.[0];
        assert.ok(navbar, 'Missing navbar: ' + page);
        for (const entry of ['users/', 'developers/'])
          assert.ok(navbar.includes('href="' + baseUrl + entry + '"'), 'Missing audience entry link: ' + page);

        const sidebars = [...html.matchAll(/<aside\b[^>]*class="[^"]*\btheme-doc-sidebar-container\b[^"]*"[^>]*>[\s\S]*?<\/aside>/g)];
        if (!route || route === 'search') {
          assert.equal(sidebars.length, 0, 'Shared page must not have a documentation sidebar: ' + page);
          continue;
        }
        const expected = audienceFor(route);
        assert.equal(sidebars.length, 1, 'Expected one sidebar: ' + page);
        const sidebar = sidebars[0][0];
        const markers = [...sidebar.matchAll(/data-docs-audience="([^"]+)"/g)].map(match => match[1]);
        assert.deepEqual(markers, [expected], 'Wrong sidebar: ' + page);
        for (const match of sidebar.matchAll(/href="([^"]+)"/g)) {
          const href = match[1];
          const linked = routeFromHref(href, baseUrl);
          if (linked === undefined) continue;
          assert.equal(audienceFor(linked), expected, 'Cross-audience sidebar link: ' + page + ' → ' + href);
        }
        // Previous/next links are part of the current audience's reading sequence too.
        for (const match of html.matchAll(/<a\b[^>]*>/g)) {
          const tag = match[0];
          if (!/\bclass="[^"]*\bpagination-nav__link\b/.test(tag)) continue;
          const href = /\bhref="([^"]+)"/.exec(tag)?.[1];
          assert.ok(href, 'Pagination link without href: ' + page);
          const linked = routeFromHref(href, baseUrl);
          assert.ok(linked !== undefined, 'Pagination link outside documentation: ' + page + ' → ' + href);
          assert.equal(audienceFor(linked), expected, 'Cross-audience pagination link: ' + page + ' → ' + href);
        }
        checked.add(route);
        counts[expected]++;
      }
      for (const route of [
        ...userRoutes,
        'developers', 'developers/multi-chat', 'extension/architecture',
        'extension/multiChat/sections/architecture', 'extension/orchestrator',
        'about', 'contributing',
      ]) assert.ok(checked.has(route), 'Missing public documentation route: ' + route);
      console.log('DOCS_AUDIENCE_NAVIGATION ' + JSON.stringify({ baseUrl, ...counts }));
    },
  };
}
