import { isFemaleGenderLabel } from './genderRules';
import {
  resolveTechniqueEffectModeForAbility,
  type TechniqueEffectMode,
} from './techniqueTemplateRules';
import { isTechniqueProgressionCategory, resolveTechniqueCapabilityCeiling, resolveTechniqueRuntimeState, type TechniqueCapabilityContext, type TechniqueProgressionRecord } from './techniqueProgressionRules';

/** Versioned, deterministic rules for technique loadout and runtime effects. */
/** Version of the typed technique effect payload; separate from numeric balance. */
export const TECHNIQUE_EFFECT_SCHEMA_VERSION = 2 as const;

export const TECHNIQUE_RULESET_V1 = Object.freeze({
  id: 'technique-runtime-v1',
  version: 1,
  baseMultiplierBps: 10_000,
  maxGrowthBonusBps: 5_000,
  baseGrowthBonusBps: 300,
  growthPerTierBps: 220,
  growthPerQualityBps: 90,
  growthPerProficiencyPointBps: 2,
  maxCombatBonusBps: 2_500,
  baseCombatBonusBps: 200,
  combatPerTierBps: 120,
  combatPerQualityBps: 60,
  combatPerProficiencyPointBps: 1,
  maxCombinedRuntimeBonusBps: 30_000,
} as const);

export type TechniqueEffectKind = 'amplification' | 'escape' | 'longevity' | 'dualCultivation' | 'enlightenment' | 'aptitude' | 'burst';
export const TECHNIQUE_EFFECT_KINDS: readonly TechniqueEffectKind[] = Object.freeze([
  'amplification', 'escape', 'longevity', 'dualCultivation', 'enlightenment', 'aptitude', 'burst',
]);
export type TechniqueRuntimeSlot = 'cultivation' | 'spirit' | 'defense' | 'movement' | 'auxiliary' | 'killing' | 'secretArt';
export type TechniqueLoadoutSlot = 'killing' | 'movement' | 'defense' | 'auxiliary' | 'secretArt';
export interface TechniqueLoadoutV1 {
  schemaVersion: 1;
  killing: string[];
  movement: string[];
  defense: string[];
  auxiliary: string[];
  secretArt: string[];
}

