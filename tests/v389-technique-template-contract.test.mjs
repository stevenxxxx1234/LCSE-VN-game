import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const templates = require('../.test-build/domain/techniqueTemplateRules.js');

const normalHeart = templates.resolveTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '主修心法',
});
assert.equal(normalHeart.effectMode, 'state');
assert.equal(normalHeart.effectScope, 'cultivation');
assert.equal(normalHeart.dualCultivation, false);
assert.equal(normalHeart.femaleOnly, false);

const ordinaryFemaleMovement = templates.resolveTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '身法', femaleOnly: true,
});
assert.equal(ordinaryFemaleMovement.femaleOnly, true);
assert.equal(ordinaryFemaleMovement.dualCultivation, false);
assert.equal(ordinaryFemaleMovement.femaleNpcOnly, false);
assert.equal(ordinaryFemaleMovement.effectMode, 'passive');
assert.equal(ordinaryFemaleMovement.effectScope, 'movement');

const dualAuxiliary = templates.resolveTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '辅助功法', effectKind: 'dualCultivation',
});
assert.equal(dualAuxiliary.dualCultivation, true);
assert.equal(dualAuxiliary.femaleOnly, true);
assert.equal(dualAuxiliary.femaleNpcOnly, true);
assert.equal(dualAuxiliary.effectScope, 'dual_scene');

const dualSecret = templates.resolveTechniqueDefinitionMetadata({
  category: 'secret_art', subCategory: '双修',
});
assert.equal(dualSecret.effectMode, 'state');
assert.equal(dualSecret.effectScope, 'dual_scene');
assert.equal(dualSecret.femaleNpcOnly, true);

const dualHeart = templates.resolveTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '主修心法',
  dualCultivation: true, femaleOnly: true, femaleNpcOnly: true,
});
assert.equal(dualHeart.effectMode, 'state');
assert.equal(dualHeart.effectScope, 'cultivation',
  'dual-marked main hearts retain ordinary self-cultivation scope; the dual modifier is a separate scene-only field');
assert.equal(dualHeart.dualCultivation, true);

assert.throws(() => templates.resolveTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '主修心法',
  dualCultivation: true, femaleOnly: false, femaleNpcOnly: true,
}), /必须显式同时声明女性专属/);
assert.throws(() => templates.resolveTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '主修心法',
  dualCultivation: true, femaleOnly: true, femaleNpcOnly: false,
}), /必须显式同时声明女性 NPC 专属/);
assert.throws(() => templates.resolveTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '主修心法', effectMode: 'active',
}), /模式与该类别模板不匹配/);
assert.throws(() => templates.resolveTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '防御', effectMode: 'active',
}), /模式与该类别模板不匹配/);
assert.throws(() => templates.resolveTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '防御', effectMode: 'state',
}), /模式与该类别模板不匹配/);
assert.throws(() => templates.resolveTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '主修心法', templateId: 'technique.killing.v1',
}), /模板身份与类别\/分支不一致/);
assert.throws(() => templates.resolveTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '主修心法', templateVersion: 99,
}), /模板结构版本不受支持/);
assert.throws(() => templates.resolveTechniqueDefinitionMetadata({
  category: 'spirit_technique', subCategory: '探查与屏蔽探查',
}), /TECHNIQUE_TEMPLATE_NOT_REGISTERED/);

const resolveMode = templates.resolveTechniqueEffectModeForAbility;
assert.equal(resolveMode({ category: 'technique', subCategory: '主修心法', effectMode: 'state' }), 'state');
assert.equal(resolveMode({ category: 'technique', subCategory: '辅助功法', effectKind: 'amplification', effectMode: 'state' }), 'state');
assert.equal(resolveMode({ category: 'technique', subCategory: '杀法', effectMode: 'active' }), 'active');
assert.equal(resolveMode({ category: 'technique', subCategory: '身法', effectMode: 'passive' }), 'passive');
assert.equal(resolveMode({ category: 'spirit_technique', subCategory: '精神攻击', effectMode: 'active' }), 'active');
assert.equal(resolveMode({ category: 'secret_art', subCategory: '爆发绝招', effectMode: 'passive' }), 'passive',
  'burst secret arts may select a passive execution profile when explicitly authored');
assert.equal(resolveMode({ category: 'technique', subCategory: '辅助功法', effectKind: 'amplification', effectMode: 'state', legacy: true }), 'passive',
  'legacy auxiliary records preserve established equipped/passive behavior despite a normalized projected mode');
assert.equal(resolveMode({ category: 'technique', subCategory: '杀法', legacy: true }), 'active');
assert.equal(resolveMode({ category: 'secret_art', subCategory: '双修', effectKind: 'dualCultivation', legacy: true }), 'state');

const validFemaleOnly = templates.validateTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '杀法',
  effectMode: 'active', effectScope: 'combat', femaleOnly: true,
});
assert.deepEqual(validFemaleOnly, [],
  'female-exclusive non-dual combat techniques remain valid ordinary combat techniques');
const invalidDualScope = templates.validateTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '辅助功法', effectKind: 'dualCultivation',
  effectMode: 'state', effectScope: 'combat', femaleOnly: true, dualCultivation: true, femaleNpcOnly: true,
});
assert.ok(invalidDualScope.length > 0, 'dual scene effects cannot be declared in combat scope');

console.log('V389 canonical technique template/mode/scope and female/dual invariants — PASS');
