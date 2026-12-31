import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const lib = require('../.test-build/domain/techniqueLibraryRules.js');
const rules = require('../.test-build/domain/techniqueRules.js');
const templates = require('../.test-build/domain/techniqueTemplateRules.js');
const base = { name:'范例功法', description:'按确定性模板生成数值。', potentialTier:5, qualityTier:3, createdAtWorldHours:24 };
const build = (id, category, subCategory, extra={}) => lib.buildTechniqueDefinition({
  ...base, definitionId:`techdef:v406:${id}`, category, subCategory, ...extra,
});
const growth = rules.calculateTechniqueMasteryBonusBps({tier:5,qualityTier:3,kind:'growth'});
const combat = rules.calculateTechniqueMasteryBonusBps({tier:5,qualityTier:3,kind:'combat'});
assert.equal(growth,1360);
assert.equal(combat,800);

const heart=build('heart','technique','主修心法');
assert.equal(heart.effectMode,'state'); assert.equal(heart.effectScope,'cultivation');
assert.equal(heart.effectProfile.cultivationGrowthBonusBps,growth);
assert.equal(heart.effectProfile.combatDamageBonusBps,undefined);
const spirit=build('spirit','spirit_technique','精神修炼');
assert.equal(spirit.effectMode,'state'); assert.equal(spirit.effectScope,'spirit_cultivation');
assert.equal(spirit.effectProfile.spiritGrowthBonusBps,growth);
const killing=build('kill','technique','杀法',{damageMode:'physical',combatChannel:'physical'});
assert.equal(killing.effectMode,'active'); assert.equal(killing.effectProfile.combatDamageBonusBps,combat);
assert.equal(killing.effectProfile.combatChannel,'physical');
const elementKill=build('element-kill','technique','杀法',{damageMode:'energy',combatChannel:'elemental_energy',elementalAffinity:['火']});
assert.equal(elementKill.effectProfile.combatChannel,'elemental_energy');
const spiritAttack=build('spirit-attack','spirit_technique','精神攻击',{damageMode:'energy',combatChannel:'mental'});
assert.equal(spiritAttack.damageMode,'energy');
assert.equal(spiritAttack.effectProfile.combatChannel,'mental');
assert.equal(spiritAttack.effectProfile.mentalDamageBonusBps,combat);
const hybridKill=build('hybrid-kill','technique','杀法',{damageMode:'hybrid',combatChannel:'hybrid',physicalRatio:.6,energyRatio:.4});
assert.equal(hybridKill.effectProfile.physicalRatio,.6); assert.equal(hybridKill.effectProfile.energyRatio,.4);

const movement=build('movement','technique','身法');
assert.equal(movement.effectMode,'passive'); assert.equal(movement.effectScope,'movement');
assert.equal(movement.effectProfile.dodgeBonusBps,combat);
assert.equal(movement.effectProfile.movementSpeedBonusBps,combat);
assert.equal(movement.effectProfile.escapeSpeedBonusBps,combat);
const femaleMovement=build('female-movement','technique','身法',{femaleOnly:true});
assert.equal(femaleMovement.femaleOnly,true); assert.equal(femaleMovement.dualCultivation,false);
assert.equal(femaleMovement.effectProfile.genderRestriction,undefined);
const defense=build('body-defense','technique','防御');
assert.equal(defense.effectMode,'passive'); assert.equal(defense.effectProfile.externalDefenseBonusBps,combat);
assert.equal(build('spirit-defense','spirit_technique','精神防御').effectProfile.internalDefenseBonusBps,combat);
assert.equal(build('element-defense','spirit_technique','元素能量防御').effectProfile.elementalDefenseBonusBps,combat);

