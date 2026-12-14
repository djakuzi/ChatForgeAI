'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

// Build the actual module graph of the measured revision. Historical JS baselines
// remain independent of the current TypeScript source layout.
function benchmarkSource(source) {
  const current = path.join(source, 'core/integrations/chatgpt');
  const integration = fs.existsSync(current) ? current : path.join(source, 'integrations/chatgpt');
  const initialize = [
    'globalThis.benchmarkAdapter = createChatGptAdapter({ localThreads: new Map() });',
    'globalThis.benchmarkObserve = observeChatGptPage;',
  ].join('\n');
  if (!fs.existsSync(path.join(integration, 'adapter.ts'))) {
    return [
      fs.readFileSync(path.join(integration, 'adapter.js'), 'utf8'),
      fs.readFileSync(path.join(integration, 'observer.js'), 'utf8'),
      initialize,
    ].join('\n');
  }
  const { buildSync } = require('esbuild');
  const result = buildSync({
    stdin: {
      contents: [
        "import { createChatGptAdapter } from './adapter';",
        "import { observeChatGptPage } from './observer';",
        initialize,
      ].join('\n'),
      resolveDir: integration,
      sourcefile: 'performance-fixture.ts',
      loader: 'ts',
    },
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    define: { __CHATFORGE_MODULE_BUILD__: 'true' },
    write: false,
    metafile: true,
    logLevel: 'silent',
  });
  assert.equal(result.outputFiles.length, 1);
  assert.deepEqual(Object.values(result.metafile.outputs)[0].imports, []);
  return result.outputFiles[0].text;
}

async function measurePerformance(client, evaluate, source, name) {
  await client.send('Page.navigate', { url: 'about:blank' });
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
    benchmarkSource(source),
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

module.exports = { measurePerformance, benchmarkSource };
