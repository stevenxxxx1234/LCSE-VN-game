import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const library = require('../.test-build/domain/techniqueLibraryRules.js');

const normalHeart = library.buildTechniqueDefinition({
  definitionId: 'techdef:heart-normal-01',
  name: '九转归元心法',
  description: '循序调息，提升自身修为。',
  category: 'technique', subCategory: '主修心法',
  potentialTier: 7, qualityTier: 4,
  createdAtWorldHours: 12, source: 'manual',
});
assert.equal(normalHeart.effectMode, 'state');
assert.equal(normalHeart.effectScope, 'cultivation');
assert.equal(normalHeart.femaleOnly, false);
assert.equal(normalHeart.dualCultivation, false);
assert.equal(normalHeart.potentialTier, 7);
assert.ok(normalHeart.effectProfile.cultivationGrowthBonusBps > 0);

const dualHeart = library.buildTechniqueDefinition({
  definitionId: 'techdef:heart-dual-001',
  name: '合元女心经',
  description: '女性 NPC 专属主修心法，另有双修场景修炼增益。',
  category: 'technique', subCategory: '主修心法',
  potentialTier: 7, qualityTier: 4,
  femaleOnly: true, dualCultivation: true, femaleNpcOnly: true,
  effectMode: 'state', effectScope: 'cultivation',
  createdAtWorldHours: 14,
});
assert.equal(dualHeart.effectProfile.dualCultivationGrowthBonusBps,
  dualHeart.effectProfile.cultivationGrowthBonusBps);
assert.equal(dualHeart.effectScope, 'cultivation');
assert.equal(dualHeart.femaleNpcOnly, true);

const femaleMovement = library.buildTechniqueDefinition({
  definitionId: 'techdef:female-move-001',
  name: '轻云步',
  description: '身法轻盈，提升闪避与移动。',
  category: 'technique', subCategory: '身法',
  potentialTier: 3, qualityTier: 3, femaleOnly: true,
  createdAtWorldHours: 15,
});
assert.equal(femaleMovement.femaleOnly, true);
assert.equal(femaleMovement.dualCultivation, false);
assert.equal(femaleMovement.effectMode, 'passive');
assert.ok(femaleMovement.effectProfile.movementSpeedBonusBps > 0);

const killing = library.buildTechniqueDefinition({
  definitionId: 'techdef:killing-001',
  name: '赤焰贯星式',
  description: '凝聚火元，对目标造成元素能量伤害。',
  category: 'technique', subCategory: '杀法',
  potentialTier: 4, qualityTier: 3,
  damageMode: 'energy', combatChannel: 'elemental_energy',
  elementalAffinity: ['火'], effectMode: 'active', effectScope: 'combat',
  createdAtWorldHours: 16,
});
assert.equal(killing.effectMode, 'active');
assert.equal(killing.combatChannel, 'elemental_energy');

const spiritDefense = library.buildTechniqueDefinition({
  definitionId: 'techdef:spirit-defense-001',
  name: '澄心护识诀',
  description: '稳固精神识海，降低精神伤害。',
  category: 'spirit_technique', subCategory: '精神防御',
  potentialTier: 5, qualityTier: 4,
  createdAtWorldHours: 17,
});
assert.ok(spiritDefense.effectProfile.internalDefenseBonusBps > 0);

const elementalDefense = library.buildTechniqueDefinition({
  definitionId: 'techdef:element-defense-001',
  name: '五行御元诀',
  description: '形成元素能量屏障。',
  category: 'spirit_technique', subCategory: '元素能量防御',
  potentialTier: 5, qualityTier: 4,
  createdAtWorldHours: 18,
});
assert.ok(elementalDefense.effectProfile.elementalDefenseBonusBps > 0);
assert.equal(elementalDefense.effectProfile.externalDefenseBonusBps, undefined);

const auxiliary = library.buildTechniqueDefinition({
  definitionId: 'techdef:aux-amplify-001',
  name: '聚元辅篇',
  description: '增幅修炼与战斗属性。',
  category: 'technique', subCategory: '辅助功法',
  potentialTier: 4, qualityTier: 3,
  effectKind: 'amplification', createdAtWorldHours: 19,
});
assert.ok(auxiliary.effectProfile.physicalDamageBonusBps > 0);

const dualAuxiliary = library.buildTechniqueDefinition({
  definitionId: 'techdef:aux-dual-001',
  name: '合元双修辅篇',
  description: '仅在双修场景提升双方修炼。',
  category: 'technique', subCategory: '辅助功法',
  potentialTier: 4, qualityTier: 3, effectKind: 'dualCultivation',
  createdAtWorldHours: 20,
});
assert.equal(dualAuxiliary.femaleOnly, true);
assert.equal(dualAuxiliary.femaleNpcOnly, true);
assert.equal(dualAuxiliary.effectScope, 'dual_scene');
assert.ok(dualAuxiliary.effectProfile.dualCultivationGrowthBonusBps > 0);

