import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildInitialProtagonistTechniqueBootstrap } =
  require('../.test-build/domain/initialTechniqueBootstrapRules.js');
const {
  validateTechniqueDefinitionRecord,
  resolveAndValidateTechniqueAbilityReference,
} = require('../.test-build/domain/techniqueLibraryRules.js');

function protagonist(skill, gender = '男性') {
  return {
    name: '初始主角',
    gender,
    skills: skill ? [skill] : [],
  };
}

const rawSkill = {
  id: 'opening-main-heart',
  name: '初始心法',
  description: '用于开局测试的主修心法。',
  category: 'technique',
  subCategory: '主修心法',
  tier: 4,
  potentialTier: 4,
  qualityTier: 2,
  proficiency: 88,
  currentEP: 88,
  uses: 5,
  minimumCultivationTier: 2,
  minimumEnlightenmentTier: 3,
  minimumAptitudeTier: 2,
  effectProfile: {
    techniqueEffectKind: 'amplification',
    cultivationGrowthBonusBps: 999999,
    spiritGrowthBonusBps: 999999,
  },
};
const input = protagonist(rawSkill);
const result = buildInitialProtagonistTechniqueBootstrap(input, 0);
assert.equal(result.definitions.length, 1);
assert.equal(validateTechniqueDefinitionRecord(result.definitions[0]).length, 0);
const definition = result.definitions[0];
const ability = result.protagonist.skills[0];
assert.equal(definition.source, 'world');
assert.equal(definition.createdBy, 'world.initialize:protagonist');
assert.equal(definition.potentialTier, 4);
assert.equal(definition.qualityTier, 2);
assert.equal(definition.minimumCultivationTier, 2);
assert.equal(definition.minimumEnlightenmentTier, 3);
assert.equal(definition.minimumAptitudeTier, 2);
assert.equal(ability.definitionId, definition.definitionId);
assert.equal(ability.definitionVersion, definition.definitionVersion);
assert.equal(ability.progressionModelVersion, 2);
assert.equal(ability.tier, 1, 'AI cannot grant an initial runtime tier above one');
assert.equal(ability.potentialTier, 4, 'potential remains distinct from runtime tier');
assert.equal(ability.proficiency, 0, 'AI cannot grant initial mastery progress');
assert.equal(ability.currentEP, 0);
assert.equal(ability.uses, 0);
assert.equal(ability.creditedUseCount, 0);
assert.equal(ability.masteryRealm, 1);
assert.equal(ability.techniqueEffectKind, definition.techniqueEffectKind,
  'the canonical effect kind must be carried on the ability reference snapshot');
assert.deepEqual(ability.effectProfile, definition.effectProfile,
  'deterministic template effect replaces all AI-authored numeric effect payload');
assert.equal(resolveAndValidateTechniqueAbilityReference([definition], ability)?.definitionId, definition.definitionId);
assert.equal(input.skills[0].tier, 4, 'bootstrap must not mutate the AI candidate object');
assert.equal(input.skills[0].proficiency, 88, 'bootstrap must not mutate the AI candidate object');

// An empty opening skill list remains empty; the bootstrap does not invent skills.
const empty = buildInitialProtagonistTechniqueBootstrap(protagonist(null), 0);
assert.equal(empty.definitions.length, 0);
assert.deepEqual(empty.protagonist.skills, []);

// Registered active-combat templates require an explicit damage channel.
assert.throws(() => buildInitialProtagonistTechniqueBootstrap(protagonist({
  ...rawSkill, id: 'opening-killing-technique', category: 'technique',
  subCategory: '杀法', effectProfile: {},
}), 0), /INITIAL_PROTAGONIST_ACTIVE_TECHNIQUE_CHANNEL_REQUIRED|INSIGHT_TECHNIQUE_ACTIVE_CHANNEL_UNKNOWN/);
const active = buildInitialProtagonistTechniqueBootstrap(protagonist({
  ...rawSkill, id: 'opening-physical-technique', category: 'technique',
  subCategory: '杀法', damageMode: 'physical', effectProfile: {},
}), 0);
assert.equal(active.definitions[0].damageMode, 'physical');
assert.equal(active.protagonist.skills[0].damageMode, 'physical');

