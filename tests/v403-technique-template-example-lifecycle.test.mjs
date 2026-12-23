import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const examples = require('../.test-build/domain/techniqueTemplateExamples.js');
const { validateTurnSnapshotShape } = require('../.test-build/services/turnSnapshotContract.js');

const baseInput = {
  name: '新制归元心诀',
  description: '通过稳定调息提高自身修炼积累，具体倍率由潜力与品质对应模板确定。',
  category: 'technique',
  subCategory: '主修心法',
  potentialTier: 6,
  qualityTier: 4,
  effectMode: 'state',
  effectScope: 'cultivation',
  femaleOnly: false,
  dualCultivation: false,
  femaleNpcOnly: false,
};

const created = examples.createTechniqueTemplateExampleRecord({
  exampleId: 'tech-example:custom-standard-v403',
  kind: 'standard',
  title: '自定义主修心法范例',
  input: baseInput,
  locked: false,
  createdAtWorldHours: 48,
});
assert.equal(created.exampleVersion, 1);
assert.equal(created.status, 'active');
assert.equal(created.locked, false);
assert.equal(created.expectedTemplateId, 'technique.main-heart.v1');
assert.deepEqual(examples.validateTechniqueTemplateExampleRecord(created), []);

const revised = examples.reviseTechniqueTemplateExampleRecord(created, {
  title: '自定义主修心法范例·修订',
  input: { description: '保留纯状态和自身修炼作用范围的第二版说明。' },
}, 72);
assert.equal(revised.exampleVersion, 2);
assert.equal(revised.title, '自定义主修心法范例·修订');
assert.equal(revised.input.effectMode, 'state');
assert.equal(revised.input.effectScope, 'cultivation');
assert.equal(created.exampleVersion, 1, 'new example version must not mutate its prior immutable record');
assert.deepEqual(examples.validateTechniqueTemplateExampleRecord(revised), []);

const locked = examples.versionTechniqueTemplateExampleLock(revised, true, 80);
assert.equal(locked.exampleVersion, 3);
assert.equal(locked.locked, true);
assert.throws(() => examples.reviseTechniqueTemplateExampleRecord(locked, {
  title: '不应允许的变更',
}, 81), /LOCKED_OR_INACTIVE/);
const unlocked = examples.versionTechniqueTemplateExampleLock(locked, false, 84);
assert.equal(unlocked.exampleVersion, 4);
assert.equal(unlocked.locked, false);

const retired = examples.retireTechniqueTemplateExampleRecord(unlocked, 96);
assert.equal(retired.exampleVersion, 5);
assert.equal(retired.status, 'retired');
assert.equal(examples.listTechniqueTemplateExamples(undefined, [created, revised, locked, unlocked, retired])
  .some(row => row.exampleId === created.exampleId), false,
'retired custom examples are hidden from the active selector while their version history remains stored');

const duplicated = examples.duplicateTechniqueTemplateExampleRecord(
  examples.TECHNIQUE_TEMPLATE_EXAMPLES_V1[0],
  'tech-example:custom-duplicate-v403',
  100,
);
assert.equal(duplicated.exampleVersion, 1);
assert.equal(duplicated.locked, false);
assert.equal(duplicated.createdBy, 'duplicate:tech-example:main-heart-standard@1');
assert.deepEqual(examples.validateTechniqueTemplateExampleRecord(duplicated), []);

const femaleOnly = examples.createTechniqueTemplateExampleRecord({
  exampleId: 'tech-example:female-only-v403',
  kind: 'female-exclusive',
  title: '普通女性专属范例',
  input: { ...baseInput, femaleOnly: true, dualCultivation: false, femaleNpcOnly: false },
  createdAtWorldHours: 48,
});
assert.equal(femaleOnly.input.femaleOnly, true);
assert.equal(femaleOnly.input.dualCultivation, false);
assert.equal(femaleOnly.input.femaleNpcOnly, false);

const dual = examples.createTechniqueTemplateExampleRecord({
  exampleId: 'tech-example:dual-aux-v403',
  kind: 'dual-cultivation',
  title: '女性双修辅助范例',
  input: {
    ...baseInput,
    name: '合意辅助篇',
    category: 'technique',
    subCategory: '辅助功法',
    effectKind: 'dualCultivation',
    effectMode: 'state',
    effectScope: 'dual_scene',
    femaleOnly: true,
    dualCultivation: true,
    femaleNpcOnly: true,
  },
  createdAtWorldHours: 48,
});
assert.equal(dual.input.femaleOnly, true);
assert.equal(dual.input.dualCultivation, true);
assert.equal(dual.input.femaleNpcOnly, true);
assert.equal(dual.expectedTemplateId, 'technique.auxiliary.dualCultivation.v1');