const longevity = library.buildTechniqueDefinition({
  definitionId: 'techdef:longevity-001',
  name: '延年续命篇',
  description: '延长修行者寿元。',
  category: 'secret_art', subCategory: '延寿',
  potentialTier: 8, qualityTier: 4,
  createdAtWorldHours: 21,
});
assert.equal(longevity.effectProfile.lifespanBonusDays, 2920);

const burst = library.buildTechniqueDefinition({
  definitionId: 'techdef:burst-001',
  name: '焚天一击',
  description: '将力量汇聚为一次爆发攻击。',
  category: 'secret_art', subCategory: '爆发绝招',
  potentialTier: 7, qualityTier: 4,
  damageMode: 'physical', combatChannel: 'physical',
  effectMode: 'active', effectScope: 'combat',
  createdAtWorldHours: 22,
});
assert.ok(burst.effectProfile.burstDamageBonusBps > 0);

assert.throws(() => library.buildTechniqueDefinition({
  definitionId: 'techdef:bad-aptitude-001', name: '错误资质术', description: '测试',
  category: 'secret_art', subCategory: '增强资质', potentialTier: 7, qualityTier: 4,
  minimumAptitudeTier: 6, createdAtWorldHours: 23,
}), /TECHNIQUE_LIBRARY_MINIMUM_APTITUDE_INVALID/);
assert.throws(() => library.buildTechniqueDefinition({
  definitionId: 'techdef:bad-channel-001', name: '错误杀法', description: '测试',
  category: 'technique', subCategory: '杀法', potentialTier: 4, qualityTier: 3,
  damageMode: 'physical', combatChannel: 'mental', createdAtWorldHours: 24,
}), /TECHNIQUE_DAMAGE_CHANNEL_MISMATCH/);
assert.throws(() => library.buildTechniqueDefinition({
  definitionId: 'techdef:bad-noncombat-001', name: '心法带攻击', description: '测试',
  category: 'technique', subCategory: '主修心法', potentialTier: 4, qualityTier: 3,
  damageMode: 'physical', combatChannel: 'physical', createdAtWorldHours: 25,
}), /TECHNIQUE_NON_COMBAT_TEMPLATE_HAS_ATTACK_PAYLOAD/);
assert.throws(() => library.buildTechniqueDefinition({
  definitionId: 'techdef:unsupported-scan-001', name: '探查术', description: '测试',
  category: 'spirit_technique', subCategory: '探查与屏蔽探查',
  potentialTier: 3, qualityTier: 2, createdAtWorldHours: 26,
}), /TECHNIQUE_TEMPLATE_NOT_REGISTERED/);

// An active-combat AbilityRecord may carry its authoritative channel only in
// effectProfile (for example a generated Secret Art burst) and omit the legacy
// damageMode projection. The ability-reference validator must derive the same
// canonical damageMode from that channel without changing runtime data.
const physicalBurstRuntime = {
  definitionId: burst.definitionId, definitionVersion: burst.definitionVersion,
  name: burst.name, description: burst.description, category: burst.category,
  subCategory: burst.subCategory, potentialTier: burst.potentialTier,
  qualityTier: burst.qualityTier, templateId: burst.templateId,
  templateVersion: burst.templateVersion, effectMode: burst.effectMode,
  effectScope: burst.effectScope, femaleOnly: burst.femaleOnly,
  dualCultivation: burst.dualCultivation, femaleNpcOnly: burst.femaleNpcOnly,
  minimumAptitudeTier: burst.minimumAptitudeTier ?? 1,
  elementalAffinity: [], effectProfile: { ...burst.effectProfile, combatChannel: 'physical' },
};
assert.equal(library.resolveAndValidateTechniqueAbilityReference([burst], physicalBurstRuntime), burst,
  'physical channel-only runtime ability must match its immutable definition');

const elementalKilling = library.buildTechniqueDefinition({
  definitionId: 'techdef:killing-channel-only-001',
  name: '赤焰贯星式', description: '凝聚火元，对目标造成元素能量伤害。',
  category: 'technique', subCategory: '杀法', potentialTier: 4, qualityTier: 3,
  damageMode: 'energy', combatChannel: 'elemental_energy', elementalAffinity: ['火'],
  effectMode: 'active', effectScope: 'combat', createdAtWorldHours: 23,
});
const elementalKillingRuntime = {
  definitionId: elementalKilling.definitionId, definitionVersion: elementalKilling.definitionVersion,
  name: elementalKilling.name, description: elementalKilling.description,
  category: elementalKilling.category, subCategory: elementalKilling.subCategory,
  potentialTier: elementalKilling.potentialTier, qualityTier: elementalKilling.qualityTier,
  templateId: elementalKilling.templateId, templateVersion: elementalKilling.templateVersion,
  effectMode: elementalKilling.effectMode, effectScope: elementalKilling.effectScope,
  femaleOnly: elementalKilling.femaleOnly, dualCultivation: elementalKilling.dualCultivation,
  femaleNpcOnly: elementalKilling.femaleNpcOnly, minimumAptitudeTier: elementalKilling.minimumAptitudeTier ?? 1,
  elementalAffinity: ['火'], effectProfile: { ...elementalKilling.effectProfile, combatChannel: 'elemental_energy' },
};
assert.equal(library.resolveAndValidateTechniqueAbilityReference([elementalKilling], elementalKillingRuntime), elementalKilling,
  'elemental-energy channel-only runtime ability must project to legacy energy damageMode');
