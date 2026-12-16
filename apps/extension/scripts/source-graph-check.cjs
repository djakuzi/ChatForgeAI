'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { parse } = require('vue/compiler-sfc');
const { verifyDependency } = require('./source-boundaries.cjs');

const root = path.resolve(__dirname, '..');

function normalizeDependency(file, specifier) {
  if (specifier.startsWith('.')) {
    return path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
  }
  if (specifier.startsWith('/src/')) return specifier.slice(1);
  return specifier;
}

function scriptDependencies(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  assert.equal(source.parseDiagnostics.length, 0, 'Invalid TypeScript source: ' + file);
  const dependencies = new Set();
  function add(node) {
    if (node && ts.isStringLiteralLike(node)) dependencies.add(node.text);
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      add(node.moduleSpecifier);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      add(node.argument.literal);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      add(node.moduleReference.expression);
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
    ) {
      add(node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  for (const reference of source.referencedFiles) {
    const name = reference.fileName;
    dependencies.add(name.startsWith('.') || name.startsWith('/') ? name : './' + name);
  }
  for (const reference of source.typeReferenceDirectives) dependencies.add(reference.fileName);
  return dependencies;
}

function sourceDependencies(file, text) {
  if (!file.endsWith('.vue')) return scriptDependencies(file, text);
  const { descriptor, errors } = parse(text, { filename: file });
  assert.equal(errors.length, 0, 'Invalid Vue source: ' + file);
  const dependencies = new Set();
  for (const block of [descriptor.script, descriptor.scriptSetup]) {
    if (!block) continue;
    if (block.src) dependencies.add(block.src);
    for (const dependency of scriptDependencies(file, block.content)) {
      dependencies.add(dependency);
    }
  }
  return dependencies;
}

function verifySourceText(file, text) {
  for (const dependency of sourceDependencies(file, text)) {
    verifyDependency(file, normalizeDependency(file, dependency));
  }
}

function verifySourceGraph(directory = path.join(root, 'src')) {
  let count = 0;
  function walk(folder) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.isFile() && /\.(?:ts|vue)$/.test(entry.name)) {
        const name = 'src/' + path.relative(directory, file).split(path.sep).join('/');
        verifySourceText(name, fs.readFileSync(file, 'utf8'));
        count++;
      }
    }
  }
  walk(directory);
  return count;
}

if (require.main === module) {
  console.log('SOURCE_GRAPH ' + JSON.stringify({ files: verifySourceGraph() }));
}

module.exports = { sourceDependencies, verifySourceText, verifySourceGraph };