export interface TechniqueRuntimeBonuses {
  cultivationGrowthBonusBps: number;
  elementalDefenseBonusBps: number;
  spiritGrowthBonusBps: number;
  externalDefenseBonusBps: number;
  internalDefenseBonusBps: number;
  dodgeBonusBps: number;
  physicalDamageBonusBps: number;
  energyDamageBonusBps: number;
  mentalDamageBonusBps: number;
  hitBonusBps: number;
  externalHealthBonusBps: number;
  internalHealthBonusBps: number;
  escapeSpeedBonusBps: number;
  movementSpeedBonusBps: number;
  flightSpeedBonusBps: number;
  lifespanBonusBps: number;
  dualCultivationGrowthBonusBps: number;
  enlightenmentGrowthBonusBps: number;
  aptitudeGrowthBonusBps: number;
  burstDamageBonusBps: number;
  combatDamageBonusBps: number;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function boundedInt(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isInteger(value) ? Math.max(min, Math.min(max, value)) : fallback;
}
function safeId(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0; }

export function techniqueEffectKindForAbility(category: string, subCategory: string, requested?: unknown): TechniqueEffectKind | null {
  if (category === 'technique' && subCategory === '辅助功法') {
    if (requested === undefined) return 'amplification';
    return TECHNIQUE_EFFECT_KINDS.slice(0, 5).includes(requested as TechniqueEffectKind)
      ? requested as TechniqueEffectKind : null;
  }
  if (category === 'secret_art') {
    const mapped: Record<string, TechniqueEffectKind> = {
      '增幅秘术': 'amplification', '遁法秘术': 'escape', '延寿': 'longevity', '双修': 'dualCultivation',
      '悟性秘术': 'enlightenment', '增强资质': 'aptitude', '爆发绝招': 'burst',
    };
    const expected = mapped[subCategory];
    if (!expected) return null;
    return requested === undefined || requested === expected ? expected : null;
  }
  return null;
}

/**
 * Resolves the execution mode from versioned technique metadata.
 * Unversioned saves use the explicit legacy mapping; a legacy normalized mode
 * projection is never mistaken for authored mode authority.
 */
export function isExplicitTechniqueModeForAbility(ability: Record<string, unknown>): boolean {
  if (ability.techniqueModeOrigin === 'explicit-template') return true;
  if (ability.techniqueModeOrigin === 'legacy-default') return false;
  return ability.effectMode !== undefined || ability.templateId !== undefined || ability.templateVersion !== undefined;
}

export function resolveTechniqueModeForAbility(ability: Record<string, unknown>): TechniqueEffectMode | null {
  if (!isTechniqueProgressionCategory(ability.category)) return null;
  const profile = record(ability.effectProfile);
  return resolveTechniqueEffectModeForAbility({
    category: String(ability.category),
    subCategory: String(ability.subCategory || ''),
    effectKind: profile.techniqueEffectKind,
    effectMode: ability.effectMode,
    dualCultivation: ability.dualCultivation === true,
    legacy: !isExplicitTechniqueModeForAbility(ability),
  });
}

export function techniqueRuntimeSlotForAbility(ability: Record<string, unknown>): TechniqueRuntimeSlot | null {
  const category = ability.category;
  const sub = ability.subCategory;
  if (category === 'technique' && sub === '主修心法') return 'cultivation';
  // Existing combat abilities are part of the same Character.skills catalog.
  // Classify them by their established domain subcategory so passive movement
  // and defense do not get mixed into the active attack loadout.
  if (category === 'combat' && ['兵器', '徒手', '元素攻防', '能量攻防', '精神攻防'].includes(String(sub))) return 'killing';
  if (category === 'combat' && sub === '身法') return 'movement';
  if (category === 'combat' && sub === '防御') return 'defense';
  if (category === 'spirit_technique' && sub === '精神修炼') return 'spirit';
  if ((category === 'technique' && sub === '防御')
    || (category === 'spirit_technique' && ['精神防御', '元素能量防御'].includes(String(sub)))) return 'defense';
  if (category === 'technique' && sub === '身法') return 'movement';
  if (category === 'technique' && sub === '辅助功法') return 'auxiliary';
  if ((category === 'technique' && sub === '杀法') || (category === 'spirit_technique' && sub === '精神攻击')) return 'killing';
  if (category === 'secret_art' && !!techniqueEffectKindForAbility(String(category), String(sub), record(ability.effectProfile).techniqueEffectKind)) return 'secretArt';
  return null;
}

export function techniqueLoadoutSlotForAbility(ability: Record<string, unknown>): TechniqueLoadoutSlot | null {
  const profile = record(ability.effectProfile);
  const dualOnly = ability.dualCultivation === true || ability.subCategory === '双修'
    || profile.techniqueEffectKind === 'dualCultivation';
  if (dualOnly) return null;
  const mode = resolveTechniqueModeForAbility(ability);
  if (isExplicitTechniqueModeForAbility(ability) && mode !== 'active' && mode !== 'passive') return null;
  const slot = techniqueRuntimeSlotForAbility(ability);
  return slot === 'killing' || slot === 'movement' || slot === 'defense' || slot === 'auxiliary' || slot === 'secretArt' ? slot : null;
}

export function emptyTechniqueLoadout(): TechniqueLoadoutV1 {
  return { schemaVersion: 1, killing: [], movement: [], defense: [], auxiliary: [], secretArt: [] };
}

export function normalizeTechniqueLoadout(raw: unknown, skills: readonly unknown[], legacy: {
  activeCultivationMethodId?: unknown; activeDefenseTechniqueId?: unknown; activeMovementTechniqueId?: unknown;
} = {}): TechniqueLoadoutV1 {
  const source = record(raw);
  const byId = new Map<string, Record<string, unknown>>();
  for (const skill of skills) {
    const row = record(skill);
    if (safeId(row.id) && !byId.has(row.id)) byId.set(row.id, row);
  }
  const result = emptyTechniqueLoadout();
  const fieldFor: Record<TechniqueLoadoutSlot, string> = {
    killing: 'killing', movement: 'movement', defense: 'defense', auxiliary: 'auxiliary', secretArt: 'secretArt',
  };
  for (const slot of Object.keys(fieldFor) as TechniqueLoadoutSlot[]) {
    const values = Array.isArray(source[fieldFor[slot]]) ? source[fieldFor[slot]] as unknown[] : [];
    const seen = new Set<string>();
    for (const id of values) {
      if (!safeId(id) || seen.has(id)) continue;
      const ability = byId.get(id);
      if (!ability || techniqueLoadoutSlotForAbility(ability) !== slot) continue;
      seen.add(id); result[slot].push(id);
      if (result[slot].length >= 13) break;
    }
  }
  const addLegacy = (id: unknown, expected: TechniqueLoadoutSlot) => {
    if (!safeId(id)) return;
    const ability = byId.get(id);
    if (!ability || techniqueLoadoutSlotForAbility(ability) !== expected || result[expected].includes(id)) return;
    result[expected].unshift(id);
  };
  addLegacy(legacy.activeDefenseTechniqueId, 'defense');
  addLegacy(legacy.activeMovementTechniqueId, 'movement');
  const oldCultivationId = legacy.activeCultivationMethodId;
  if (safeId(oldCultivationId)) {
    const oldAbility = byId.get(oldCultivationId);
    if (oldAbility && techniqueLoadoutSlotForAbility(oldAbility) === 'auxiliary') addLegacy(oldCultivationId, 'auxiliary');
  }
  return result;
}

export function getTechniqueExtraSlotCapacity(enlightenmentTier: unknown): number {
  const tier = typeof enlightenmentTier === 'number' && Number.isInteger(enlightenmentTier)
    ? Math.max(0, Math.min(12, enlightenmentTier)) : 0;
  return tier;
}

export function countTechniqueExtraSlots(loadout: TechniqueLoadoutV1): number {
  return (['killing', 'movement', 'defense', 'auxiliary', 'secretArt'] as const)
    .reduce((sum, slot) => sum + Math.max(0, loadout[slot].length - 1), 0);
}

export function validateTechniqueLoadout(loadout: TechniqueLoadoutV1, skills: readonly unknown[], enlightenmentTier: unknown, enforceExtraCapacity = true): string[] {
  const errors: string[] = [];
  if (!loadout || loadout.schemaVersion !== 1) return ['功法装备方案版本无效。'];
  const seen = new Set<string>();
  for (const slot of ['killing', 'movement', 'defense', 'auxiliary', 'secretArt'] as const) {
    if (!Array.isArray(loadout[slot]) || loadout[slot].length > 13) { errors.push(`${slot} 装备列表无效。`); continue; }
    for (const id of loadout[slot]) {
      if (!safeId(id) || seen.has(id)) { errors.push('同一功法不能重复装备或跨类别装备。'); continue; }
      seen.add(id);
      const matches = skills.filter(raw => record(raw).id === id);
      if (matches.length !== 1 || techniqueLoadoutSlotForAbility(record(matches[0])) !== slot) {
        errors.push(`功法 ${id} 与装备类别不匹配。`);
        continue;
      }
      const ability = record(matches[0]);
      const eligibilityTier = ability.progressionModelVersion === 2 ? ability.potentialTier : ability.tier;
      if (ability.category === 'secret_art' && ['增强资质', '爆发绝招'].includes(String(ability.subCategory))
        && (!(Number.isInteger(eligibilityTier) && Number(eligibilityTier) >= 7)
          || !(Number.isInteger(ability.qualityTier) && Number(ability.qualityTier) >= 4))) {
        errors.push('增强资质与爆发绝招必须达到七阶及以上且品质紫色及以上，不能装备低阶或低品质记录。');
      }
    }
  }
  const extra = countTechniqueExtraSlots(loadout);
  const capacity = getTechniqueExtraSlotCapacity(enlightenmentTier);
  if (enforceExtraCapacity && extra > capacity) errors.push(`悟性不足：当前悟性最多解锁 ${capacity} 个额外功法槽，当前已使用 ${extra} 个。`);
  return errors;
}

export function calculateTechniqueMasteryBonusBps(input: { tier: number; qualityTier: number; proficiency?: number; kind: 'growth' | 'combat' }): number {
  const tier = boundedInt(input.tier, 1, 1, 12);
  const quality = boundedInt(input.qualityTier, 1, 1, 5);
  const proficiency = typeof input.proficiency === 'number' && Number.isFinite(input.proficiency)
    ? Math.max(0, Math.min(100, input.proficiency)) : 0;
  const rules = TECHNIQUE_RULESET_V1;
  const raw = input.kind === 'growth'
    ? rules.baseGrowthBonusBps + (tier - 1) * rules.growthPerTierBps + (quality - 1) * rules.growthPerQualityBps + proficiency * rules.growthPerProficiencyPointBps
    : rules.baseCombatBonusBps + (tier - 1) * rules.combatPerTierBps + (quality - 1) * rules.combatPerQualityBps + proficiency * rules.combatPerProficiencyPointBps;
  return Math.max(0, Math.min(input.kind === 'growth' ? rules.maxGrowthBonusBps : rules.maxCombatBonusBps, Math.floor(raw)));
}

/** Creates versioned effects whose fields have deterministic consumers in the current engine. */
export function createTechniqueEffectProfile(input: {
  category: string; subCategory: string; tier: number; qualityTier: number; proficiency?: number;
  combatChannel?: string; physicalRatio?: number; energyRatio?: number; techniqueEffectKind?: TechniqueEffectKind;
  dualCultivation?: boolean;
}): Record<string, number | string | boolean> {
  const profile: Record<string, number | string | boolean> = {
    techniqueRulesetVersion: TECHNIQUE_RULESET_V1.version,
    techniqueEffectSchemaVersion: TECHNIQUE_EFFECT_SCHEMA_VERSION,
  };
  const growth = calculateTechniqueMasteryBonusBps({ tier: input.tier, qualityTier: input.qualityTier, proficiency: input.proficiency, kind: 'growth' });
  const combat = calculateTechniqueMasteryBonusBps({ tier: input.tier, qualityTier: input.qualityTier, proficiency: input.proficiency, kind: 'combat' });
  if (input.category === 'technique' && input.subCategory === '主修心法') profile.cultivationGrowthBonusBps = growth;
  if (input.category === 'technique' && input.subCategory === '主修心法' && input.dualCultivation === true) {
    // A dual-marked female heart keeps ordinary cultivation growth and a
    // separate scene-only multiplier; both use the frozen growth rule pack.
    profile.dualCultivationGrowthBonusBps = growth;
    profile.genderRestriction = 'female-npc-only';
  }
  if (input.category === 'spirit_technique' && input.subCategory === '精神修炼') profile.spiritGrowthBonusBps = growth;
  if ((input.category === 'technique' || input.category === 'combat') && input.subCategory === '防御') profile.externalDefenseBonusBps = combat;
  if (input.category === 'spirit_technique' && input.subCategory === '精神防御') profile.internalDefenseBonusBps = combat;
  if (input.category === 'spirit_technique' && input.subCategory === '元素能量防御') profile.elementalDefenseBonusBps = combat;
  if ((input.category === 'technique' || input.category === 'combat') && input.subCategory === '身法') {
    profile.dodgeBonusBps = combat;
    profile.movementSpeedBonusBps = combat;
    profile.escapeSpeedBonusBps = combat;
  }
  if (input.category === 'technique' && input.subCategory === '杀法') profile.combatDamageBonusBps = combat;
  if (input.category === 'spirit_technique' && input.subCategory === '精神攻击') profile.combatDamageBonusBps = combat;
  const effectKind = techniqueEffectKindForAbility(input.category, input.subCategory, input.techniqueEffectKind);
  if (effectKind) {
    profile.techniqueEffectKind = effectKind;
    const potent = input.category === 'secret_art' ? Math.min(7_500, combat * 2) : combat;
    switch (effectKind) {
      case 'amplification':
        profile.physicalDamageBonusBps = potent;
        profile.energyDamageBonusBps = potent;
        profile.mentalDamageBonusBps = potent;
        profile.dodgeBonusBps = Math.floor(potent / 2);
        profile.hitBonusBps = Math.floor(potent / 2);
        profile.externalHealthBonusBps = Math.floor(potent / 2);
        profile.internalHealthBonusBps = Math.floor(potent / 2);
        profile.externalDefenseBonusBps = Math.floor(potent / 2);
        profile.internalDefenseBonusBps = Math.floor(potent / 2);
        break;
      case 'escape':
        profile.movementSpeedBonusBps = potent;
        profile.escapeSpeedBonusBps = potent;
        if (input.tier >= 6) profile.flightSpeedBonusBps = potent;
        break;
      case 'longevity':
        profile.lifespanBonusBps = Math.min(5_000, potent);
        // Secret longevity arts also carry a deterministic one-time grant.
        // A user-authored insight value may override this tier-based default.
        if (input.category === 'secret_art' && input.subCategory === '延寿') {
          profile.lifespanBonusDays = Math.min(36_500, Math.max(365, Math.floor(input.tier) * 365));
        }
        break;
      case 'dualCultivation':
        profile.dualCultivationGrowthBonusBps = Math.min(7_500, input.category === 'secret_art' ? growth * 2 : growth);
        profile.genderRestriction = 'female-npc-only';
        break;
      case 'enlightenment':
        profile.enlightenmentGrowthBonusBps = Math.min(7_500, input.category === 'secret_art' ? growth * 2 : growth);
        break;
      case 'aptitude':
        profile.aptitudeGrowthBonusBps = Math.min(7_500, growth * 2);
        break;
      case 'burst':
        profile.burstDamageBonusBps = Math.min(10_000, potent * 2);
        break;
    }
  }
  if (input.combatChannel) profile.combatChannel = input.combatChannel;
  if (typeof input.physicalRatio === 'number' && Number.isFinite(input.physicalRatio)) profile.physicalRatio = input.physicalRatio;
  if (typeof input.energyRatio === 'number' && Number.isFinite(input.energyRatio)) profile.energyRatio = input.energyRatio;
  return profile;
}

function safeProfileNumber(profile: Record<string, unknown>, key: string, max: number = TECHNIQUE_RULESET_V1.maxCombinedRuntimeBonusBps): number {
  const value = profile[key];
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(max, Math.floor(value))) : 0;
}