const mentalAttack = library.buildTechniqueDefinition({
  definitionId: 'techdef:mental-channel-only-001',
  name: '定念攻心式', description: '以精神力量对目标形成攻击。',
  category: 'spirit_technique', subCategory: '精神攻击', potentialTier: 4, qualityTier: 3,
  damageMode: 'mental', combatChannel: 'mental',
  effectMode: 'active', effectScope: 'combat', createdAtWorldHours: 24,
});
const mentalAttackRuntime = {
  definitionId: mentalAttack.definitionId, definitionVersion: mentalAttack.definitionVersion,
  name: mentalAttack.name, description: mentalAttack.description,
  category: mentalAttack.category, subCategory: mentalAttack.subCategory,
  potentialTier: mentalAttack.potentialTier, qualityTier: mentalAttack.qualityTier,
  templateId: mentalAttack.templateId, templateVersion: mentalAttack.templateVersion,
  effectMode: mentalAttack.effectMode, effectScope: mentalAttack.effectScope,
  femaleOnly: mentalAttack.femaleOnly, dualCultivation: mentalAttack.dualCultivation,
  femaleNpcOnly: mentalAttack.femaleNpcOnly, minimumAptitudeTier: mentalAttack.minimumAptitudeTier ?? 1,
  elementalAffinity: [], effectProfile: { ...mentalAttack.effectProfile },
};
assert.equal(library.resolveAndValidateTechniqueAbilityReference([mentalAttack], mentalAttackRuntime), mentalAttack,
  'spirit-attack category must derive its canonical mental channel when the runtime record has no explicit damageMode/channel');


const validationErrors = library.validateTechniqueDefinitionRecord(normalHeart);
assert.deepEqual(validationErrors, []);
assert.ok(library.validateTechniqueDefinitionRecord({
  ...normalHeart,
  effectProfile: { ...normalHeart.effectProfile, cultivationGrowthBonusBps: 999_999 },
}).some(error => error.includes('effectProfile')),
  'a library record cannot carry arbitrary effect multipliers after initial construction');
assert.ok(library.validateTechniqueDefinitionRecord({
  ...normalHeart,
  templateId: 'technique.killing.v1',
}).some(error => error.includes('templateId')),
  'the immutable definition validator checks the template identity as well as the generated payload');
assert.ok(library.validateTechniqueDefinitionRecord({
  ...normalHeart,
  dualCultivation: true,
  femaleOnly: false,
  femaleNpcOnly: true,
}).length > 0,
  'invalid female/dual flags cannot be smuggled into a canonical definition');
const updatedDefinition = library.buildTechniqueDefinition({
  ...normalHeart,
  definitionVersion: 2,
  name: '九转归元心法修订',
  createdAtWorldHours: normalHeart.createdAtWorldHours,
  updatedAtWorldHours: 60,
});
assert.equal(updatedDefinition.updatedAtWorldHours, 60);
const resolved = library.resolveTechniqueDefinitionVersion([normalHeart, dualHeart], normalHeart.definitionId, 1);
assert.equal(resolved.definitionId, normalHeart.definitionId);
assert.equal(library.resolveTechniqueDefinitionVersion([normalHeart, { ...normalHeart }], normalHeart.definitionId, 1), null,
  'ambiguous duplicate version records fail closed');
const refs = library.collectTechniqueDefinitionReferences([
  { ownerType: 'character-ability', ownerId: 'character_001', value: { definitionId: normalHeart.definitionId, definitionVersion: 1 }, description: 'learned technique' },
  { ownerType: 'faction-course', ownerId: 'offer_001', value: { definitionId: dualHeart.definitionId, definitionVersion: 1 }, description: 'faction course' },
]);
assert.equal(refs.length, 2);
assert.equal(refs[0].definitionId, normalHeart.definitionId);
assert.throws(() => library.collectTechniqueDefinitionReferences([
  { ownerType: 'owned-book', ownerId: 'book_001', value: { definitionId: 'unknown', definitionVersion: 'bad' }, description: 'malformed reference' },
]), /TECHNIQUE_DEFINITION_REFERENCE_INVALID/,
'malformed references must block deletion scans instead of being silently omitted');
console.log('V390 canonical technique library definition and reference rules — PASS');
