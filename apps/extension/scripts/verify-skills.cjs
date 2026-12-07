'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '../../..');
const pluginDir = path.join(root, '.ai-core/extension');
const read = (file) => fs.readFileSync(file, 'utf8');
const json = (file) => JSON.parse(read(file));
const claude = json(path.join(pluginDir, '.claude-plugin/plugin.json'));
const codex = json(path.join(pluginDir, '.codex-plugin/plugin.json'));
const manifest = json(path.join(root, 'apps/extension/manifest.json'));
assert.equal(claude.name, codex.name);
assert.equal(claude.version, manifest.version);
assert.equal(codex.version, manifest.version);
assert.equal(codex.skills, './skills/');
const claudeMarket = json(path.join(root, '.ai-core/.claude-plugin/marketplace.json'));
const codexMarket = json(path.join(root, '.agents/plugins/marketplace.json'));
assert.equal(claudeMarket.name, codexMarket.name);
assert.equal(claudeMarket.plugins.find((item) => item.name === claude.name)?.source, './extension');
assert.equal(
  codexMarket.plugins.find((item) => item.name === codex.name)?.source.path,
  './.ai-core/extension',
);

const skillsDir = path.join(pluginDir, 'skills');
const skills = fs
  .readdirSync(skillsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory());
assert.ok(skills.length > 0, 'No skills found');
for (const skill of skills) {
  const skillDir = path.join(skillsDir, skill.name);
  const content = read(path.join(skillDir, 'SKILL.md'));
  const frontmatter = content.match(/^---\n([\s\S]+?)\n---/);
  assert.ok(frontmatter, 'Missing frontmatter: ' + skill.name);
  assert.ok(frontmatter[1].split('\n').includes('name: ' + skill.name));
  assert.match(frontmatter[1], /^description: .+/m);
  const docs = [...content.matchAll(/`(docs\/[^\s`]+\.md)`/g)];
  assert.ok(docs.length, 'Missing project document: ' + skill.name);
  for (const [, file] of docs) assert.ok(fs.existsSync(path.join(root, file)), file);
  assert.ok(fs.existsSync(path.join(skillDir, 'references/checklist.md')), skill.name);
}
console.log('Verified local plugin metadata and ' + skills.length + ' skills.');