const DERIVED_TECHNIQUE_EFFECT_KEYS = [
  'cultivationGrowthBonusBps', 'spiritGrowthBonusBps',
  'externalDefenseBonusBps', 'internalDefenseBonusBps', 'elementalDefenseBonusBps', 'dodgeBonusBps',
  'physicalDamageBonusBps', 'energyDamageBonusBps', 'mentalDamageBonusBps',
  'hitBonusBps', 'externalHealthBonusBps', 'internalHealthBonusBps',
  'escapeSpeedBonusBps', 'movementSpeedBonusBps', 'flightSpeedBonusBps',
  'lifespanBonusBps', 'dualCultivationGrowthBonusBps',
  'enlightenmentGrowthBonusBps', 'aptitudeGrowthBonusBps',
  'burstDamageBonusBps', 'combatDamageBonusBps', 'lifespanBonusDays',
] as const;

/**
 * Non-mutating effect projection shared by V1 legacy and V2 techniques.
 * Legacy rows retain their saved tier/profile on disk, but their derived effects
 * are capped by current cultivation/spirit capability. Existing lower authored
 * values remain lower; stale higher numeric payloads cannot bypass the cap.
 */
export function resolveTechniqueEffectProfileAtRuntime(
  ability: Record<string, unknown>,
  context: TechniqueCapabilityContext,
): Record<string, unknown> {
  if (!isTechniqueProgressionCategory(ability.category)) return record(ability.effectProfile);
  const saved = record(ability.effectProfile);
  if (ability.progressionModelVersion !== undefined
    && ability.progressionModelVersion !== 2) return {};
  if (saved.techniqueRulesetVersion !== undefined
    && saved.techniqueRulesetVersion !== TECHNIQUE_RULESET_V1.version) return {};
  if (saved.techniqueEffectSchemaVersion !== undefined
    && saved.techniqueEffectSchemaVersion !== TECHNIQUE_EFFECT_SCHEMA_VERSION) return {};

  let effectiveRuntimeTier: number;
  let effectiveProficiency: number;
  if (ability.progressionModelVersion === 2) {
    try {
      const state = resolveTechniqueRuntimeState(ability as unknown as TechniqueProgressionRecord, context);
      effectiveRuntimeTier = state.effectiveRuntimeTier;
      effectiveProficiency = state.proficiency;
    } catch {
      return {};
    }
  } else {
    const storedTier = boundedInt(ability.tier, 0, 1, 12);
    if (storedTier < 1) return {};
    const potentialTier = boundedInt(ability.potentialTier, storedTier, storedTier, 12);
    const capabilityCeiling = resolveTechniqueCapabilityCeiling(ability.category, context);
    effectiveRuntimeTier = Math.min(storedTier, potentialTier, capabilityCeiling);
    if (effectiveRuntimeTier < 1) return {};
    const rawProficiency = ability.proficiency;
    effectiveProficiency = typeof rawProficiency === 'number' && Number.isFinite(rawProficiency)
      ? Math.max(0, Math.min(100, rawProficiency)) : 0;
  }

  // V1 incorrectly stored 元素能量防御 in the physical/external field.
  // Project that legacy value to its own energy channel before recalculation;
  // the old stored profile remains untouched and the external field is removed
  // by the derived-field allowlist below.
  const legacySaved = { ...saved };
  if (ability.category === 'spirit_technique' && ability.subCategory === '元素能量防御'
    && typeof legacySaved.elementalDefenseBonusBps !== 'number'
    && typeof legacySaved.externalDefenseBonusBps === 'number') {
    legacySaved.elementalDefenseBonusBps = legacySaved.externalDefenseBonusBps;
    delete legacySaved.externalDefenseBonusBps;
  }
  const generated = createTechniqueEffectProfile({
    category: String(ability.category),
    subCategory: String(ability.subCategory),
    tier: effectiveRuntimeTier,
    qualityTier: boundedInt(ability.qualityTier, 1, 1, 5),
    proficiency: effectiveProficiency,
    techniqueEffectKind: saved.techniqueEffectKind as TechniqueEffectKind | undefined,
    dualCultivation: ability.dualCultivation === true
      || record(ability.effectProfile).dualCultivation === true,
    combatChannel: typeof saved.combatChannel === 'string' ? saved.combatChannel : undefined,
    physicalRatio: typeof saved.physicalRatio === 'number' ? saved.physicalRatio : undefined,
    energyRatio: typeof saved.energyRatio === 'number' ? saved.energyRatio : undefined,
  });
  const result: Record<string, unknown> = { ...legacySaved, ...generated };
  for (const key of DERIVED_TECHNIQUE_EFFECT_KEYS) {
    const generatedValue = generated[key];
    if (typeof generatedValue !== 'number' || !Number.isFinite(generatedValue)) {
      delete result[key];
      continue;
    }
    const savedValue = legacySaved[key];
    result[key] = typeof savedValue === 'number' && Number.isFinite(savedValue)
      ? Math.max(0, Math.min(savedValue, generatedValue))
      : generatedValue;
  }
  return result;
}

