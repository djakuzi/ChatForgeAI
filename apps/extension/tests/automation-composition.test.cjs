'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const settingsSource = fs.readFileSync('dist/settings.js', 'utf8');
const contentSource = fs.readFileSync('dist/content.js', 'utf8');
const clone = (value) => JSON.parse(JSON.stringify(value));

function fixture() {
  let time = 100000;
  let id = 0;
  let state = 'complete';
  let key = 'first';
  let clicks = 0;
  let revision = 1;
  let holdAdmission = false;
  let replyAdmission;
  const timers = new Map();
  const messages = [];
  const commands = [];
  const ports = [];
  const storage = [];
  const windowListeners = new Map();

  function node(overrides = {}) {
    return {
      isConnected: true,
      getClientRects: () => [1],
      closest: () => null,
      getAttribute: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      matches: () => false,
      innerText: '',
      textContent: '',
      ...overrides,
    };
  }
  const editor = node({
    focus: () => {
      page.activeElement = editor;
    },
  });
  const button = node({
    matches: (selector) => selector === ':enabled',
    click: () => clicks++,
  });
  const body = node({ innerText: 'answer' });
  const turn = node({
    getAttribute: (name) =>
      name === 'data-turn-key' ? key : name === 'data-talvt-turn-state' ? state : null,
    querySelectorAll: (selector) => (selector.includes('data-final-response') ? [body] : []),
  });
  const thread = node({
    getAttribute: () => 'chat',
    querySelectorAll: (selector) => (selector === '[data-turn-key]' ? [turn] : []),
  });
  const map = node({ getAttribute: () => 'chat' });
  const form = node({
    closest: (selector) => (selector === '[data-map-composer-conversation]' ? map : null),
    querySelectorAll: (selector) => {
      if (selector.includes('data-composer-markdown')) return [editor];
      if (selector === 'button[type="submit"]') return [button];
      return [];
    },
  });
  const page = {
    activeElement: null,
    documentElement: {},
    querySelector: () => null,
    querySelectorAll: (selector) => {
      if (selector === 'form[data-chatgpt-composer]') return [form];
      if (selector === '[data-chatgpt-conversation-selection-target]') return [thread];
      return [];
    },
    addEventListener: () => {},
    createRange: () => ({ selectNodeContents: () => {}, collapse: () => {} }),
    execCommand: (command, _unused, value) => {
      editor.textContent = editor.innerText = command === 'delete' ? '' : value;
      return true;
    },
  };
  const pageWindow = {
    navigator: { onLine: true },
    getSelection: () => ({ removeAllRanges: () => {}, addRange: () => {} }),
    addEventListener: (name, callback) => windowListeners.set(name, callback),
  };
  const location = { hostname: 'chatgpt.com', pathname: '/c/chat' };
  const sandbox = vm.createContext({
    Date: class extends Date {
      static now() {
        return time;
      }
    },
    crypto: { randomUUID: () => 'id-' + ++id },
    console,
    location,
    document: page,
    window: pageWindow,
    getComputedStyle: () => ({ visibility: 'visible' }),
    AbortController,
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    queueMicrotask,
    setTimeout: (callback, delay) => {
      const handle = ++id;
      timers.set(handle, { callback, due: time + delay });
      return handle;
    },
    clearTimeout: (handle) => timers.delete(handle),
    chrome: {
      runtime: {
        id: 'extension',
        getURL: (file) => 'extension://' + file,
        getManifest: () => ({}),
        onMessage: { addListener: (callback) => commands.push(callback) },
        onConnect: { addListener: (callback) => ports.push(callback) },
        sendMessage: async (message) => {
          messages.push(clone(message));
          if (message.type !== 'PRIVACY_ADMISSION') return { ok: true };
          if (holdAdmission) {
            holdAdmission = false;
            return new Promise((resolve) => (replyAdmission = resolve));
          }
          return { ok: true, revision };
        },
      },
      storage: { onChanged: { addListener: (callback) => storage.push(callback) } },
    },
  });
  vm.runInContext(settingsSource, sandbox);
  vm.runInContext(contentSource, sandbox);
  const settle = async () => {
    for (let i = 0; i < 30; i++) await Promise.resolve();
  };
  const command = (type, extra = {}) =>
    new Promise((resolve) => {
      commands[0]({ type, ...extra }, { id: 'extension', url: 'extension://popup.html' }, resolve);
    });
  const observe = () => windowListeners.get('online')?.();
  const advance = async (ms) => {
    time += ms;
    for (const [handle, timer] of [...timers]) {
      if (timer.due <= time && timers.delete(handle)) timer.callback();
    }
    await settle();
  };
  return {
    command,
    messages,
    commands,
    ports,
    storage,
    editor,
    clicks: () => clicks,
    observe,
    advance,
    settle,
    setTurn: (value, turnKey = key) => {
      state = value;
      key = turnKey;
      observe();
    },
    reinject: () => {
      vm.runInContext(settingsSource, sandbox);
      vm.runInContext(contentSource, sandbox);
    },
    changeRoute: () => {
      location.pathname = '/c/other';
      observe();
    },
    revoke: () => {
      revision++;
      storage[0]({ privacyConsent: {} }, 'local');
    },
    holdAdmission: () => (holdAdmission = true),
    finishAdmission: () => replyAdmission({ ok: true, revision }),
  };
}

