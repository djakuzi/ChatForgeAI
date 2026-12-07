const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function fixture(key, requestUpdateCheck) {
  const nodes = new Map();
  const document = {
    querySelector(selector) {
      if (!nodes.has(selector)) {
        nodes.set(selector, {
          disabled: true,
          textContent: '',
          addEventListener(_name, listener) {
            this.click = listener;
          },
        });
      }
      return nodes.get(selector);
    },
  };
  vm.runInNewContext(fs.readFileSync('src/app/options/updates.js', 'utf8'), {
    document,
    chrome: { runtime: { getManifest: () => ({ version: '2.1.0', key }), requestUpdateCheck } },
  });
  return nodes;
}

test('unpacked distribution does not claim native updates', () => {
  const nodes = fixture(undefined, async () => assert.fail('Unexpected update request'));
  assert.equal(nodes.get('#check-updates').disabled, true);
});

test('native checks report available, unavailable and throttled without reloading', async () => {
  for (const [status, message] of [
    ['update_available', /Обновление найдено/],
    ['no_update', /не обнаружил/],
    ['throttled', /ограничил частоту/],
  ]) {
    const nodes = fixture('public-key', async () => ({ status }));
    await nodes.get('#check-updates').click();
    assert.match(nodes.get('#update-status').textContent, message);
    assert.equal(nodes.get('#check-updates').disabled, false);
  }
});

test('native check errors restore the control', async () => {
  const nodes = fixture('public-key', async () => {
    throw Error('unavailable');
  });
  await nodes.get('#check-updates').click();
  assert.match(nodes.get('#update-status').textContent, /недоступна/);
  assert.equal(nodes.get('#check-updates').disabled, false);
});