function resolveSelectedBonus(
  skills: readonly unknown[], selectedId: unknown, expectedSlot: TechniqueRuntimeSlot, key: string,
  context: TechniqueCapabilityContext, gender: unknown,
): number {
  if (!safeId(selectedId)) return 0;
  const matches = skills.filter(raw => record(raw).id === selectedId);
  if (matches.length !== 1) return 0;
  const ability = record(matches[0]);
  if (resolveTechniqueModeForAbility(ability) !== 'state') return 0;
  const dualMarked = ability.dualCultivation === true || ability.subCategory === '双修'
    || record(ability.effectProfile).techniqueEffectKind === 'dualCultivation';
  const femaleOnly = ability.femaleOnly === true || dualMarked;
  if (femaleOnly && !isFemaleGenderLabel(gender)) return 0;
  if ((ability.femaleNpcOnly === true || dualMarked) && !isFemaleGenderLabel(gender)) return 0;
  if (techniqueRuntimeSlotForAbility(ability) !== expectedSlot) return 0;
  const profile = resolveTechniqueEffectProfileAtRuntime(ability, context);
  if (profile.techniqueRulesetVersion !== TECHNIQUE_RULESET_V1.version) return 0;
  return safeProfileNumber(profile, key,
    key.includes('Growth') ? TECHNIQUE_RULESET_V1.maxGrowthBonusBps : TECHNIQUE_RULESET_V1.maxCombatBonusBps);
}

