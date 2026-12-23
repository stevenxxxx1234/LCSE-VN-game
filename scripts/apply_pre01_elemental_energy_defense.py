#!/usr/bin/env python3
"""Apply the bounded PRE-01 elemental-energy defense correction to exact R1 source.

This is deliberately an exact-anchor migration, not a text-wide heuristic.
It preserves TECHNIQUE_RULESET_V1 and legacy saves. Run against a clean
VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate source tree.
"""
from __future__ import annotations

import argparse
from pathlib import Path


def replace_once(text: str, old: str, new: str, label: str) -> str:
    count = text.count(old)
    if count == 0:
        if new in text:
            return text  # Idempotent re-run.
        raise RuntimeError(f"R1 source anchor not found: {label}")
    if count != 1:
        raise RuntimeError(f"R1 source anchor is ambiguous ({count} matches): {label}")
    return text.replace(old, new, 1)


def edit(root: Path, relative: str, edits: list[tuple[str, str, str]]) -> None:
    path = root / relative
    if not path.is_file():
        raise FileNotFoundError(path)
    text = path.read_text(encoding="utf-8")
    original = text
    for old, new, label in edits:
        text = replace_once(text, old, new, label)
    if text != original:
        path.write_text(text, encoding="utf-8", newline="\n")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path.cwd())
    args = parser.parse_args()
    root = args.root.resolve()

    edit(root, "types.ts", [
        (
            "    totalExternalDamageReduction: number;\n    totalInternalDamageReduction: number;\n",
            "    totalExternalDamageReduction: number;\n    totalInternalDamageReduction: number;\n"
            "    /** Optional for legacy saved CombatStats; ENERGY falls back to internal resistance. */\n"
            "    baseEnergyDamageReduction?: number;\n    totalEnergyDamageReduction?: number;\n",
            "CombatStats optional energy channel",
        )
    ])

    edit(root, "domain/techniqueRules.ts", [
        (
            "export const TECHNIQUE_RULESET_V1 = Object.freeze({",
            "export const TECHNIQUE_EFFECT_SCHEMA_VERSION = 2;\n\nexport const TECHNIQUE_RULESET_V1 = Object.freeze({",
            "independent effect schema version",
        ),
        (
            "  externalDefenseBonusBps: number;\n  internalDefenseBonusBps: number;\n",
            "  externalDefenseBonusBps: number;\n  internalDefenseBonusBps: number;\n  elementalDefenseBonusBps: number;\n",
            "runtime bonus interface",
        ),
        (
            "const profile: Record<string, number | string | boolean> = { techniqueRulesetVersion: TECHNIQUE_RULESET_V1.version };",
            "const profile: Record<string, number | string | boolean> = { techniqueRulesetVersion: TECHNIQUE_RULESET_V1.version, techniqueEffectSchemaVersion: TECHNIQUE_EFFECT_SCHEMA_VERSION };",
            "generated effect schema marker",
        ),
        (
            "if (input.category === 'spirit_technique' && input.subCategory === '元素能量防御') profile.externalDefenseBonusBps = combat;",
            "if (input.category === 'spirit_technique' && input.subCategory === '元素能量防御') profile.elementalDefenseBonusBps = combat;",
            "elemental defense profile channel",
        ),
        (
            "  'externalDefenseBonusBps', 'internalDefenseBonusBps', 'dodgeBonusBps',",
            "  'externalDefenseBonusBps', 'internalDefenseBonusBps', 'elementalDefenseBonusBps', 'dodgeBonusBps',",
            "additive runtime effect keys",
        ),
        (
            "    externalDefenseBonusBps: 0,\n    internalDefenseBonusBps: 0,",
            "    externalDefenseBonusBps: 0,\n    internalDefenseBonusBps: 0,\n    elementalDefenseBonusBps: 0,",
            "empty runtime bonus defaults",
        ),
        (
            "'techniqueRulesetVersion', 'techniqueEffectKind', 'genderRestriction'",
            "'techniqueRulesetVersion', 'techniqueEffectSchemaVersion', 'techniqueEffectKind', 'genderRestriction'",
            "effect profile schema allowlist",
        ),
        (
            "'externalDefenseBonusBps', 'internalDefenseBonusBps', 'dodgeBonusBps'",
            "'externalDefenseBonusBps', 'internalDefenseBonusBps', 'elementalDefenseBonusBps', 'dodgeBonusBps'",
            "effect profile numeric allowlist",
        ),
        (
            "  if (profile.techniqueRulesetVersion !== undefined && profile.techniqueRulesetVersion !== TECHNIQUE_RULESET_V1.version) errors.push('功法效果规则版本不受支持。');",
            "  if (profile.techniqueRulesetVersion !== undefined && profile.techniqueRulesetVersion !== TECHNIQUE_RULESET_V1.version) errors.push('功法效果规则版本不受支持。');\n"
            "  const effectSchemaVersion = profile.techniqueEffectSchemaVersion;\n"
            "  if (effectSchemaVersion !== undefined && effectSchemaVersion !== 1 && effectSchemaVersion !== TECHNIQUE_EFFECT_SCHEMA_VERSION) errors.push('功法效果结构版本不受支持。');\n"
            "  if (profile.elementalDefenseBonusBps !== undefined\n"
            "    && (category !== 'spirit_technique' || subCategory !== '元素能量防御' || effectSchemaVersion !== TECHNIQUE_EFFECT_SCHEMA_VERSION)) {\n"
            "    errors.push('元素能量防御字段仅允许出现在 V2 精神功法元素能量防御模板中。');\n"
            "  }",
            "schema version and field scope validation",
        ),
    ])

    # Add an old-save compatibility adapter to the runtime projection.
    technique_path = root / "domain/techniqueRules.ts"
    text = technique_path.read_text(encoding="utf-8")
    old_loop = """    if (profile.techniqueEffectKind === 'dualCultivation' && !isFemaleGenderLabel(character.gender)) continue;
    const activeSlot = techniqueLoadoutSlotForAbility(ability);
    for (const key of ADDITIVE_EFFECT_KEYS) {
      // Killing methods are active attacks, not passive character-wide buffs.
      // Their mastery modifier is consumed by combatAbilityExecutor only when
      // this exact AbilityRecord is executed. Equipping multiple killing arts
      // must never stack their damage onto every physical/energy/mental attack.
      if (activeSlot === 'killing' && key === 'combatDamageBonusBps') continue;
      result[key] = Math.min(TECHNIQUE_RULESET_V1.maxCombinedRuntimeBonusBps, result[key] + safeProfileNumber(profile, key));
    }
"""
    new_loop = """    if (profile.techniqueEffectKind === 'dualCultivation' && !isFemaleGenderLabel(character.gender)) continue;
    const activeSlot = techniqueLoadoutSlotForAbility(ability);
    const isElementalDefense = ability.category === 'spirit_technique' && ability.subCategory === '元素能量防御';
    const isV2Profile = profile.techniqueEffectSchemaVersion === TECHNIQUE_EFFECT_SCHEMA_VERSION;
    for (const key of ADDITIVE_EFFECT_KEYS) {
      // Killing methods are active attacks, not passive character-wide buffs.
      // Their mastery modifier is consumed by combatAbilityExecutor only when
      // this exact AbilityRecord is executed. Equipping multiple killing arts
      // must never stack their damage onto every physical/energy/mental attack.
      if (activeSlot === 'killing' && key === 'combatDamageBonusBps') continue;
      // R1 legacy elemental-defense profiles wrote this channel into the
      // physical external-defense field. Re-project that value to ENERGY only.
      if (isElementalDefense && key === 'externalDefenseBonusBps') {
        if (!isV2Profile) {
          result.elementalDefenseBonusBps = Math.min(TECHNIQUE_RULESET_V1.maxCombinedRuntimeBonusBps,
            result.elementalDefenseBonusBps + safeProfileNumber(profile, 'externalDefenseBonusBps'));
        }
        continue;
      }
      if (isElementalDefense && key === 'elementalDefenseBonusBps' && !isV2Profile) continue;
      result[key] = Math.min(TECHNIQUE_RULESET_V1.maxCombinedRuntimeBonusBps, result[key] + safeProfileNumber(profile, key));
    }
"""
    if old_loop in text:
        text = text.replace(old_loop, new_loop, 1)
    elif new_loop not in text:
        raise RuntimeError("R1 source anchor not found: technique runtime additive projection")
    # Legacy rows without a ruleset version keep authored values and do not get
    # incorrectly stamped as V2 before the compatibility adapter runs.
    old_hydration = """    if (profile.techniqueRulesetVersion === undefined) {
      profile = record(createTechniqueEffectProfile({ category: String(ability.category), subCategory: String(ability.subCategory), tier: Number(ability.tier), qualityTier: Number(ability.qualityTier), proficiency: Number(ability.proficiency), techniqueEffectKind: profile.techniqueEffectKind as TechniqueEffectKind | undefined }));
    } else if (profile.techniqueRulesetVersion !== TECHNIQUE_RULESET_V1.version) continue;
"""
    new_hydration = """    if (profile.techniqueRulesetVersion === undefined) {
      // Preserve legacy authored values while filling missing defaults. Do not
      // stamp schema v2 onto a hydrated legacy profile: the adapter below must
      // still recognize its old elemental-defense storage field.
      const legacyDefaults = record(createTechniqueEffectProfile({ category: String(ability.category), subCategory: String(ability.subCategory), tier: Number(ability.tier), qualityTier: Number(ability.qualityTier), proficiency: Number(ability.proficiency), techniqueEffectKind: profile.techniqueEffectKind as TechniqueEffectKind | undefined }));
      delete legacyDefaults.techniqueEffectSchemaVersion;
      profile = { ...legacyDefaults, ...profile, techniqueRulesetVersion: TECHNIQUE_RULESET_V1.version };
    } else if (profile.techniqueRulesetVersion !== TECHNIQUE_RULESET_V1.version) continue;
"""
    if old_hydration in text:
        text = text.replace(old_hydration, new_hydration, 1)
    elif new_hydration not in text:
        raise RuntimeError("R1 source anchor not found: legacy effect profile hydration")
    technique_path.write_text(text, encoding="utf-8", newline="\n")

    edit(root, "domain/numericCalculationRules.ts", [
        (
            "  const totalInternalDamageReduction = baseInternalDamageReduction + equipInternalDR\n    + baseInternalDamageReduction * techniqueBonuses.internalDefenseBonusBps / 10_000;",
            "  const totalInternalDamageReduction = baseInternalDamageReduction + equipInternalDR\n    + baseInternalDamageReduction * techniqueBonuses.internalDefenseBonusBps / 10_000;\n"
            "  // Elemental-energy defense is distinct; absent an explicit technique,\n"
            "  // its baseline remains exactly the legacy internal-resistance value.\n"
            "  const baseEnergyDamageReduction = baseInternalDamageReduction + equipInternalDR;\n"
            "  const totalEnergyDamageReduction = baseEnergyDamageReduction\n"
            "    + baseInternalDamageReduction * (techniqueBonuses.internalDefenseBonusBps + techniqueBonuses.elementalDefenseBonusBps) / 10_000;",
            "calculated elemental-energy resistance",
        ),
        (
            "    totalExternalDamageReduction, totalInternalDamageReduction,\n    totalExternalHealth, totalInternalHealth,",
            "    totalExternalDamageReduction, totalInternalDamageReduction,\n    baseEnergyDamageReduction, totalEnergyDamageReduction,\n    totalExternalHealth, totalInternalHealth,",
            "projected CombatStats energy fields",
        ),
    ])

    edit(root, "services/combatCalculator.ts", [
        (
            "  const resistance = Math.max(0, finiteStat(isPhysical ? statsD.totalExternalDamageReduction : statsD.totalInternalDamageReduction, 'defender.damageReduction'));",
            "  const energyResistance = statsD.totalEnergyDamageReduction ?? statsD.totalInternalDamageReduction;\n"
            "  const resistance = Math.max(0, finiteStat(isPhysical ? statsD.totalExternalDamageReduction : isMental ? statsD.totalInternalDamageReduction : energyResistance, 'defender.damageReduction'));",
            "damage-type-specific resistance selection",
        )
    ])

    # Add deterministic regression coverage for profile shape, legacy hydration,
    # numeric projection, and actual damage-channel resolution.
    test_path = root / "tests/v335-technique-runtime.test.mjs"
    test_text = test_path.read_text(encoding="utf-8")
    test_text = replace_once(test_text,
        "const combatExecutor = require('../.test-build/domain/combatAbilityExecutor.js');\n",
        "const combatExecutor = require('../.test-build/domain/combatAbilityExecutor.js');\nconst { resolveBasicAttack } = require('../.test-build/services/combatCalculator.js');\n",
        "V335 combat resolver import")
    test_text = replace_once(test_text,
        "assert.equal(heartProfile.techniqueRulesetVersion, 1);\n",
        "assert.equal(heartProfile.techniqueRulesetVersion, 1);\nassert.equal(heartProfile.techniqueEffectSchemaVersion, technique.TECHNIQUE_EFFECT_SCHEMA_VERSION);\n",
        "V335 effect schema assertion")
    test_addition = """assert.ok(trainedCombatStats.totalDodgeRate > untrainedCombatStats.totalDodgeRate);

const elementalDefenseV2Profile = technique.createTechniqueEffectProfile({ category: 'spirit_technique', subCategory: '元素能量防御', tier: 3, qualityTier: 2, proficiency: 50 });
assert.ok(elementalDefenseV2Profile.elementalDefenseBonusBps > 0, 'V2 elemental-energy defense writes to its own effect channel');
assert.equal(elementalDefenseV2Profile.externalDefenseBonusBps, undefined, 'V2 elemental-energy defense does not populate physical external defense');
assert.equal(technique.validateTechniqueEffectProfile('spirit_technique', '元素能量防御', elementalDefenseV2Profile).length, 0);
assert.ok(technique.validateTechniqueEffectProfile('technique', '防御', { ...elementalDefenseV2Profile }).length > 0,
  'elemental-energy channel is rejected on non-elemental-defense categories');
const legacyElementalDefense = { ...elementalDefenseV2Profile, techniqueEffectSchemaVersion: undefined,
  elementalDefenseBonusBps: undefined, externalDefenseBonusBps: 900 };
const legacyElementalBonuses = technique.resolveTechniqueRuntimeBonuses({ ...baseCharacter,
  skills: [{ id: 'legacy_energy_def', category: 'spirit_technique', subCategory: '元素能量防御', tier: 3, qualityTier: 2, proficiency: 50, effectProfile: legacyElementalDefense }],
  activeTechniqueLoadout: { schemaVersion: 1, killing: [], movement: [], defense: ['legacy_energy_def'], auxiliary: [], secretArt: [] } });
assert.equal(legacyElementalBonuses.externalDefenseBonusBps, 0, 'legacy elemental-defense value no longer leaks into physical resistance');
assert.equal(legacyElementalBonuses.elementalDefenseBonusBps, 900, 'legacy external field is safely adapted to energy resistance');
const energyDefenseSkills = [{ id: 'energy_def_1', category: 'spirit_technique', subCategory: '元素能量防御', tier: 3, qualityTier: 2, proficiency: 50, effectProfile: elementalDefenseV2Profile }];
const noEnergyDefenseStats = numeric.calculateCombatStats({ ...baseCharacter, combatStats: fullCombatStats, skills: [] });
const energyDefenseStats = numeric.calculateCombatStats({ ...baseCharacter, combatStats: fullCombatStats, skills: energyDefenseSkills,
  activeTechniqueLoadout: { schemaVersion: 1, killing: [], movement: [], defense: ['energy_def_1'], auxiliary: [], secretArt: [] } });
assert.equal(noEnergyDefenseStats.totalEnergyDamageReduction, noEnergyDefenseStats.totalInternalDamageReduction,
  'without an explicit elemental technique energy resistance equals the previous internal-defense baseline');
assert.ok(energyDefenseStats.totalEnergyDamageReduction > noEnergyDefenseStats.totalEnergyDamageReduction);
assert.equal(energyDefenseStats.totalExternalDamageReduction, noEnergyDefenseStats.totalExternalDamageReduction,
  'elemental-energy defense does not raise physical external resistance');
assert.equal(energyDefenseStats.totalInternalDamageReduction, noEnergyDefenseStats.totalInternalDamageReduction,
  'elemental-energy defense does not raise mental internal resistance');
const bareCombatStats = { totalExternalHealth: 1000, totalInternalHealth: 1000, totalHitRate: 100, totalDodgeRate: 0,
  totalPhysicalDamage: 100, totalEnergyDamage: 100, totalMentalDamage: 100, totalExternalDamageReduction: 50,
  totalInternalDamageReduction: 25, totalDodge: 0, totalCriticalRate: 0, totalCriticalDamage: 0 };
const testAttacker = { characterId: 'energy_test_attacker', name: '测试攻击者', combatStats: bareCombatStats, combatStatus: 'alive' };
const makeDefender = (stats, damageType) => ({ characterId: 'energy_test_defender_' + damageType, name: '测试防御者', combatStats: stats,
  combatStatus: 'alive', combatResources: { currentExternalHealth: 1000, currentInternalHealth: 1000 } });
const attack = (defenderStats, damageType, commandId = 'energy-channel-hit-0') => resolveBasicAttack({ commandId, damageType,
  attacker: testAttacker, defender: makeDefender(defenderStats, damageType) });
const energyStrike = attack(energyDefenseStats, '能量伤害');
const energyBaselineStrike = attack(noEnergyDefenseStats, '能量伤害');
const mentalStrike = attack(energyDefenseStats, '精神伤害');
const mentalBaselineStrike = attack(noEnergyDefenseStats, '精神伤害');
const physicalStrike = attack(energyDefenseStats, '物理伤害');
const physicalBaselineStrike = attack(noEnergyDefenseStats, '物理伤害');
assert.ok(energyStrike.hit && energyBaselineStrike.hit && mentalStrike.hit && mentalBaselineStrike.hit && physicalStrike.hit && physicalBaselineStrike.hit,
  'channel comparisons use the same deterministic hit fixture');
assert.ok(energyStrike.damage < energyBaselineStrike.damage, 'elemental-energy resistance reduces only ENERGY damage');
assert.equal(mentalStrike.damage, mentalBaselineStrike.damage, 'mental damage continues to use internal resistance only');
assert.equal(physicalStrike.damage, physicalBaselineStrike.damage, 'physical damage continues to use external resistance only');
"""
    test_text = replace_once(test_text,
        "assert.ok(trainedCombatStats.totalDodgeRate > untrainedCombatStats.totalDodgeRate);\n",
        test_addition,
        "V335 elemental-energy regression assertions")
    test_path.write_text(test_text, encoding="utf-8", newline="\n")

    print("PRE-01 elemental-energy defense correction applied. Run test:v335-technique-runtime and the protected regression suite.")


if __name__ == "__main__":
    main()
