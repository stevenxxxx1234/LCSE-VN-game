import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const library = require('../.test-build/domain/techniqueLibraryRules.js');
const runtimeRules = require('../.test-build/domain/techniqueRules.js');

const definition = library.buildTechniqueDefinition({
  definitionId: 'techdef:v400:main-heart',
  definitionVersion: 1,
  name: '七阶归元心诀',
  description: '以稳定调息提升自身修为积累，按角色当前运行等阶逐步掌握。',
  category: 'technique',
  subCategory: '主修心法',
  potentialTier: 7,
  qualityTier: 4,
  effectMode: 'state',
  effectScope: 'cultivation',
  createdAtWorldHours: 24,
});
const runtimeProfile = runtimeRules.createTechniqueEffectProfile({
  category: 'technique',
  subCategory: '主修心法',
  tier: 1,
  qualityTier: 4,
  proficiency: 37,
});
assert.notDeepEqual(runtimeProfile, definition.effectProfile,
  'runtime projection at rank one and 37 proficiency is intentionally distinct from potential-rank-seven definition profile');

const learnedAbility = {
  id: 'technique:v400:main-heart',
  name: definition.name,
  description: definition.description,
  category: definition.category,
  subCategory: definition.subCategory,
  tier: 1,
  potentialTier: 7,
  progressionModelVersion: 2,
  proficiency: 37,
  masteryRealm: 2,
  qualityTier: 4,
  definitionId: definition.definitionId,
  definitionVersion: 1,
  templateId: definition.templateId,
  templateVersion: definition.templateVersion,
  effectMode: definition.effectMode,
  effectScope: definition.effectScope,
  techniqueModeOrigin: 'explicit-template',
  femaleOnly: false,
  dualCultivation: false,
  femaleNpcOnly: false,
  minimumAptitudeTier: 1,
  elementalAffinity: [],
  effectProfile: runtimeProfile,
};

assert.equal(
  library.resolveAndValidateTechniqueAbilityReference([definition], learnedAbility).definitionId,
  definition.definitionId,
  'a learned record resolves by immutable definition while preserving its distinct runtime effect profile',
);
assert.throws(() => library.resolveAndValidateTechniqueAbilityReference([definition], {
  ...learnedAbility,
  name: '伪造心法名称',
}), /TECHNIQUE_ABILITY_REFERENCE_SNAPSHOT_MISMATCH:name/);
assert.throws(() => library.resolveAndValidateTechniqueAbilityReference([definition], {
  ...learnedAbility,
  potentialTier: 8,
}), /TECHNIQUE_ABILITY_REFERENCE_SNAPSHOT_MISMATCH:potentialTier/);
assert.throws(() => library.resolveAndValidateTechniqueAbilityReference([definition], {
  ...learnedAbility,
  effectScope: 'combat',
}), /TECHNIQUE_ABILITY_REFERENCE_SNAPSHOT_MISMATCH:effectScope/);
assert.throws(() => library.resolveAndValidateTechniqueAbilityReference([definition], {
  ...learnedAbility,
  definitionVersion: 9,
}), /TECHNIQUE_ABILITY_REFERENCE_NOT_FOUND_OR_AMBIGUOUS/);
assert.equal(library.resolveAndValidateTechniqueAbilityReference([definition], {
  ...learnedAbility, definitionId: undefined, definitionVersion: undefined,
}), null);

const book = library.buildTechniqueDefinitionBook({
  definition,
  bookInstanceId: 'owned-book-v400-main-heart',
  price: 1_000,
});
assert.equal(library.resolveAndValidateTechniqueDefinitionReference(
  [definition], book.effects.abilityDefinition,
).definitionVersion, 1,
'book items retain exact immutable full-snapshot equality');
assert.throws(() => library.resolveAndValidateTechniqueDefinitionReference([definition], {
  ...book.effects.abilityDefinition,
  effectProfile: { ...book.effects.abilityDefinition.effectProfile, cultivationGrowthBonusBps: 999999 },
}), /TECHNIQUE_DEFINITION_REFERENCE_SNAPSHOT_MISMATCH/,
'potential-tier book snapshot tampering remains rejected even though character runtime profiles differ');

const service = readFileSync(new URL('../services/abilityService.ts', import.meta.url), 'utf8');
assert.ok(service.includes('const resolved = resolveAndValidateTechniqueAbilityReference(rows, ability)'),
  'book acquisition validates the learned runtime record against immutable definition identity without equating profiles');
assert.ok(service.includes('resolveAndValidateTechniqueAbilityReference(useWorldStore.getState().techniqueLibrary || [], learnedReadback)'),
  'protagonist insight verifies the complete learned ability rather than attempting an incomplete ID-only snapshot');
assert.ok(service.includes('resolveAndValidateTechniqueAbilityReference(useWorldStore.getState().techniqueLibrary || [], readbackAbility)'),
  'NPC insight/book study verify exact immutable eligibility and template metadata after write');
console.log('V400 immutable technique definition vs attained runtime profile contract — PASS');