assert.throws(() => examples.createTechniqueTemplateExampleRecord({
  exampleId: 'tech-example:invalid-dual-v403',
  kind: 'dual-cultivation',
  title: '无效双修范例',
  input: { ...baseInput, dualCultivation: true, femaleOnly: false, femaleNpcOnly: false },
  createdAtWorldHours: 48,
}), /DUAL_FLAGS_INVALID/);
assert.throws(() => examples.createTechniqueTemplateExampleRecord({
  exampleId: 'tech-example:invalid-text-v403',
  kind: 'standard',
  title: '无效动物名称',
  input: { ...baseInput, name: '动物主题功法' },
  createdAtWorldHours: 48,
}), error => error?.name === 'WorldContentPolicyError');

const generatedInput = examples.buildTechniqueExampleCreateInput(
  examples.TECHNIQUE_TEMPLATE_EXAMPLES_V1[0],
  'techdef:example-v403-generated',
  120,
);
assert.equal(generatedInput.definitionId, 'techdef:example-v403-generated');
assert.equal(generatedInput.createdBy, 'template-example:tech-example:main-heart-standard@1');

const invalidTamper = { ...created, input: { ...created.input, dualCultivation: true } };
assert.ok(examples.validateTechniqueTemplateExampleRecord(invalidTamper).length > 0);
const invalidDuplicateId = examples.createTechniqueTemplateExampleRecord({
  exampleId: 'tech-example:custom-standard-v403',
  kind: 'standard',
  title: '另一个示例',
  input: baseInput,
  createdAtWorldHours: 49,
});
assert.equal(invalidDuplicateId.exampleId, created.exampleId,
  'the domain factory creates one version record; identity conflict is enforced by the authoritative store');

const makeSnapshot = (world = {}) => ({
  id: 'snapshot-template-examples-v403',
  mode: 'story',
  createdAt: 1,
  status: 'pending',
  game: {
    gamePhase: 'playing',
    storyHistory: [],
    gameTimeInHours: 24,
    startYear: 1,
    lastNpcUpdateInHours: 24,
    isStoryCruising: false,
  },
  characters: { protagonistId: null, ecsState: {} },
  inventory: { inventory: [] },
  world: { worldEvents: [], countries: [], cultivationSystemMap: {}, ...world },
  relations: { edges: {} },
  journal: { goals: [], rumors: [], trackedGoalId: null },
  eroticStatus: { cards: {} },
  interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
});
assert.equal(validateTurnSnapshotShape(makeSnapshot({ techniqueTemplateExamples: [created] })), true);
assert.equal(validateTurnSnapshotShape(makeSnapshot()), true,
  'snapshots created before template example persistence remain backward compatible');
assert.equal(validateTurnSnapshotShape(makeSnapshot({ techniqueTemplateExamples: null })), false);
assert.equal(validateTurnSnapshotShape(makeSnapshot({ techniqueTemplateExamples: [created, { ...created }] })), false,
  'duplicate immutable example versions cannot enter a rollback snapshot');

const worldStore = readFileSync(new URL('../stores/useWorldStore.ts', import.meta.url), 'utf8');
const tx = readFileSync(new URL('../services/turnTransaction.ts', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../components/TechniqueLibraryPanel.tsx', import.meta.url), 'utf8');
for (const action of [
  'createTechniqueTemplateExample',
  'updateTechniqueTemplateExample',
  'duplicateTechniqueTemplateExample',
  'setTechniqueTemplateExampleLocked',
  'retireTechniqueTemplateExample',
  'deleteTechniqueTemplateExample',
]) assert.ok(worldStore.includes(action), `world store action ${action} must exist`);
assert.ok(worldStore.includes('TECHNIQUE_TEMPLATE_EXAMPLE_REFERENCED'));
assert.ok(tx.includes("techniqueTemplateExamples: cloneSerializable(world.techniqueTemplateExamples || [], 'technique-template-examples')"));
assert.ok(tx.includes("techniqueTemplateExamples: cloneSerializable(snapshot.world.techniqueTemplateExamples || [], 'technique-template-examples')"));
assert.ok(panel.includes('保存当前编辑器为新范例版本'));
assert.ok(panel.includes('复制为独立可编辑范例'));
assert.ok(panel.includes('退役范例'));
assert.ok(panel.includes('锁定'));
console.log('V403 editable, lockable, versioned technique examples and rollback integration — PASS');
