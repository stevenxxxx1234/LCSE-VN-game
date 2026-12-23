import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/techniqueInsightDefinitionRules.js');
const library = require('../.test-build/domain/techniqueLibraryRules.js');
const techniqueRules = require('../.test-build/domain/techniqueRules.js');

const ability = (patch = {}) => ({
  id: 'technique:insight-v397-0001',
  name: '明元主修心诀',
  description: '通过悟性推演形成的主修心法。潜力等阶九阶，品质四阶；新掌握后从一阶起步。',
  category: 'technique',
  subCategory: '主修心法',
  tier: 1,
  potentialTier: 9,
  qualityTier: 4,
  effectMode: 'state',
  effectScope: 'cultivation',
  femaleOnly: false,
  dualCultivation: false,
  femaleNpcOnly: false,
  effectProfile: { cultivationGrowthBonusBps: 10000, proficiencyGrowthBonusBps: 8000 },
  ...patch,
});

const runtime = ability();
const definition = rules.buildInsightTechniqueDefinition({
  ability: runtime,
  characterId: 'char_v397-insight-user',
  learnedAtWorldHours: 72,
});
assert.ok(definition);
assert.equal(definition.source, 'insight');
assert.equal(definition.definitionVersion, 1);
assert.ok(definition.definitionId.startsWith('techdef:insight:'));
assert.equal(definition.potentialTier, 9);
assert.equal(definition.qualityTier, 4);
assert.deepEqual(definition.effectProfile, techniqueRules.createTechniqueEffectProfile({
  category: 'technique', subCategory: '主修心法', tier: 9, qualityTier: 4,
}), 'the library profile is deterministically derived from potential tier and quality by the canonical rules');

const linked = rules.linkInsightAbilityToDefinition(runtime, definition);
assert.equal(linked.definitionId, definition.definitionId);
assert.equal(linked.definitionVersion, 1);
assert.equal(linked.templateId, definition.templateId);
assert.equal(linked.templateVersion, definition.templateVersion);
assert.deepEqual(linked.effectProfile, runtime.effectProfile,
  'linking a potential-tier definition must preserve the runtime-tier effectProfile byte-for-byte');
assert.equal(linked.effectScope, 'cultivation');

const femaleOnly = ability({
  id: 'technique:insight-v397-female',
  name: '素心诀',
  femaleOnly: true,
  dualCultivation: false,
  femaleNpcOnly: false,
});
const femaleDefinition = rules.buildInsightTechniqueDefinition({
  ability: femaleOnly, characterId: 'char_v397-insight-female', learnedAtWorldHours: 72,
});
assert.equal(femaleDefinition.femaleOnly, true);
assert.equal(femaleDefinition.dualCultivation, false);
assert.equal(femaleDefinition.femaleNpcOnly, false);

const dualMainHeart = ability({
  id: 'technique:insight-v397-dual-main',
  name: '同源合元诀',
  femaleOnly: true,
  dualCultivation: true,
  femaleNpcOnly: true,
  effectProfile: { cultivationGrowthBonusBps: 10000, dualCultivationGrowthBonusBps: 10000 },
});
const dualMainDefinition = rules.buildInsightTechniqueDefinition({
  ability: dualMainHeart, characterId: 'char_v397-insight-dual-main', learnedAtWorldHours: 72,
});
assert.equal(dualMainDefinition.dualCultivation, true);
assert.equal(dualMainDefinition.femaleOnly, true);
assert.equal(dualMainDefinition.femaleNpcOnly, true);
assert.equal(dualMainDefinition.effectScope, 'cultivation',
  'the dual marker does not replace main-heart normal cultivation scope');