const ADDITIVE_EFFECT_KEYS = [
  'externalDefenseBonusBps', 'internalDefenseBonusBps', 'elementalDefenseBonusBps',
  'dodgeBonusBps', 'physicalDamageBonusBps', 'energyDamageBonusBps',
  'mentalDamageBonusBps', 'hitBonusBps', 'externalHealthBonusBps', 'internalHealthBonusBps', 'escapeSpeedBonusBps',
  'movementSpeedBonusBps', 'flightSpeedBonusBps', 'lifespanBonusBps',
  'enlightenmentGrowthBonusBps', 'aptitudeGrowthBonusBps', 'burstDamageBonusBps', 'combatDamageBonusBps',
] as const;

export function resolveTechniqueRuntimeBonuses(character: Record<string, unknown>): TechniqueRuntimeBonuses {
  const skills = Array.isArray(character.skills) ? character.skills : [];
  const stats = record(character.combatStats);
  const rawEnlightenmentTier = record(stats.enlightenment).tier;
  const context: TechniqueCapabilityContext = {
    cultivationTier: Number(record(stats.cultivationLevel).tier),
    spiritTier: Number(record(stats.spirit).tier ?? 0),
    enlightenmentTier: Number.isInteger(rawEnlightenmentTier) && Number(rawEnlightenmentTier) >= 0
      ? Number(rawEnlightenmentTier) : 1,
  };
  const result: TechniqueRuntimeBonuses = {
    cultivationGrowthBonusBps: resolveSelectedBonus(skills, character.activeCultivationMethodId, 'cultivation', 'cultivationGrowthBonusBps', context, character.gender),
    spiritGrowthBonusBps: resolveSelectedBonus(skills, character.activeSpiritMethodId, 'spirit', 'spiritGrowthBonusBps', context, character.gender),
    externalDefenseBonusBps: 0,
    internalDefenseBonusBps: 0,
    elementalDefenseBonusBps: 0,
    dodgeBonusBps: 0,
    physicalDamageBonusBps: 0, energyDamageBonusBps: 0, mentalDamageBonusBps: 0, hitBonusBps: 0,
    externalHealthBonusBps: 0, internalHealthBonusBps: 0, escapeSpeedBonusBps: 0, movementSpeedBonusBps: 0,
    flightSpeedBonusBps: 0, lifespanBonusBps: 0, dualCultivationGrowthBonusBps: 0,
    enlightenmentGrowthBonusBps: 0, aptitudeGrowthBonusBps: 0, burstDamageBonusBps: 0, combatDamageBonusBps: 0,
  };
  const loadout = record(character.activeTechniqueLoadout);
  const byId = new Map<string, Record<string, unknown>>();
  for (const raw of skills) {
    const ability = record(raw);
    if (safeId(ability.id) && !byId.has(ability.id)) byId.set(ability.id, ability);
  }
  const selectedIds = new Set<string>();
  // Explicit pure-state techniques apply once acquired. Primary heart and spirit
  // cultivation remain selected-method effects; dual-marked records are scene-only.
  for (const raw of skills) {
    const ability = record(raw);
    if (!safeId(ability.id) || !isExplicitTechniqueModeForAbility(ability)
      || resolveTechniqueModeForAbility(ability) !== 'state') continue;
    const dualMarked = ability.dualCultivation === true || ability.subCategory === '双修'
      || record(ability.effectProfile).techniqueEffectKind === 'dualCultivation';
    const selectedMethod = ability.category === 'technique' && ability.subCategory === '主修心法'
      || ability.category === 'spirit_technique' && ability.subCategory === '精神修炼';
    if (!dualMarked && !selectedMethod) selectedIds.add(String(ability.id));
  }
  // The first ability in each of the five categories occupies its free base slot.
  // All subsequent selections share one enlightenment-tier budget, rather than
  // receiving five independent sets of twelve slots.
  let remainingExtraSlots = getTechniqueExtraSlotCapacity(record(character.combatStats).enlightenment
    ? record(record(character.combatStats).enlightenment).tier : 0);
  if (loadout.schemaVersion === 1) {
    for (const slot of ['killing', 'movement', 'defense', 'auxiliary', 'secretArt'] as const) {
      const values = Array.isArray(loadout[slot]) ? loadout[slot] as unknown[] : [];
      let acceptedInCategory = 0;
      for (const id of values) {
        if (!safeId(id) || selectedIds.has(id)) continue;
        const ability = byId.get(id);
        if (!ability || techniqueLoadoutSlotForAbility(ability) !== slot) continue;
        if (acceptedInCategory > 0) {
          if (remainingExtraSlots <= 0) continue;
          remainingExtraSlots -= 1;
        }
        selectedIds.add(id);
        acceptedInCategory += 1;
      }
    }
  } else {
    // Legacy single-slot selections remain effective for pre-loadout saves and old callers.
    for (const id of [character.activeDefenseTechniqueId, character.activeMovementTechniqueId]) if (safeId(id)) selectedIds.add(id);
  }
  for (const id of selectedIds) {
    const ability = byId.get(id);
    if (!ability) continue;
    const explicitMode = isExplicitTechniqueModeForAbility(ability);
    const effectMode = resolveTechniqueModeForAbility(ability);
    const dualMarkedForMode = ability.dualCultivation === true || ability.subCategory === '双修'
      || record(ability.effectProfile).techniqueEffectKind === 'dualCultivation';
    const explicitState = explicitMode && effectMode === 'state' && !dualMarkedForMode
      && !(ability.category === 'technique' && ability.subCategory === '主修心法')
      && !(ability.category === 'spirit_technique' && ability.subCategory === '精神修炼');
    if (explicitMode && !effectMode) continue;
    if (explicitMode && effectMode === 'active') continue;
    if (!explicitState && !techniqueLoadoutSlotForAbility(ability)) continue;
    // These two high-order secret arts are invalid in old/tampered saves unless
    // both gates are met. Learning and equipment paths enforce the same rule.
    const v2 = ability.progressionModelVersion === 2;
    const techniqueProgressionCategory = isTechniqueProgressionCategory(ability.category);
    const secretPotentialTier = v2 ? ability.potentialTier : ability.tier;
    if (ability.category === 'secret_art' && ['增强资质', '爆发绝招'].includes(String(ability.subCategory))
      && (!(Number.isInteger(secretPotentialTier) && Number(secretPotentialTier) >= 7)
        || !(Number.isInteger(ability.qualityTier) && Number(ability.qualityTier) >= 4))) continue;
    let profile = techniqueProgressionCategory
      ? resolveTechniqueEffectProfileAtRuntime(ability, context)
      : record(ability.effectProfile);
    if (!techniqueProgressionCategory && profile.techniqueRulesetVersion === undefined) {
      profile = record(createTechniqueEffectProfile({ category: String(ability.category), subCategory: String(ability.subCategory), tier: Number(ability.tier), qualityTier: Number(ability.qualityTier), proficiency: Number(ability.proficiency), techniqueEffectKind: profile.techniqueEffectKind as TechniqueEffectKind | undefined }));
    } else if (profile.techniqueRulesetVersion !== TECHNIQUE_RULESET_V1.version) continue;
    const dualMarked = ability.dualCultivation === true || ability.subCategory === '双修'
      || profile.techniqueEffectKind === 'dualCultivation';
    const dualMainHeart = dualMarked && ability.category === 'technique' && ability.subCategory === '主修心法';
    // Dual auxiliary/secret arts are absent from ordinary passive projections.
    // A dual-marked main heart is the documented exception: its ordinary
    // cultivation growth remains active, while its separate dual field is not.
    if (dualMarked && !dualMainHeart) continue;
    const femaleOnly = ability.femaleOnly === true || dualMarked;
    if (femaleOnly && !isFemaleGenderLabel(character.gender)) continue;
    const activeSlot = techniqueLoadoutSlotForAbility(ability);
    for (const key of ADDITIVE_EFFECT_KEYS) {
      // Killing methods are active attacks, not passive character-wide buffs.
      // Their mastery modifier is consumed by combatAbilityExecutor only when
      // this exact AbilityRecord is executed. Equipping multiple killing arts
      // must never stack their damage onto every physical/energy/mental attack.
      if (activeSlot === 'killing' && key === 'combatDamageBonusBps') continue;
      // A pure-state modifier may affect broad stats, but a per-ability attack
      // multiplier belongs to its active combat command and cannot leak globally.
      if (explicitMode && effectMode === 'state' && key === 'combatDamageBonusBps') continue;
      result[key] = Math.min(TECHNIQUE_RULESET_V1.maxCombinedRuntimeBonusBps, result[key] + safeProfileNumber(profile, key));
    }
  }
  return result;
}

