import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const library = require('../.test-build/domain/techniqueLibraryRules.js');
const gate = require('../.test-build/domain/generatedNpcTechniqueRules.js');
const { buildTechniqueDefinition } = library;
const { SkillType } = require('../.test-build/types.js');

const definition = buildTechniqueDefinition({
  definitionId: 'technique-definition:v507:0001',
  name: '北境基础心法',
  description: '用于验证 NPC 初始功法必须引用权威定义。',
  category: 'technique',
  subCategory: '主修心法',
  potentialTier: 1,
  qualityTier: 1,
  createdAtWorldHours: 0,
});
const canonicalAbility = {
  ...definition,
  id: 'ability:v507:0001',
  type: SkillType.CULTIVATION,
  tier: definition.potentialTier,
  proficiency: 0,
  currentEP: 0,
  progressionModelVersion: 2,
  source: '初始世界',
};
const npc = (skills) => ({
  characterId: 'char_v507_generated_0001',
  name: '北境修行者',
  lifeStatus: 'alive',
  skills,
});

assert.deepEqual(
  gate.validateGeneratedNpcTechniqueReferences([npc([canonicalAbility])], [definition]),
  [],
  'an exact immutable library reference is accepted',
);
const canonicalized = gate.canonicalizeGeneratedNpcTechniqueReferences([npc([{
  id: 'ability:v507:canonicalized',
  type: SkillType.CULTIVATION,
  category: 'technique',
  subCategory: '主修心法',
  definitionId: definition.definitionId,
  definitionVersion: definition.definitionVersion,
  name: 'AI 不可信的名称',
  description: 'AI 不可信的效果说明',
  tier: 1,
  subTier: 1,
}])], [definition]);
assert.deepEqual(canonicalized.errors, []);
assert.equal(canonicalized.npcs[0].skills[0].name, definition.name,
  'the deterministic adapter replaces AI-authored technique text with the library definition');
assert.deepEqual(canonicalized.npcs[0].skills[0].effectProfile, definition.effectProfile,
  'the deterministic adapter hydrates the immutable effect profile instead of trusting AI numeric payload');
assert.ok(
  gate.validateGeneratedNpcTechniqueReferences([npc([{
    id: 'ability:v507:legacy-category-omitted',
    type: SkillType.CULTIVATION,
    name: '未引用功法',
    description: '缺少 category 的旧式技能行仍会按 CharacterStore 规则归一为功法。',
    subCategory: '主修心法',
    tier: 1,
  }])], [definition]).some(value => value.includes('SIMULATION_NPC_TECHNIQUE_DEFINITION_REQUIRED')),
  'a legacy SkillType-only technique cannot evade the gate by omitting category',
);
assert.deepEqual(
  gate.validateGeneratedNpcTechniqueReferences([npc([{
    ...canonicalAbility,
    definitionId: undefined,
    definitionVersion: undefined,
  }])], [definition]).map(value => value.split(':').slice(0, 3).join(':')),
  ['SIMULATION_NPC_TECHNIQUE_DEFINITION_REQUIRED:0:0'],
  'an AI-authored technique without a canonical reference is rejected',
);
const spoofedPayload = gate.canonicalizeGeneratedNpcTechniqueReferences([npc([{
  ...canonicalAbility,
  name: '模型擅自改写的功法名称',
  description: '模型擅自改写的效果说明',
}])], [definition]);
assert.deepEqual(spoofedPayload.errors, []);
assert.equal(spoofedPayload.npcs[0].skills[0].name, definition.name,
  'AI-authored technique payload is replaced with the exact immutable library snapshot');
assert.deepEqual(
  gate.validateGeneratedNpcTechniqueReferences([npc([{
    id: 'skill:v507:ordinary',
    name: '基础生活技能',
    description: '普通生活技能，不属于功法库。',
    category: 'life_profession',
    type: SkillType.LIFE,
    tier: 1,
  }])], []),
  [],
  'non-technique skills retain their existing compatibility behavior',
);
assert.deepEqual(
  gate.validateGeneratedNpcTechniqueReferences([{
    characterId: 'char_v507_generated_without_skill_list',
    name: '未提供技能列表的新 NPC',
  }], []),
  [],
  'an omitted skill list retains CharacterStore normalization to an empty list',
);
assert.ok(
  gate.validateGeneratedNpcTechniqueReferences([
    npc([canonicalAbility]),
    npc([{ ...canonicalAbility, definitionId: 'missing-definition:v507' }]),
  ], [definition]).length > 0,
  'one invalid NPC aborts the complete generated batch before partial writes',
);

const actionSource = readFileSync(new URL('../services/actionHandler.ts', import.meta.url), 'utf8');
const simulationStart = actionSource.indexOf('async function processSimulationAction(');
const simulationEnd = actionSource.indexOf('\nasync function processAdjudicationAction(', simulationStart);
assert.ok(simulationStart >= 0 && simulationEnd > simulationStart,
  'the existing simulation action entry point must remain identifiable');
const simulation = actionSource.slice(simulationStart, simulationEnd);
const gateAt = simulation.indexOf('canonicalizeGeneratedNpcTechniqueReferences(');
const protagonistWriteAt = simulation.indexOf('_internal_updateCharacter(');
const worldWriteAt = simulation.indexOf('_internal_applyWorldUpdate(');
const npcWriteAt = simulation.indexOf('_internal_addOrUpdateCharacter(');
assert.ok(gateAt >= 0, 'the world-simulation NPC entry point must invoke the canonical technique gate');
for (const writeAt of [protagonistWriteAt, worldWriteAt, npcWriteAt]) {
  assert.ok(writeAt < 0 || gateAt < writeAt,
    'the complete NPC technique batch must validate before any simulation state write');
}
assert.ok(actionSource.includes("from '../domain/generatedNpcTechniqueRules'"));

const aiServiceSource = readFileSync(new URL('../services/aiService.ts', import.meta.url), 'utf8');
assert.ok(aiServiceSource.includes("techniqueLibrary: (world.techniqueLibrary || []).filter(row => row.status === 'active')"),
  'simulation AI receives only active canonical technique definitions');
const geminiSource = readFileSync(new URL('../services/geminiProvider.ts', import.meta.url), 'utf8');
assert.ok(geminiSource.includes('worldState.techniqueLibrary'),
  'the simulation provider prompt exposes the canonical library');
assert.ok(geminiSource.includes('definitionId') && geminiSource.includes('definitionVersion'),
  'the structured skill schema can return exact immutable definition references');
assert.ok(geminiSource.includes('不得编造新功法'),
  'the simulation prompt forbids inventing definitions outside the library');

console.log('V507 generated simulation NPC technique library closure and pre-write gate — PASS');
