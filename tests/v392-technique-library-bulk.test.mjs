import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const library = require('../.test-build/domain/techniqueLibraryRules.js');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const base = (definitionId, name = '清心诀') => ({
  definitionId,
  name,
  description: '循序调息，提升角色自身修为。',
  category: 'technique',
  subCategory: '主修心法',
  potentialTier: 4,
  qualityTier: 3,
  source: 'ai-assisted',
  createdAtWorldHours: 12,
});

const batch = library.buildTechniqueDefinitionBatch([
  base('techdef:bulk-heart-001'),
  { ...base('techdef:bulk-heart-002', '归元心法'), potentialTier: 7, qualityTier: 4 },
]);
assert.equal(batch.length, 2);
assert.deepEqual(batch.map(row => row.definitionId), [
  'techdef:bulk-heart-001',
  'techdef:bulk-heart-002',
]);
assert.ok(batch.every(row => row.status === 'active'));
assert.ok(batch.every(row => row.source === 'ai-assisted'));
assert.equal(library.MAX_TECHNIQUE_DEFINITION_BATCH_SIZE, 100);

assert.throws(() => library.buildTechniqueDefinitionBatch([]), /TECHNIQUE_LIBRARY_BATCH_SIZE_INVALID/);
assert.throws(() => library.buildTechniqueDefinitionBatch(
  Array.from({ length: 101 }, (_, index) => base(`techdef:bulk-limit-${String(index).padStart(3, '0')}`)),
), /TECHNIQUE_LIBRARY_BATCH_SIZE_INVALID/);
assert.throws(() => library.buildTechniqueDefinitionBatch([
  base('techdef:bulk-duplicate-001'),
  base('techdef:bulk-duplicate-001', '重复定义'),
]), /TECHNIQUE_LIBRARY_BATCH_DUPLICATE_ID/);
assert.throws(() => library.buildTechniqueDefinitionBatch([
  base('techdef:bulk-valid-before-failure'),
  { ...base('techdef:bulk-invalid-row', '非法功法'), category: 'unknown-category' },
  base('techdef:bulk-valid-after-failure'),
]), /TECHNIQUE_LIBRARY_BATCH_ITEM_INVALID:1:/,
'one invalid item rejects the complete batch with its original row index');

assert.throws(() => library.buildTechniqueDefinitionBatch([
  base('techdef:bulk-policy-001'),
  { ...base('techdef:bulk-policy-002'), description: '包含受限内容的非法描述' },
]), error => /TECHNIQUE_LIBRARY_BATCH_ITEM_INVALID:1:/.test(error.message)
  || /WORLD_CONTENT_POLICY/.test(error.message));

const worldStore = readFileSync(resolve(root, 'stores/useWorldStore.ts'), 'utf8');
const bulkBlock = worldStore.slice(
  worldStore.indexOf('createTechniqueDefinitionsBulk: async inputs => {'),
  worldStore.indexOf('updateTechniqueDefinition: async (definitionId', worldStore.indexOf('createTechniqueDefinitionsBulk: async inputs => {')),
);
assert.ok(bulkBlock.includes('buildTechniqueDefinitionBatch(preparedInputs)'));
assert.ok(bulkBlock.includes("'world.technique-library.bulk-create'"));
assert.ok(bulkBlock.includes('const latestRows = get().techniqueLibrary || []'));
assert.ok(bulkBlock.includes('techniqueLibrary: [...(state.techniqueLibrary || []), ...records]'));
assert.equal((bulkBlock.match(/set\(state =>/g) || []).length, 1,
  'the bulk command performs one authoritative array replacement after validating every row');
assert.ok(!bulkBlock.includes('Promise.all'),
  'partial per-row commits are prohibited for a batch operation');

const commandContract = readFileSync(resolve(root, 'domain/gameCommand.ts'), 'utf8');
assert.ok(commandContract.includes("'world.technique-library.bulk-create'"));
console.log('V392 technique library atomic bulk-create contract — PASS');