const auxAmp=build('aux-amp','technique','辅助功法',{effectKind:'amplification'});
assert.equal(auxAmp.effectScope,'general_runtime');
assert.equal(auxAmp.effectProfile.physicalDamageBonusBps,combat);
assert.equal(auxAmp.effectProfile.energyDamageBonusBps,combat);
assert.equal(auxAmp.effectProfile.mentalDamageBonusBps,combat);
assert.equal(auxAmp.effectProfile.hitBonusBps,combat/2);
const auxEscape=build('aux-escape','technique','辅助功法',{effectKind:'escape',potentialTier:6});
const auxEscapeCombat=rules.calculateTechniqueMasteryBonusBps({tier:6,qualityTier:3,kind:'combat'});
assert.equal(auxEscape.effectScope,'movement'); assert.equal(auxEscape.effectProfile.movementSpeedBonusBps,auxEscapeCombat);
assert.equal(auxEscape.effectProfile.flightSpeedBonusBps,auxEscapeCombat);
const auxLife=build('aux-life','technique','辅助功法',{effectKind:'longevity'});
assert.equal(auxLife.effectProfile.lifespanBonusBps,combat);
const auxMind=build('aux-mind','technique','辅助功法',{effectKind:'enlightenment'});
assert.equal(auxMind.effectProfile.enlightenmentGrowthBonusBps,growth);
const auxDual=build('aux-dual','technique','辅助功法',{effectKind:'dualCultivation',femaleOnly:true,dualCultivation:true,femaleNpcOnly:true});
assert.equal(auxDual.effectScope,'dual_scene'); assert.equal(auxDual.effectProfile.dualCultivationGrowthBonusBps,growth);
assert.equal(auxDual.effectProfile.genderRestriction,'female-npc-only');
assert.equal(auxDual.effectProfile.combatDamageBonusBps,undefined);

const dualHeart=build('dual-heart','technique','主修心法',{femaleOnly:true,dualCultivation:true,femaleNpcOnly:true});
assert.equal(dualHeart.effectScope,'cultivation');
assert.equal(dualHeart.effectProfile.cultivationGrowthBonusBps,growth);
assert.equal(dualHeart.effectProfile.dualCultivationGrowthBonusBps,growth);

const secretPotent=Math.min(7500,combat*2);
const secretAmp=build('secret-amp','secret_art','增幅秘术');
assert.equal(secretAmp.effectProfile.physicalDamageBonusBps,secretPotent);
const secretEscape=build('secret-escape','secret_art','遁法秘术');
assert.equal(secretEscape.effectProfile.movementSpeedBonusBps,secretPotent);
const secretLife=build('secret-life','secret_art','延寿');
assert.equal(secretLife.effectProfile.lifespanBonusBps,secretPotent);
assert.equal(secretLife.effectProfile.lifespanBonusDays,1825);
const secretDual=build('secret-dual','secret_art','双修',{femaleOnly:true,dualCultivation:true,femaleNpcOnly:true});
assert.equal(secretDual.effectScope,'dual_scene');
assert.equal(secretDual.effectProfile.dualCultivationGrowthBonusBps,Math.min(7500,growth*2));
assert.equal(secretDual.effectProfile.combatDamageBonusBps,undefined);
assert.equal(build('secret-mind','secret_art','悟性秘术').effectProfile.enlightenmentGrowthBonusBps,Math.min(7500,growth*2));
assert.equal(build('secret-aptitude','secret_art','增强资质').effectProfile.aptitudeGrowthBonusBps,Math.min(7500,growth*2));
const burst=build('burst-active','secret_art','爆发绝招',{effectMode:'active',damageMode:'hybrid',combatChannel:'hybrid',physicalRatio:.7,energyRatio:.3});
assert.equal(burst.effectMode,'active');
assert.equal(burst.effectProfile.burstDamageBonusBps,Math.min(10000,secretPotent*2));
const burstState=build('burst-state','secret_art','爆发绝招',{effectMode:'state'});
assert.equal(burstState.effectMode,'state'); assert.equal(burstState.effectProfile.combatChannel,undefined);
assert.equal(burstState.effectProfile.burstDamageBonusBps,secretPotent*2);
const burstPassive=build('burst-passive','secret_art','爆发绝招',{effectMode:'passive'});
assert.equal(burstPassive.effectMode,'passive'); assert.equal(burstPassive.effectProfile.combatChannel,undefined);

assert.equal(rules.calculateTechniqueMasteryBonusBps({tier:12,qualityTier:5,proficiency:100,kind:'growth'}),3280);
assert.equal(rules.calculateTechniqueMasteryBonusBps({tier:12,qualityTier:5,proficiency:100,kind:'combat'}),1860);
assert.ok(rules.calculateTechniqueMasteryBonusBps({tier:12,qualityTier:5,proficiency:100,kind:'growth'}) <= rules.TECHNIQUE_RULESET_V1.maxGrowthBonusBps);
assert.ok(rules.calculateTechniqueMasteryBonusBps({tier:12,qualityTier:5,proficiency:100,kind:'combat'}) <= rules.TECHNIQUE_RULESET_V1.maxCombatBonusBps);
assert.ok(templates.validateTechniqueDefinitionMetadata({category:'technique',subCategory:'身法',dualCultivation:true,femaleOnly:true,femaleNpcOnly:true}).some(x=>x.includes('不允许双修标记')));
assert.ok(templates.validateTechniqueDefinitionMetadata({category:'technique',subCategory:'主修心法',dualCultivation:true,femaleOnly:true,femaleNpcOnly:true,effectMode:'active',effectScope:'cultivation'}).some(x=>x.includes('纯状态模式')));
assert.ok(templates.validateTechniqueDefinitionMetadata({category:'technique',subCategory:'杀法',effectMode:'passive',effectScope:'combat'}).some(x=>x.includes('主动/被动/纯状态模式')));

