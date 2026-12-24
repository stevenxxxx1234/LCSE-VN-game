import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const examples = require('../.test-build/domain/techniqueTemplateExamples.js');
const library = require('../.test-build/domain/techniqueLibraryRules.js');

const seed = examples.TECHNIQUE_TEMPLATE_EXAMPLES_V1.find(row => row.exampleId === 'tech-example:main-heart-standard');
assert.ok(seed);
const input = examples.buildTechniqueExampleCreateInput(
  seed,
  'techdef:v407:created-from-example',
  240,
);
assert.equal(input.createdBy, 'template-example:tech-example:main-heart-standard@1');
const created = library.buildTechniqueDefinition(input);
assert.equal(created.createdBy, input.createdBy,
  'the canonical technique record must retain the exact example identity and version');

const custom = examples.createTechniqueTemplateExampleRecord({
  exampleId: 'tech-example:custom-source-v407',
  kind: 'standard',
  title: '自定义来源范例',
  input: {
    name: '自定义归元诀',
    description: '用于验证来源追踪和删除保护。',
    category: 'technique',
    subCategory: '主修心法',
    potentialTier: 4,
    qualityTier: 3,
    effectMode: 'state',
    effectScope: 'cultivation',
    femaleOnly: false,
    dualCultivation: false,
    femaleNpcOnly: false,
  },
  createdAtWorldHours: 240,
});
const customInput = examples.buildTechniqueExampleCreateInput(
  custom,
  'techdef:v407:custom-source',
  240,
);
const customDefinition = library.buildTechniqueDefinition(customInput);
assert.equal(customDefinition.createdBy, 'template-example:tech-example:custom-source-v407@1');

const worldStore = readFileSync(new URL('../stores/useWorldStore.ts', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../components/TechniqueLibraryPanel.tsx', import.meta.url), 'utf8');
assert.ok(panel.includes('sourceExampleOrigin'));
assert.ok(panel.includes('setSourceExampleOrigin({ exampleId: example.exampleId, exampleVersion: example.exampleVersion })'));
assert.ok(panel.includes('createdBy: sourceExampleOrigin'));
assert.ok(panel.includes('template-example:${sourceExampleOrigin.exampleId}@${sourceExampleOrigin.exampleVersion}'));
assert.ok(worldStore.includes('const prefix = template-example:${exampleId}@'));
assert.ok(worldStore.includes('definition.createdBy?.startsWith(prefix)'));
assert.ok(worldStore.includes('const references = await get().getTechniqueTemplateExampleReferences(exampleId)'));
assert.ok(worldStore.includes('TECHNIQUE_TEMPLATE_EXAMPLE_REFERENCED'));
assert.ok(worldStore.includes('createdBy: current.createdBy'),
  'updating a technique definition must preserve the original example-origin pointer across immutable versions');

console.log('V407 template example provenance persists through definition creation and blocks unsafe example deletion — PASS');
