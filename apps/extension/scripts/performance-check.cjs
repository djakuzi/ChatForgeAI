'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

async function measurePerformance(client, evaluate, source, name) {
  await client.send('Page.navigate', { url: 'about:blank' });
  // Compare each revision using its own source layout.
  const current = path.join(source, 'core/integrations/chatgpt');
  const integration = fs.existsSync(current) ? current : path.join(source, 'integrations/chatgpt');
  function readIntegration(name) {
    const ts = path.join(integration, name + '.ts');
    if (!fs.existsSync(ts)) return fs.readFileSync(path.join(integration, name + '.js'), 'utf8');
    // Use the reader belonging to the measured revision, not the current checkout.
    const root = path.resolve(source, '..');
    const { readRuntimeSource } = require(path.join(root, 'scripts/runtime-source.cjs'));
    return readRuntimeSource(path.relative(root, ts).split(path.sep).join('/'));
  }
  const adapter = readIntegration('adapter');
  const observer = readIntegration('observer');
  const setup = [
    'document.body.replaceChildren();',
    "const thread = document.createElement('main');",
    "thread.setAttribute('data-chatgpt-conversation-selection-target', 'abc');",
    'const fragment = document.createDocumentFragment();',
    'for (let index = 0; index < 1000; index++) {',
    "  const turn = document.createElement('article');",
    "  turn.setAttribute('data-turn-key', String(index));",
    "  turn.setAttribute('data-talvt-turn-state', 'complete');",
    "  turn.textContent = 'Synthetic conversation turn ' + index;",
    '  fragment.append(turn);',
    '}',
    'thread.append(fragment); document.body.append(thread);',
    "const location = { pathname: '/c/abc' };",
    adapter,
    observer,
    'globalThis.benchmarkAdapter = createChatGptAdapter({ localThreads: new Map() });',
    'globalThis.benchmarkObserve = observeChatGptPage;',
    'true;',
  ].join('\n');
  await evaluate(client, '(function () { ' + setup + ' })()');
  await client.send('HeapProfiler.collectGarbage');
  const before = await client.send('Runtime.getHeapUsage');
  const result = await evaluate(
    client,
    `(async () => {
      const original = Element.prototype.getClientRects;
      let visibilityChecks = 0;
      Element.prototype.getClientRects = function () {
        visibilityChecks++;
        return original.call(this);
      };
      const start = performance.now();
      for (let index = 0; index < 30; index++) {
        if (benchmarkAdapter.context().key !== '999') throw Error('Wrong latest turn');
      }
      const elapsedMs = performance.now() - start;
      Element.prototype.getClientRects = original;
      let mutationInspections = 0;
      const stop = benchmarkObserve({ refresh: () => mutationInspections++ });
      const node = document.querySelector('article:last-child');
      for (let index = 0; index < 100; index++) {
        node.firstChild.data = String(index);
        await Promise.resolve();
      }
      await new Promise(resolve => setTimeout(resolve, 180));
      stop();
      const stoppedCount = mutationInspections;
      for (let index = 0; index < 100; index++) {
        const dispose = benchmarkObserve({ refresh: () => {} });
        dispose();
      }
      node.firstChild.data = 'after stop';
      await new Promise(resolve => setTimeout(resolve, 100));
      if (mutationInspections !== stoppedCount) throw Error('Observer survived stop');
      return { visibilityChecks, elapsedMs, mutationInspections };
    })()`,
  );
  await client.send('HeapProfiler.collectGarbage');
  const after = await client.send('Runtime.getHeapUsage');
  const report = {
    name,
    turns: 1000,
    contextReads: 30,
    deliveredMutations: 100,
    observerCycles: 100,
    ...result,
    heapBeforeBytes: before.usedSize,
    heapAfterBytes: after.usedSize,
    heapDeltaBytes: after.usedSize - before.usedSize,
  };
  assert.ok(report.visibilityChecks > 0);
  assert.ok(report.mutationInspections > 0);
  console.log('PERFORMANCE ' + JSON.stringify(report));
  return report;
}

module.exports = { measurePerformance };