test('built content registers once and keeps status and lease across pause/resume', async () => {
  const f = fixture();
  f.reinject();
  assert.equal(f.commands.length, 1);
  assert.equal(f.ports.length, 1);
  assert.equal(f.storage.length, 1);
  const stopped = await f.command('STATUS');
  assert.equal(stopped.mode, 'stopped');
  const running = await f.command('START', { settings: {} });
  assert.equal(running.mode, 'running');
  const lock = f.messages.find((message) => message.type === 'LOCK_ACQUIRE');
  assert.equal(lock.key, 'chat:chat');
  assert.equal((await f.command('LEASE_PING', { token: lock.token })).alive, true);
  assert.equal((await f.command('PAUSE')).mode, 'paused');
  assert.equal((await f.command('RESUME')).mode, 'running');
  assert.equal((await f.command('STOP')).mode, 'stopped');
  await f.settle();
  assert.equal((await f.command('LEASE_PING', { token: lock.token })).alive, false);
  assert.ok(f.messages.some((message) => message.type === 'LOCK_RELEASE'));
});

test('composed generation and submission count only an observed confirmed send', async () => {
  const f = fixture();
  assert.equal((await f.command('START', { settings: {} })).mode, 'running');
  f.setTurn('in_progress');
  f.setTurn('complete');
  await f.advance(3000);
  assert.equal(f.clicks(), 1);
  assert.equal((await f.command('STATUS')).iterations, 0);
  f.observe();
  assert.equal(f.clicks(), 1);
  f.editor.textContent = f.editor.innerText = '';
  f.setTurn('in_progress', 'second');
  assert.equal((await f.command('STATUS')).iterations, 1);
  assert.equal(f.clicks(), 1);
  await f.command('STOP');
});

test('consent revocation during effect admission prevents a late click and report', async () => {
  const f = fixture();
  await f.command('START', { settings: {} });
  f.setTurn('in_progress');
  f.setTurn('complete');
  f.holdAdmission();
  await f.advance(3000);
  assert.equal(f.clicks(), 0);
  f.revoke();
  const reports = f.messages.filter((message) => message.type === 'SESSION_REPORT').length;
  f.finishAdmission();
  await f.settle();
  assert.equal(f.clicks(), 0);
  assert.equal((await f.command('STATUS')).rejected, true);
  assert.equal(f.messages.filter((message) => message.type === 'SESSION_REPORT').length, reports);
});

test('unrelated route change stops the composed runtime without moving the lease', async () => {
  const f = fixture();
  await f.command('START', { settings: {} });
  f.changeRoute();
  const status = await f.command('STATUS');
  assert.equal(status.mode, 'stopped');
  assert.equal(status.stopCode, 'navigation');
  assert.equal(
    f.messages.some((message) => message.type === 'LOCK_MOVE'),
    false,
  );
  assert.ok(f.messages.some((message) => message.type === 'LOCK_RELEASE'));
});