// Female-only rules remain authoritative at world initialization.
assert.throws(() => buildInitialProtagonistTechniqueBootstrap(protagonist({
  ...rawSkill, id: 'opening-female-only', femaleOnly: true,
}), 0), /INITIAL_PROTAGONIST_FEMALE_ONLY_TECHNIQUE_FORBIDDEN/);
const femaleAllowed = buildInitialProtagonistTechniqueBootstrap(protagonist({
  ...rawSkill, id: 'opening-female-only-allowed', femaleOnly: true,
}, '女性'), 0);
assert.equal(femaleAllowed.definitions[0].femaleOnly, true);

// Dual/female-NPC-only techniques cannot be installed on the protagonist.
assert.throws(() => buildInitialProtagonistTechniqueBootstrap(protagonist({
  ...rawSkill, id: 'opening-dual-cultivation',
  subCategory: '辅助功法', femaleOnly: true, dualCultivation: true, femaleNpcOnly: true,
  effectProfile: { techniqueEffectKind: 'dualCultivation' },
}), 0), /INITIAL_PROTAGONIST_FEMALE_NPC_ONLY_TECHNIQUE_FORBIDDEN/);

// The AI cannot inject an arbitrary definition pointer or duplicate skill identity.
assert.throws(() => buildInitialProtagonistTechniqueBootstrap(protagonist({
  ...rawSkill, id: 'opening-spoofed-ref', definitionId: 'external-definition-1', definitionVersion: 1,
}), 0), /INITIAL_PROTAGONIST_SKILL_MUST_NOT_SUPPLY_LIBRARY_REFERENCE/);
assert.throws(() => buildInitialProtagonistTechniqueBootstrap({
  name: '初始主角', gender: '男性',
  skills: [{ ...rawSkill, id: 'duplicate' }, { ...rawSkill, id: 'duplicate' }],
}, 0), /INITIAL_PROTAGONIST_SKILL_ID_DUPLICATE/);

// The production opening path imports the definitions inside the existing
// world.initialize transaction, after reset and before protagonist insertion.
const actionHandler = readFileSync(new URL('../services/actionHandler.ts', import.meta.url), 'utf8');
const startGame = actionHandler.slice(
  actionHandler.indexOf('export async function startGame'),
  actionHandler.indexOf('export async function restartGame'),
);
assert.match(actionHandler, /buildInitialProtagonistTechniqueBootstrap/);
assert.match(startGame, /const initialTechniqueBootstrap = buildInitialProtagonistTechniqueBootstrap/);
const resetIndex = startGame.indexOf('await useWorldStore.getState().reset()');
const importIndex = startGame.indexOf('await useWorldStore.getState().importTechniqueDefinitionSnapshots(initialTechniqueBootstrap.definitions)');
const characterWriteIndex = startGame.indexOf('await applyConfirmedTemplate(');
assert.ok(resetIndex >= 0 && importIndex > resetIndex && characterWriteIndex > importIndex,
  'initial technique definitions must be imported after world reset and before protagonist/template writes');
assert.match(startGame, /initialTechniqueDefinitionIds:/);

for (const providerPath of ['../services/openAICompatibleProvider.ts', '../services/geminiProvider.ts']) {
  const promptSource = readFileSync(new URL(providerPath, import.meta.url), 'utf8');
  assert.match(promptSource, /初始技能\/功法/);
  assert.match(promptSource, /不得提交 definitionId\/definitionVersion/);
  assert.match(promptSource, /主角技能禁止包含双修/);
}

console.log('V550 initial protagonist technique bootstrap, immutable library binding, deterministic runtime initialization, and protected eligibility gates passed.');
