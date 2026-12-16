'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  sourceDependencies,
  verifySourceText,
  verifySourceGraph,
} = require('../scripts/source-graph-check.cjs');

test('source graph checks all TypeScript and Vue sources, including declarations', () => {
  assert.ok(verifySourceGraph() > 0);
});

test('Core cannot reference App or UI through erased TypeScript imports', () => {
  const file = 'src/core/example.type.ts';
  for (const source of [
    "import type { Model } from '../app/domain/model';",
    "export type { Model } from '../app/domain/model';",
    "type Model = import('../app/domain/model').Model;",
    "type Model = typeof import('../app/domain/model').model;",
    '/// <reference path="../app/domain/model.ts" />',
    "import { type Model } from '../app/domain/model';",
  ]) {
    assert.throws(() => verifySourceText(file, source), /Core must not depend on App/);
  }
  for (const source of [
    "import type { Ref } from 'vue';",
    "export type { Store } from 'pinia';",
    '/// <reference types="vue" />',
    "type Ref = import('@vue/reactivity').Ref;",
  ]) {
    assert.throws(() => verifySourceText(file, source), /Core must not depend on UI libraries/);
  }
});

test('source graph checks page and entrypoint boundaries for type-only dependencies', () => {
  assert.throws(
    () =>
      verifySourceText(
        'src/app/domain/model.type.ts',
        "export type { Page } from '../view/popup/view';",
      ),
    /Page dependency outside its view/,
  );
  assert.throws(
    () =>
      verifySourceText(
        'src/app/view/dashboard/model.type.ts',
        "type Page = import('../popup/view').Page;",
      ),
    /Page dependency outside its view/,
  );
  assert.throws(
    () => verifySourceText('src/app/shared/model.ts', "import '../../entrypoints/popup';"),
    /App must not depend on entrypoints/,
  );
});

test('Vue normal and setup scripts both participate in source boundaries', () => {
  const file = 'src/app/view/dashboard/ui/Example.vue';
  for (const script of ['script lang="ts"', 'script setup lang="ts"']) {
    const source =
      '<' +
      script +
      '>import type { Popup } from "../../popup/view";</script><template><div /></template>';
    assert.throws(() => verifySourceText(file, source), /Page dependency outside its view/);
  }
  assert.throws(
    () => verifySourceText(file, '<script src="../../popup/view.ts"></script>'),
    /Page dependency outside its view/,
  );
});

test('source graph accepts local contracts and ignores comments and strings', () => {
  const file = 'src/core/example.type.ts';
  const text = [
    "// import type { Model } from '../app/domain/model';",
    'const example = "import from vue";',
    "import type { Model } from './model';",
    "export type { Tool } from './tool';",
    "type Module = typeof import('./tool');",
  ].join('\n');
  assert.deepEqual([...sourceDependencies(file, text)], ['./model', './tool']);
  assert.doesNotThrow(() => verifySourceText(file, text));
  assert.doesNotThrow(() =>
    verifySourceText(
      'src/app/view/popup/view.ts',
      "import type { Model } from '../../domain/model';",
    ),
  );
});

test('Core tools and integrations expose one public module entrypoint', () => {
  const file = 'src/app/domain/example.ts';
  for (const source of [
    "import type { Port } from '../../core/platform/tool/messaging/type';",
    "import { createChatGptAdapter } from '../../core/integrations/chatgpt/adapter';",
    "export type { Request } from '../../core/integrations/github/type';",
  ]) {
    assert.throws(() => verifySourceText(file, source), /Use the public Core API/);
  }
  for (const source of [
    "import type { RuntimePort } from '../../core/platform/tool/messaging';",
    "import { ToolMessaging } from '../../core/platform/tool/messaging/index';",
    "import type { ChatRoute } from '../../core/integrations/chatgpt/index.ts';",
  ]) {
    assert.doesNotThrow(() => verifySourceText(file, source));
  }
  assert.doesNotThrow(() =>
    verifySourceText(
      'src/core/platform/tool/messaging/index.ts',
      "import type { Port } from './type';",
    ),
  );
});
