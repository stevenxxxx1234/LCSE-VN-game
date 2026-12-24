import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const examples = require('../.test-build/domain/techniqueTemplateExamples.js');
const created = examples.createTechniqueTemplateExampleRecord({
  exampleId: 'tech-example:concurrency-v408',
  kind: 'standard',
  title: '并发版本测试范例',
  input: {
    name: '稳元篇',
    description: '用于验证版本控制，不改变任何现有功法运行规则。',
    category: 'technique',
    subCategory: '主修心法',
    potentialTier: 5,
    qualityTier: 3,
    effectMode: 'state',
    effectScope: 'cultivation',
    femaleOnly: false,
    dualCultivation: false,
    femaleNpcOnly: false,
  },
  createdAtWorldHours: 48,
});
const v2 = examples.reviseTechniqueTemplateExampleRecord(created, { title: '并发版本测试范例·二版' }, 49);
assert.equal(v2.exampleVersion, 2);
assert.equal(created.exampleVersion, 1, 'the prior example version stays immutable after revision');
assert.equal(created.title, '并发版本测试范例');
const locked = examples.versionTechniqueTemplateExampleLock(v2, true, 50);
assert.equal(locked.exampleVersion, 3);
assert.throws(() => examples.reviseTechniqueTemplateExampleRecord(locked, { title: '锁定后的写入' }, 51),
  /LOCKED_OR_INACTIVE/);
assert.throws(() => examples.versionTechniqueTemplateExampleLock(
  { ...created, status: 'retired' }, true, 49,
), /INACTIVE/);

const source = readFileSync(new URL('../stores/useWorldStore.ts', import.meta.url), 'utf8');
const createBody = source.slice(source.indexOf('createTechniqueTemplateExample: async'), source.indexOf('updateTechniqueTemplateExample: async'));
const updateBody = source.slice(source.indexOf('updateTechniqueTemplateExample: async'), source.indexOf('duplicateTechniqueTemplateExample: async'));
const duplicateBody = source.slice(source.indexOf('duplicateTechniqueTemplateExample: async'), source.indexOf('setTechniqueTemplateExampleLocked: async'));
const lockBody = source.slice(source.indexOf('setTechniqueTemplateExampleLocked: async'), source.indexOf('retireTechniqueTemplateExample: async'));
const retireBody = source.slice(source.indexOf('retireTechniqueTemplateExample: async'), source.indexOf('getTechniqueTemplateExampleReferences: async'));
const deleteBody = source.slice(source.indexOf('deleteTechniqueTemplateExample: async'), source.indexOf('createTechniqueDefinition: async'));

assert.ok(createBody.includes('const latestRows = get().techniqueTemplateExamples || []'));
assert.ok(createBody.includes('TECHNIQUE_TEMPLATE_EXAMPLE_ID_ALREADY_EXISTS'));
assert.ok(updateBody.includes('const latest = latestRows.find(row => row.exampleId === exampleId'));
assert.ok(updateBody.includes('row.exampleVersion === expectedVersion && row.status === \'active\''));
assert.ok(updateBody.includes('if (!latest || latest.locked)'));
assert.ok(updateBody.includes('reviseTechniqueTemplateExampleRecord(latest, patch, updatedAtWorldHours)'));
assert.ok(duplicateBody.includes('if (latestRows.some(row => row.exampleId === id))'));
assert.ok(lockBody.includes('const latest = latestRows.find(row => row.exampleId === exampleId'));
assert.ok(lockBody.includes('versionTechniqueTemplateExampleLock(latest, locked, updatedAtWorldHours)'));
assert.ok(retireBody.includes('retireTechniqueTemplateExampleRecord(latest, updatedAtWorldHours)'));
assert.ok(deleteBody.includes('const latestReferences = (get().techniqueLibrary || []).filter'));
assert.ok(deleteBody.includes('TECHNIQUE_TEMPLATE_EXAMPLE_REFERENCED'));
assert.ok(deleteBody.indexOf('latestReferences.length > 0') < deleteBody.indexOf('set({ techniqueTemplateExamples: latestRows.filter'),
  'example deletion must recheck source definitions inside the same synchronous authoritative mutation');

console.log('V408 authoritative template example mutations revalidate version and reference guards — PASS');