/**
 * Dual-cultivation bonuses are scene-scoped, never passive character growth.
 * The caller must supply only explicitly selected scene abilities and an
 * authoritative female-NPC eligibility result. V2 records additionally
 * require the current capability context so their effects cannot use potential
 * rank as an execution rank.
 */
export function resolveDualCultivationSceneBonusBps(
  abilities: readonly unknown[],
  eligibleFemaleNpc: boolean,
  context?: TechniqueCapabilityContext,
): number {
  if (!eligibleFemaleNpc || !context) return 0;
  let total = 0;
  for (const raw of abilities) {
    const ability = record(raw);
    const profile = record(resolveTechniqueEffectProfileAtRuntime(ability, context));
    if (profile.techniqueRulesetVersion !== undefined
      && profile.techniqueRulesetVersion !== TECHNIQUE_RULESET_V1.version) continue;
    const isDualMainHeart = ability.category === 'technique'
      && ability.subCategory === '主修心法' && ability.dualCultivation === true;
    const isDualAuxiliary = ability.category === 'technique'
      && ability.subCategory === '辅助功法' && profile.techniqueEffectKind === 'dualCultivation';
    const isDualSecretArt = ability.category === 'secret_art'
      && ability.subCategory === '双修' && profile.techniqueEffectKind === 'dualCultivation';
    if (!(isDualMainHeart || isDualAuxiliary || isDualSecretArt)
      || profile.genderRestriction !== 'female-npc-only') continue;
    const value = profile.dualCultivationGrowthBonusBps;
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
      total = Math.min(15_000, total + Math.min(7_500, value));
    }
  }
  return total;
}