const matrixFamilies = [
  { id:'main-heart', category:'technique', subCategory:'主修心法', mode:'state', scope:'cultivation', dual:false, extra:{} },
  { id:'main-heart-dual', category:'technique', subCategory:'主修心法', mode:'state', scope:'cultivation', dual:true, extra:{dualCultivation:true,femaleNpcOnly:true} },
  { id:'kill-physical', category:'technique', subCategory:'杀法', mode:'active', scope:'combat', dual:false, extra:{damageMode:'physical',combatChannel:'physical'} },
  { id:'kill-energy', category:'technique', subCategory:'杀法', mode:'active', scope:'combat', dual:false, extra:{damageMode:'energy',combatChannel:'elemental_energy',elementalAffinity:['火']} },
  { id:'kill-mental', category:'technique', subCategory:'杀法', mode:'active', scope:'combat', dual:false, extra:{damageMode:'energy',combatChannel:'mental'} },
  { id:'movement', category:'technique', subCategory:'身法', mode:'passive', scope:'movement', dual:false, extra:{} },
  { id:'defense', category:'technique', subCategory:'防御', mode:'passive', scope:'combat', dual:false, extra:{} },
  { id:'spirit-practice', category:'spirit_technique', subCategory:'精神修炼', mode:'state', scope:'spirit_cultivation', dual:false, extra:{} },
  { id:'spirit-attack', category:'spirit_technique', subCategory:'精神攻击', mode:'active', scope:'combat', dual:false, extra:{damageMode:'mental',combatChannel:'mental'} },
  { id:'spirit-defense', category:'spirit_technique', subCategory:'精神防御', mode:'passive', scope:'combat', dual:false, extra:{} },
  { id:'element-defense', category:'spirit_technique', subCategory:'元素能量防御', mode:'passive', scope:'combat', dual:false, extra:{} },
  { id:'aux-amplification', category:'technique', subCategory:'辅助功法', mode:'state', scope:'general_runtime', dual:false, extra:{effectKind:'amplification'} },
  { id:'aux-escape', category:'technique', subCategory:'辅助功法', mode:'state', scope:'movement', dual:false, extra:{effectKind:'escape'} },
  { id:'aux-longevity', category:'technique', subCategory:'辅助功法', mode:'state', scope:'general_runtime', dual:false, extra:{effectKind:'longevity'} },
  { id:'aux-dual', category:'technique', subCategory:'辅助功法', mode:'state', scope:'dual_scene', dual:true, extra:{effectKind:'dualCultivation',dualCultivation:true,femaleNpcOnly:true} },
  { id:'aux-enlightenment', category:'technique', subCategory:'辅助功法', mode:'state', scope:'general_runtime', dual:false, extra:{effectKind:'enlightenment'} },
  { id:'secret-amplification', category:'secret_art', subCategory:'增幅秘术', mode:'state', scope:'general_runtime', dual:false, extra:{effectKind:'amplification'} },
  { id:'secret-escape', category:'secret_art', subCategory:'遁法秘术', mode:'state', scope:'movement', dual:false, extra:{effectKind:'escape'} },
  { id:'secret-longevity', category:'secret_art', subCategory:'延寿', mode:'state', scope:'general_runtime', dual:false, extra:{effectKind:'longevity'} },
  { id:'secret-dual', category:'secret_art', subCategory:'双修', mode:'state', scope:'dual_scene', dual:true, extra:{effectKind:'dualCultivation',dualCultivation:true,femaleNpcOnly:true} },
  { id:'secret-enlightenment', category:'secret_art', subCategory:'悟性秘术', mode:'state', scope:'general_runtime', dual:false, extra:{effectKind:'enlightenment'} },
  { id:'secret-aptitude', category:'secret_art', subCategory:'增强资质', mode:'state', scope:'general_runtime', dual:false, extra:{effectKind:'aptitude'} },
  { id:'burst-active', category:'secret_art', subCategory:'爆发绝招', mode:'active', scope:'combat', dual:false, extra:{effectKind:'burst',effectMode:'active',damageMode:'hybrid',combatChannel:'hybrid',physicalRatio:.5,energyRatio:.5} },
  { id:'burst-passive', category:'secret_art', subCategory:'爆发绝招', mode:'passive', scope:'combat', dual:false, extra:{effectKind:'burst',effectMode:'passive'} },
  { id:'burst-state', category:'secret_art', subCategory:'爆发绝招', mode:'state', scope:'combat', dual:false, extra:{effectKind:'burst',effectMode:'state'} },
];
let matrixCount = 0;
for (const family of matrixFamilies) {
  for (let tier = 1; tier <= 12; tier += 1) {
    for (let quality = 1; quality <= 5; quality += 1) {
      const definition = build(`matrix-${family.id}-t${tier}-q${quality}`, family.category, family.subCategory, {
        ...family.extra, potentialTier: tier, qualityTier: quality, femaleOnly: true,
        ...(family.dual ? { dualCultivation: true, femaleNpcOnly: true } : {}),
      });
      assert.equal(definition.potentialTier, tier);
      assert.equal(definition.qualityTier, quality);
      assert.equal(definition.effectMode, family.mode, family.id);
      assert.equal(definition.effectScope, family.scope, family.id);
      assert.equal(definition.femaleOnly, true);
      assert.equal(definition.dualCultivation, family.dual);
      assert.equal(definition.femaleNpcOnly, family.dual);
      assert.equal(definition.templateVersion, templates.TECHNIQUE_TEMPLATE_SCHEMA_VERSION);
      assert.equal(templates.validateTechniqueDefinitionMetadata({
        category: definition.category, subCategory: definition.subCategory, effectKind: definition.effectKind,
        templateId: definition.templateId, templateVersion: definition.templateVersion, effectMode: definition.effectMode,
        effectScope: definition.effectScope, femaleOnly: definition.femaleOnly, dualCultivation: definition.dualCultivation,
        femaleNpcOnly: definition.femaleNpcOnly,
      }).length, 0, family.id);
      const profile = definition.effectProfile;
      assert.ok(profile && typeof profile === 'object', family.id);
      for (const [key, value] of Object.entries(profile)) {
        if (key.endsWith('Bps')) {
          assert.ok(Number.isInteger(value) && value >= 0 && value <= rules.TECHNIQUE_RULESET_V1.maxCombinedRuntimeBonusBps,
            `${family.id} t${tier} q${quality} ${key} bounded`);
        }
        if (key.endsWith('Ratio')) assert.ok(typeof value === 'number' && value >= 0 && value <= 1, `${family.id} ${key} ratio bounded`);
        if (key.endsWith('Days')) assert.ok(Number.isInteger(value) && value > 0, `${family.id} ${key} positive integer`);
      }
      if (family.dual) {
        assert.ok(profile.dualCultivationGrowthBonusBps > 0, family.id);
        assert.equal(profile.combatDamageBonusBps, undefined, family.id);
        assert.equal(profile.physicalDamageBonusBps, undefined, family.id);
        assert.equal(profile.energyDamageBonusBps, undefined, family.id);
        assert.equal(profile.mentalDamageBonusBps, undefined, family.id);
        assert.equal(profile.combatChannel, undefined, family.id);
        if (family.id === 'main-heart-dual') assert.ok(profile.cultivationGrowthBonusBps > 0);
      } else {
        assert.equal(profile.dualCultivationGrowthBonusBps, undefined, family.id);
      }
      matrixCount += 1;
    }
  }
}
assert.equal(matrixCount, matrixFamilies.length * 12 * 5);
assert.equal(rules.TECHNIQUE_RULESET_V1.version, 1);
assert.equal(rules.TECHNIQUE_EFFECT_SCHEMA_VERSION, 2);
for (let quality = 1; quality <= 5; quality += 1) {
  let previousGrowth = 0, previousCombat = 0;
  for (let tier = 1; tier <= 12; tier += 1) {
    const growthValue = rules.calculateTechniqueMasteryBonusBps({ tier, qualityTier: quality, proficiency: 100, kind:'growth' });
    const combatValue = rules.calculateTechniqueMasteryBonusBps({ tier, qualityTier: quality, proficiency: 100, kind:'combat' });
    assert.ok(growthValue >= previousGrowth, `growth monotonic at quality ${quality}, tier ${tier}`);
    assert.ok(combatValue >= previousCombat, `combat monotonic at quality ${quality}, tier ${tier}`);
    previousGrowth = growthValue; previousCombat = combatValue;
  }
}
console.log(`V406 exhaustive ${matrixCount} family × tier × quality numeric template matrix — PASS`);

console.log('V406 all-template deterministic numeric branches and mode boundaries — PASS');
