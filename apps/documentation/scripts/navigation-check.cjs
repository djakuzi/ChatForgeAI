'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const puppeteer = require('puppeteer');

const branch = process.argv[2];
assert.ok(['main', 'development'].includes(branch));
const base = '/ChatForgeAI/docs/' + (branch === 'development' ? 'development/' : '');
const root = path.resolve(__dirname, '../build');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (!pathname.startsWith(base)) throw Error('Outside fixture base URL');
    const file = path.resolve(root, pathname.slice(base.length));
    if (file !== root && !file.startsWith(root + path.sep)) throw Error('Outside build');
    const target = (await fs.stat(file)).isDirectory() ? path.join(file, 'index.html') : file;
    const content = await fs.readFile(target);
    res.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream' });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

async function run() {
  let browser;
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const go = route => page.goto(origin + base + route, { waitUntil: 'networkidle0' });
    const selector = (scope, route) => scope + ' a[href="' + base + route + '"]';
    const waitRoute = route => page.waitForFunction(
      pathname => location.pathname === pathname, {}, base + route,
    );
    async function audience(expected, scope = '.theme-doc-sidebar-container') {
      await page.waitForFunction((container, value) => {
        const node = document.querySelector(container);
        if (!node) return false;
        const markers = [...node.querySelectorAll('[data-docs-audience]')];
        return markers.length === 1 && markers[0].dataset.docsAudience === value;
      }, {}, scope, expected);
    }
    const nav = '.navbar';
    const sidebar = '.theme-doc-sidebar-container';
    await go('');
    // The navbar and favicon share one local, theme-independent asset.
    const logoPath = base + 'img/logo.svg';
    for (const theme of ['light', 'dark']) {
      await page.evaluate(mode => { document.documentElement.dataset.theme = mode; }, theme);
      await page.waitForFunction(expected => {
        const image = document.querySelector('.navbar__logo img');
        return image?.complete && image.naturalWidth > 0 &&
          new URL(image.src).pathname === expected;
      }, {}, logoPath);
    }
    const favicon = await page.evaluate(expected => {
      const links = [...document.querySelectorAll('link[rel="icon"]')];
      return links.some(link => new URL(link.href).pathname === expected);
    }, logoPath);
    assert.ok(favicon, 'Missing canonical favicon');
    assert.equal((await page.evaluate(async url => (await fetch(url)).status, logoPath)), 200);
    await page.waitForSelector(selector(nav, 'users/'), { visible: true });
    assert.equal(await page.$(sidebar), null);
    await page.click(selector(nav, 'users/'));
    await waitRoute('users/');
    await audience('users');
    await page.click(selector(nav, 'developers/'));
    await waitRoute('developers/');
    await audience('developers');
    await page.click(selector(nav, 'users/'));
    await waitRoute('users/');
    await audience('users');
    // Group headings are noninteractive and never replace document links.
    for (const [route, groups] of [
      ['users/', ['Введение', 'Функциональность', 'Информация']],
      ['developers/', ['Введение', 'Расширение', 'Проект']],
    ]) {
      await go(route);
      for (const theme of ['light', 'dark']) {
        const layout = await page.evaluate((scope, mode) => {
          const root = document.documentElement;
          const previous = root.dataset.theme;
          root.dataset.theme = mode;
          const menu = document.querySelector(scope + ' .menu');
          const result = {
            groups: [...menu.querySelectorAll('.auto-continue-sidebar-group')].map(node => node.textContent),
            hierarchy: [...menu.querySelectorAll('.auto-continue-sidebar-group')].map(node => {
              const style = getComputedStyle(node);
              const divider = getComputedStyle(node, '::after');
              return {
                weight: Number(style.fontWeight),
                size: parseFloat(style.fontSize),
                color: style.color,
                divider: divider.height,
              };
            }),
            linkWeight: Number(getComputedStyle(menu.querySelector('.menu__link')).fontWeight),
            linkColor: getComputedStyle(menu.querySelector('.menu__link:not(.menu__link--active)')).color,
            active: menu.querySelector('.menu__link[aria-current="page"]')?.textContent,
            overflow: menu.scrollWidth - menu.clientWidth,
          };
          if (previous === undefined) delete root.dataset.theme;
          else root.dataset.theme = previous;
          return result;
        }, sidebar, theme);
        assert.deepEqual(layout.groups, groups);
        for (const heading of layout.hierarchy) {
          assert.ok(heading.weight > layout.linkWeight, 'Group heading must be visually stronger');
          assert.ok(heading.size >= 12, 'Group heading is too small');
          assert.notEqual(heading.color, layout.linkColor, 'Group heading needs distinct contrast');
          assert.equal(heading.divider, '1px');
        }
        assert.ok(layout.active, 'Missing active sidebar link');
        assert.ok(layout.overflow <= 1, 'Sidebar overflows horizontally');
      }
    }
    await go('legal/privacy-policy/');
    await audience('users');
    await go('extension/architecture/');
    await audience('developers');
    // Architecture groups are linked overviews, not duplicate documents or disk folders.
    for (const [label, overview, children] of [
      ['Автоматизация', 'automation', ['smartTask', 'automationRecovery']],
      ['Платформа', 'platform', ['platformTools', 'privacyAdmission', 'protectedStorage']],
    ]) {
      const route = id => 'extension/architecture/sections/' + id + '/';
      await go(route(children[0]));
      await audience('developers');
      const group = await page.evaluate((scope, parentHref, childHrefs) => {
        const menu = document.querySelector(scope + ' .menu');
        const links = [...menu.querySelectorAll('a[href]')];
        const parents = links.filter(a => a.getAttribute('href') === parentHref);
        const item = parents[0]?.closest('li');
        return {
          count: parents.length,
          label: parents[0]?.textContent.trim(),
          children: item ? [...item.querySelectorAll('a[href]')]
            .map(a => a.getAttribute('href')).filter(href => childHrefs.includes(href)) : [],
          counts: childHrefs.map(href => links.filter(a => a.getAttribute('href') === href).length),
          active: menu.querySelector('a[aria-current="page"]')?.getAttribute('href'),
        };
      }, sidebar, base + route(overview), children.map(id => base + route(id)));
      assert.equal(group.count, 1, 'Duplicate or missing overview: ' + overview);
      assert.equal(group.label, label);
      assert.deepEqual(group.children, children.map(id => base + route(id)));
      assert.deepEqual(group.counts, children.map(() => 1));
      assert.equal(group.active, base + route(children[0]));
      await page.click(selector(sidebar, route(overview)));
      await waitRoute(route(overview));
      await audience('developers');
    }
    await go('extension/multiChat/sections/dashboard/');
    await audience('users');
    await go('extension/multiChat/sections/architecture/');
    await audience('developers');

    // Search is shared intentionally. Selecting a result must adopt its audience.
    await page.click('.auto-continue-search-trigger');
    await page.waitForSelector('dialog[open] .navbar__search-input', { visible: true });
    await page.type('dialog[open] .navbar__search-input', 'Политика конфиденциальности');
    // The local search plugin uses autocomplete suggestions, not document anchors.
    const suggestions = 'dialog[open] [class*="suggestion_"]';
    const title = 'политика конфиденциальности';
    try {
      await page.waitForFunction((selector, expected) =>
        [...document.querySelectorAll(selector)].some(node =>
          node.getBoundingClientRect().height > 0 &&
          node.textContent.toLowerCase().replace(/\s+/g, ' ').includes(expected),
        ), { timeout: 20000 }, suggestions, title);
      const result = await page.evaluateHandle((selector, expected) =>
        [...document.querySelectorAll(selector)].find(node =>
          node.getBoundingClientRect().height > 0 &&
          node.textContent.toLowerCase().replace(/\s+/g, ' ').includes(expected),
        ), suggestions, title);
      await result.asElement().click();
      await result.dispose();
    } catch (error) {
      console.error('DOCS_SEARCH_DIAGNOSTIC', await page.evaluate(() => ({
        text: document.querySelector('dialog[open]')?.innerText.slice(0, 2000),
        classes: [...new Set([...document.querySelectorAll('dialog[open] [class]')]
          .map(node => node.className).filter(value => typeof value === 'string'))].slice(0, 60),
        input: document.querySelector('dialog[open] input')?.value,
      })), errors);
      throw error;
    }
    await waitRoute('legal/privacy-policy/');
    await audience('users');
    await page.waitForFunction(() => !document.querySelector('dialog[open]'));

    console.log('DOCS_BROWSER_DESKTOP_SEARCH ' + branch + ' passed');

    // Wait for the actual hit target, not merely a visible element in a sliding panel.
    // The Docusaurus primary menu can be mounted but translated outside the viewport.
    async function clickMobile(selector) {
      try {
        await page.waitForFunction(value => {
          return [...document.querySelectorAll(value)].some(node => {
            const rect = node.getBoundingClientRect();
            const x = rect.left + rect.width / 2;
            const y = rect.top + rect.height / 2;
            if (!rect.width || !rect.height || x < 0 || y < 0 ||
                x >= innerWidth || y >= innerHeight) return false;
            const hit = document.elementFromPoint(x, y);
            return hit && node.contains(hit);
          });
        }, { timeout: 10000 }, selector);
        const point = await page.evaluate(value => {
          for (const node of document.querySelectorAll(value)) {
            const rect = node.getBoundingClientRect();
            const x = rect.left + rect.width / 2;
            const y = rect.top + rect.height / 2;
            if (!rect.width || !rect.height || x < 0 || y < 0 ||
                x >= innerWidth || y >= innerHeight) continue;
            const hit = document.elementFromPoint(x, y);
            if (hit && node.contains(hit)) return { x, y };
          }
          return null;
        }, selector);
        assert.ok(point, 'Mobile target disappeared: ' + selector);
        await page.mouse.click(point.x, point.y);
      } catch (error) {
        console.error('DOCS_MOBILE_DIAGNOSTIC', selector, await page.evaluate(value => ({
          pathname: location.pathname,
          navbarClass: document.querySelector('.navbar')?.className,
          panelClass: document.querySelector('.navbar-sidebar__items')?.className,
          targets: [...document.querySelectorAll(value)].map(node => {
            const rect = node.getBoundingClientRect();
            return { text: node.textContent, x: rect.x, y: rect.y, width: rect.width, height: rect.height };
          }),
        }), selector));
        throw error;
      }
    }

    // Docusaurus mobile secondary menu is the current documentation sidebar.
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await go('users/');
    await clickMobile('.navbar__toggle');
    const mobile = '.navbar-sidebar';
    await audience('users', mobile);
    const back = mobile + ' .navbar-sidebar__back';
    await clickMobile(back);
    await clickMobile(selector(mobile, 'developers/'));
    await waitRoute('developers/');
    await clickMobile('.navbar__toggle');
    await audience('developers', mobile);
    await clickMobile(back);
    await clickMobile(selector(mobile, 'users/'));
    await waitRoute('users/');
    await clickMobile('.navbar__toggle');
    await audience('users', mobile);
    assert.deepEqual(errors, [], 'Browser runtime errors');
    console.log('DOCS_BROWSER_NAVIGATION ' + JSON.stringify({
      branch, desktop: true, directLinks: true, architectureGroups: true, search: true, mobile: true,
    }));
  } finally {
    if (browser) await browser.close();
    if (server.listening) await new Promise(resolve => server.close(resolve));
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