const dualAuxiliary = ability({
  id: 'technique:insight-v397-dual-aux',
  name: '合意篇',
  subCategory: '辅助功法',
  potentialTier: 5,
  femaleOnly: true,
  dualCultivation: true,
  femaleNpcOnly: true,
  effectMode: 'state',
  effectScope: 'dual_scene',
  effectProfile: { techniqueEffectKind: 'dualCultivation', dualCultivationGrowthBonusBps: 4000 },
});
const dualAuxDefinition = rules.buildInsightTechniqueDefinition({
  ability: dualAuxiliary, characterId: 'char_v397-insight-dual-aux', learnedAtWorldHours: 72,
});
assert.equal(dualAuxDefinition.effectScope, 'dual_scene');

const killing = ability({
  id: 'technique:insight-v397-kill',
  subCategory: '杀法',
  potentialTier: 6,
  effectMode: 'active',
  effectScope: 'combat',
  damageMode: 'dual',
  effectProfile: { techniqueEffectKind: 'burst', combatChannel: 'hybrid', physicalRatio: 0.6, energyRatio: 0.4 },
});
const killingDefinition = rules.buildInsightTechniqueDefinition({
  ability: killing, characterId: 'char_v397-insight-kill', learnedAtWorldHours: 72,
});
assert.equal(killingDefinition.damageMode, 'hybrid');
assert.equal(killingDefinition.combatChannel, 'hybrid');
assert.equal(killingDefinition.physicalRatio, 0.6);
assert.equal(killingDefinition.energyRatio, 0.4);

const spiritAttack = ability({
  id: 'spirit_technique:insight-v397-spirit-attack',
  category: 'spirit_technique',
  subCategory: '精神攻击',
  effectMode: 'active',
  effectScope: 'combat',
  effectProfile: {},
});
const spiritDefinition = rules.buildInsightTechniqueDefinition({
  ability: spiritAttack, characterId: 'char_v397-insight-spirit', learnedAtWorldHours: 72,
});
assert.equal(spiritDefinition.damageMode, 'mental');
assert.equal(spiritDefinition.combatChannel, 'mental');

const utilityBurst = ability({
  id: 'secret_art:insight-v397-utility',
  category: 'secret_art',
  subCategory: '爆发绝招',
  effectMode: 'active',
  effectScope: 'combat',
  effectProfile: { combatChannel: 'utility' },
});
const utilityDefinition = rules.buildInsightTechniqueDefinition({
  ability: utilityBurst, characterId: 'char_v397-insight-utility', learnedAtWorldHours: 72,
});
assert.equal(utilityDefinition.damageMode, 'utility');
assert.equal(utilityDefinition.combatChannel, 'utility');

assert.equal(rules.buildInsightTechniqueDefinition({
  ability: { ...runtime, category: 'combat', subCategory: '兵器' },
  characterId: 'char_v397-insight-combat',
  learnedAtWorldHours: 72,
}), null);
assert.throws(() => rules.buildInsightTechniqueDefinition({
  ability: runtime, characterId: '', learnedAtWorldHours: 72,
}), /CONTEXT_INVALID/);
assert.throws(() => rules.buildInsightTechniqueDefinition({
  ability: ability({ potentialTier: 0 }), characterId: 'char_v397-invalid', learnedAtWorldHours: 72,
}), /POTENTIAL_TIER_INVALID/);

const librarySource = readFileSync(new URL('../services/abilityService.ts', import.meta.url), 'utf8');
assert.ok(librarySource.includes('registerInsightTechniqueDefinition(candidate, current.characterId!'));
assert.ok(librarySource.includes('resolveAndValidateTechniqueDefinitionReference(useWorldStore.getState().techniqueLibrary'));
assert.ok(librarySource.includes('validateTechniqueDefinitionRecord(readback)'));
assert.ok(librarySource.includes("|| !useWorldStore.getState().techniqueLibrary.some(row => row.definitionId === readbackAbility.definitionId"),
  'NPC insight verifies the learned skill reference resolves in the same world library');
assert.ok(librarySource.includes('const learnedReadback = normalizedSkills(characterReadback).find(skill => skill.id === id)'),
  'protagonist insight verifies the same authoritative readback path');

console.log('V397 insight technique canonical library provenance, dual-mode invariants and runtime/potential separation — PASS');
