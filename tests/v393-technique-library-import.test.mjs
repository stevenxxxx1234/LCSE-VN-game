import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const importer = require('../.test-build/domain/techniqueLibraryImportRules.js');
const library = require('../.test-build/domain/techniqueLibraryRules.js');

const sample = [
  {
    name: '清心归元诀',
    description: '循序调息，提升自身修为。',
    category: 'technique',
    subCategory: '主修心法',
    potentialTier: 7,
    qualityTier: 4,
  },
  {
    definitionId: 'techdef:batch-import-movement',
    name: '轻云步',
    description: '身法轻盈，提升移动与闪避。',
    category: 'technique',
    subCategory: '身法',
    potentialTier: 3,
    qualityTier: 2,
    femaleOnly: true,
  },
];

const parsed = importer.parseTechniqueDefinitionBatchJson(JSON.stringify(sample), {
  nowWorldHours: 120,
  source: 'manual',
});
assert.equal(parsed.length, 2);
assert.equal(parsed[0].createdAtWorldHours, 120);
assert.equal(parsed[0].updatedAtWorldHours, 120);
assert.equal(parsed[0].source, 'manual');
assert.equal(parsed[0].definitionId, undefined);
assert.equal(parsed[1].definitionId, 'techdef:batch-import-movement');
assert.equal(parsed[1].femaleOnly, true);
const built = library.buildTechniqueDefinitionBatch(parsed.map((row, index) => ({
  ...row,
  definitionId: row.definitionId || `techdef:batch-import-generated-${index}`,
})));
assert.equal(built.length, 2);
assert.equal(built[0].potentialTier, 7);
assert.equal(built[0].effectProfile.cultivationGrowthBonusBps > 0, true);
assert.equal(built[1].femaleOnly, true);
assert.equal(built[1].dualCultivation, false,
  'female-only remains separate from dual-cultivation');

assert.throws(() => importer.parseTechniqueDefinitionBatchJson('', {
  nowWorldHours: 0, source: 'manual',
}), /TECHNIQUE_LIBRARY_IMPORT_JSON_EMPTY/);
assert.throws(() => importer.parseTechniqueDefinitionBatchJson('{', {
  nowWorldHours: 0, source: 'manual',
}), /TECHNIQUE_LIBRARY_IMPORT_JSON_INVALID/);
assert.throws(() => importer.parseTechniqueDefinitionBatchJson(JSON.stringify({ name: 'not an array' }), {
  nowWorldHours: 0, source: 'manual',
}), /TECHNIQUE_LIBRARY_BATCH_SIZE_INVALID/);
assert.throws(() => importer.parseTechniqueDefinitionBatchJson(JSON.stringify([{
  ...sample[0], effectProfile: { cultivationGrowthBonusBps: 999999 },
}]), { nowWorldHours: 0, source: 'manual' }), /UNKNOWN_FIELDS/);
assert.throws(() => importer.parseTechniqueDefinitionBatchJson(JSON.stringify([{
  ...sample[0], potentialTier: '7',
}]), { nowWorldHours: 0, source: 'manual' }), /FIELD_POTENTIALTIER_INVALID/);
assert.throws(() => importer.parseTechniqueDefinitionBatchJson(JSON.stringify([{
  ...sample[0], elementalAffinity: ['火', 7],
}]), { nowWorldHours: 0, source: 'manual' }), /FIELD_ELEMENTAL_AFFINITY_INVALID/);
assert.throws(() => importer.parseTechniqueDefinitionBatchJson(JSON.stringify([
  ...sample, ...Array.from({ length: 99 }, () => sample[0]),
]), { nowWorldHours: 0, source: 'manual' }), /TECHNIQUE_LIBRARY_BATCH_SIZE_INVALID/);
assert.throws(() => importer.parseTechniqueDefinitionBatchJson(JSON.stringify([sample[0]]), {
  nowWorldHours: 0, source: 'invalid',
}), /TECHNIQUE_LIBRARY_IMPORT_CONTEXT_INVALID/);

const panel = readFileSync(new URL('../components/TechniqueLibraryPanel.tsx', import.meta.url), 'utf8');
assert.ok(panel.includes('parseTechniqueDefinitionBatchJson'));
assert.ok(panel.includes('createDefinitionsBulk(inputs)'));
assert.ok(panel.includes('批量导入功法定义'));
assert.ok(panel.includes('effectProfile'),
  'the editor documents that generated numeric profiles are canonical and not accepted from JSON');

console.log('V393 canonical technique-library JSON batch import and UI wiring — PASS');