export function isTechniqueAttackCategory(category: unknown, subCategory: unknown, effectProfile?: unknown): boolean {
  const profile = record(effectProfile);
  return category === 'combat' && ['兵器', '徒手', '元素攻防', '能量攻防', '精神攻防'].includes(String(subCategory))
    || category === 'technique' && subCategory === '杀法'
    || category === 'spirit_technique' && subCategory === '精神攻击'
    || category === 'secret_art' && subCategory === '爆发绝招' && profile.combatChannel !== 'utility';
}

export function validateTechniqueEffectProfile(category: string, subCategory: string, value: unknown): string[] {
  const profile = record(value);
  const errors: string[] = [];
  const allowed = new Set([
    'techniqueRulesetVersion', 'techniqueEffectSchemaVersion', 'techniqueEffectKind', 'genderRestriction', 'cultivationGrowthBonusBps', 'spiritGrowthBonusBps',
    'externalDefenseBonusBps', 'internalDefenseBonusBps', 'elementalDefenseBonusBps',
    'dodgeBonusBps', 'combatChannel', 'physicalRatio', 'energyRatio',
    'lifespanBonusDays', 'physicalDamageBonusBps', 'energyDamageBonusBps', 'mentalDamageBonusBps', 'hitBonusBps',
    'externalHealthBonusBps', 'internalHealthBonusBps', 'escapeSpeedBonusBps', 'movementSpeedBonusBps', 'flightSpeedBonusBps',
    'lifespanBonusBps', 'dualCultivationGrowthBonusBps', 'enlightenmentGrowthBonusBps', 'aptitudeGrowthBonusBps',
    'burstDamageBonusBps', 'combatDamageBonusBps',
  ]);
  for (const key of Object.keys(profile)) if (key.startsWith('technique') || key.endsWith('BonusBps') || key === 'genderRestriction') {
    if (!allowed.has(key)) errors.push(`未知功法运行效果字段：${key}`);
  }
  if (profile.techniqueRulesetVersion !== undefined && profile.techniqueRulesetVersion !== TECHNIQUE_RULESET_V1.version) errors.push('功法效果规则版本不受支持。');
  if (profile.techniqueEffectSchemaVersion !== undefined
    && profile.techniqueEffectSchemaVersion !== TECHNIQUE_EFFECT_SCHEMA_VERSION) errors.push('功法效果结构版本不受支持。');
  const isElementalEnergyDefense = category === 'spirit_technique' && subCategory === '元素能量防御';
  if (profile.elementalDefenseBonusBps !== undefined && !isElementalEnergyDefense) {
    errors.push('元素能量防御倍率只允许出现在精神元素能量防御功法中。');
  }
  if (isElementalEnergyDefense && profile.externalDefenseBonusBps !== undefined) {
    errors.push('元素能量防御不得继续写入物理外防字段。');
  }
  const effectKind = techniqueEffectKindForAbility(category, subCategory, profile.techniqueEffectKind);
  if (category === 'technique' && subCategory === '辅助功法' && !effectKind) {
    errors.push('辅修功法必须指定五种常规效果之一：增幅、遁法、延寿、双修或悟性。');
  }
  if (category === 'secret_art') {
    const expectedEffectKind = techniqueEffectKindForAbility(category, subCategory);
    if (!expectedEffectKind || effectKind !== expectedEffectKind) errors.push('秘术效果类型必须与正式目录中的秘术子类别一一对应。');
  }
  const isDual = (category === 'secret_art' && subCategory === '双修')
    || (category === 'technique' && subCategory === '辅助功法' && effectKind === 'dualCultivation');
  if (isDual && profile.genderRestriction !== 'female-npc-only') errors.push('双修功法必须标记为女性 NPC 专属。');
  if (isDual) {
    const forbiddenDualEffects = [
      'externalDefenseBonusBps', 'internalDefenseBonusBps', 'elementalDefenseBonusBps', 'dodgeBonusBps',
      'physicalDamageBonusBps', 'energyDamageBonusBps', 'mentalDamageBonusBps',
      'hitBonusBps', 'externalHealthBonusBps', 'internalHealthBonusBps',
      'cultivationGrowthBonusBps', 'spiritGrowthBonusBps',
      'escapeSpeedBonusBps', 'movementSpeedBonusBps', 'flightSpeedBonusBps',
      'burstDamageBonusBps', 'combatDamageBonusBps', 'lifespanBonusBps',
      'enlightenmentGrowthBonusBps', 'aptitudeGrowthBonusBps',
    ];
    for (const key of forbiddenDualEffects) {
      if (profile[key] !== undefined && Number(profile[key]) !== 0) {
        errors.push(`双修功法仅允许双修场景修炼效果：${key}`);
      }
    }
    if (profile.combatChannel !== undefined || profile.physicalRatio !== undefined || profile.energyRatio !== undefined
      || profile.lifespanBonusDays !== undefined) {
      errors.push('双修功法不得声明战斗通道、伤害比例或其他场景的一次性效果。');
    }
    if (typeof profile.dualCultivationGrowthBonusBps !== 'number'
      || !Number.isInteger(profile.dualCultivationGrowthBonusBps)
      || profile.dualCultivationGrowthBonusBps < 0
      || profile.dualCultivationGrowthBonusBps > 7_500) {
      errors.push('双修功法必须配置 0 至 7500 bps 的双修场景修炼倍率。');
    }
  }
  for (const key of ADDITIVE_EFFECT_KEYS) {
    const raw = profile[key];
    if (raw !== undefined && (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw > TECHNIQUE_RULESET_V1.maxCombinedRuntimeBonusBps)) errors.push(`${key} 超出功法运行效果上限。`);
  }
  if (profile.combatChannel !== undefined
    && !['physical', 'elemental_energy', 'pure_energy', 'mental', 'hybrid', 'utility'].includes(String(profile.combatChannel))) {
    errors.push('功法战斗通道无效。');
  }
  if (profile.physicalRatio !== undefined && (typeof profile.physicalRatio !== 'number' || !Number.isFinite(profile.physicalRatio) || profile.physicalRatio < 0 || profile.physicalRatio > 1)) errors.push('physicalRatio 必须为 0 至 1。');
  if (profile.energyRatio !== undefined && (typeof profile.energyRatio !== 'number' || !Number.isFinite(profile.energyRatio) || profile.energyRatio < 0 || profile.energyRatio > 1)) errors.push('energyRatio 必须为 0 至 1。');
  if (profile.combatChannel === 'hybrid'
    && (typeof profile.physicalRatio !== 'number' || typeof profile.energyRatio !== 'number'
      || Math.abs(profile.physicalRatio + profile.energyRatio - 1) > 1e-6)) {
    errors.push('混合战技必须配置总和为 1 的物理与能量比例。');
  }
  if (profile.lifespanBonusDays !== undefined) {
    const validLongevityArt = category === 'secret_art' && subCategory === '延寿';
    if (!validLongevityArt || !Number.isInteger(profile.lifespanBonusDays)
      || Number(profile.lifespanBonusDays) < 1 || Number(profile.lifespanBonusDays) > 36_500) {
      errors.push('延寿天数只允许出现在延寿秘术中，且必须为 1 至 36500 天。');
    }
  }
  for (const key of ['cultivationGrowthBonusBps', 'spiritGrowthBonusBps']) {
    const expected = key === 'cultivationGrowthBonusBps' ? category === 'technique' && subCategory === '主修心法'
      : category === 'spirit_technique' && subCategory === '精神修炼';
    if (profile[key] !== undefined && (!expected || typeof profile[key] !== 'number' || !Number.isInteger(profile[key]) || profile[key] < 0 || profile[key] > TECHNIQUE_RULESET_V1.maxGrowthBonusBps)) errors.push(`${key} 超出该功法类别允许的效果范围。`);
  }
  return errors;
}

export function isTechniqueRuntimeSupported(category: string, subCategory: string, effectKind?: unknown): boolean {
  if (category === 'technique' && ['主修心法', '辅助功法', '防御', '身法', '杀法'].includes(subCategory)) {
    return subCategory !== '辅助功法' || !!techniqueEffectKindForAbility(category, subCategory, effectKind);
  }
  if (category === 'spirit_technique' && ['精神修炼', '精神攻击', '精神防御', '元素能量防御'].includes(subCategory)) return true;
  if (category === 'secret_art') return !!techniqueEffectKindForAbility(category, subCategory, effectKind);
  return false;
}

export function calculateAbilityAttackMultiplierBps(input: { tier: number; qualityTier: number }): number {
  const tier = boundedInt(input.tier, 1, 1, 12);
  const quality = boundedInt(input.qualityTier, 1, 1, 5);
  return Math.max(10_000, Math.min(20_000, 10_000 + (tier - 1) * 650 + (quality - 1) * 250));
}
