'use strict';

const assert = require('node:assert/strict');

function viewPage(file) {
  return /^src\/app\/view\/([^/]+)(?:\/|$)/.exec(file)?.[1];
}

function verifyDependency(file, dependency) {
  const module = /^(src\/core\/(?:platform\/tool|integrations)\/[^/]+)\/(.+)$/.exec(dependency);
  if (module && !file.startsWith(module[1] + '/')) {
    assert.ok(
      /^index(?:\.ts)?$/.test(module[2]),
      'Use the public Core API: ' + file + ' -> ' + dependency,
    );
  }
  if (file.startsWith('src/app/')) {
    assert.ok(
      !/^src\/entrypoints(?:\/|$)/.test(dependency),
      'App must not depend on entrypoints: ' + file,
    );
    const page = viewPage(dependency);
    if (page) {
      assert.equal(viewPage(file), page, 'Page dependency outside its view: ' + file);
    }
  }
  if (file.startsWith('src/core/')) {
    assert.ok(
      !/^src\/(?:app|entrypoints)(?:\/|$)/.test(dependency),
      'Core must not depend on App: ' + file,
    );
    assert.ok(
      !/^(?:node_modules\/)?(?:vue(?:\/|$)|@vue\/|pinia(?:\/|$))/.test(dependency),
      'Core must not depend on UI libraries: ' + file,
    );
  }
}

module.exports = { verifyDependency };
