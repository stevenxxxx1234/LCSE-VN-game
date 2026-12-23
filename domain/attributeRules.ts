import { MAX_CULTIVATION_TIER, TIER_ENERGY_VALUES, NUMERIC_RULE_PACK_V2_ID } from './numericRulePack';
import { createNumericCalculationResult, type NumericCalculationResult } from './numericRuleProvenance';

export interface EnlightenmentEPState {
  baseEP: number;
  derivedEP: number;
  adjustmentEP: number;
}

export const DERIVED_EP_ATTRIBUTES = [
  'enlightenment', 'strength', 'agility', 'constitution',
  'goldControl', 'woodControl', 'waterControl', 'fireControl', 'earthControl', 'windControl', 'thunderControl',
] as const;
export type DerivedEPAttribute = typeof DERIVED_EP_ATTRIBUTES[number];

export interface DerivedEPBreakdown {
  baseEP: number;
  cultivationSourceEP: number;
  spiritSourceEP: number;
  aptitudeTier: number;
  derivedEP: number;
  equipmentEP: number;
  manualAdjustmentEP: number;
  finalEP: number;
}

function safeEP(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

export function calculateEnlightenmentEP(state: EnlightenmentEPState): number {
  const raw = safeEP(state.baseEP) + safeEP(state.derivedEP) + (Number.isFinite(state.adjustmentEP) ? state.adjustmentEP : 0);
  const cap = TIER_ENERGY_VALUES[MAX_CULTIVATION_TIER];
  return Math.max(0, Math.min(cap, Number.isFinite(raw) ? raw : cap));
}

export function calculateEnlightenmentAdjustment(targetEP: unknown, baseEP: unknown, derivedEP: unknown): number {
  const target = safeEP(targetEP);
  const base = safeEP(baseEP);
  const derived = safeEP(derivedEP);
  return target - base - derived;
}

export function calculateDerivedEPAdjustment(targetEP: unknown, baseEP: unknown, derivedEP: unknown, equipmentEP = 0): number {
  const target = safeEP(targetEP);
  const base = safeEP(baseEP);
  const derived = safeEP(derivedEP);
  const equipment = Number.isFinite(equipmentEP) ? equipmentEP : 0;
  return target - base - derived - equipment;
}

export function calculateDerivedEP(breakdown: DerivedEPBreakdown): number {
  const raw = safeEP(breakdown.baseEP) + safeEP(breakdown.derivedEP) + safeEP(breakdown.equipmentEP)
    + (Number.isFinite(breakdown.manualAdjustmentEP) ? breakdown.manualAdjustmentEP : 0);
  const cap = TIER_ENERGY_VALUES[MAX_CULTIVATION_TIER];
  return Math.max(0, Math.min(cap, Number.isFinite(raw) ? raw : cap));
}

export function calculateDerivedEPWithProvenance(
  breakdown: DerivedEPBreakdown,
  inputEntityVersions: Readonly<Record<string, number>> = {},
): NumericCalculationResult<number> {
  return createNumericCalculationResult(calculateDerivedEP(breakdown), {
    evaluatorRef: `domain.attributeRules.calculateDerivedEP@${NUMERIC_RULE_PACK_V2_ID}`,
    sourceRefs: ['baseEP', 'derivedEP', 'equipmentEP', 'manualAdjustmentEP', 'MAX_CULTIVATION_TIER'],
    inputEntityVersions,
    roundingPolicy: 'IEEE-754 binary64 addition then clamp to [0, 195312500]; no rounding',
  });
}

export function normalizeCultivationTier(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_CULTIVATION_TIER, Math.floor(value)));
}

/** Equipment EP is an explicit per-item source; no implicit conversion from price or combat damage. */
export function calculateEquipmentEPBonuses(equipment: unknown): Partial<Record<DerivedEPAttribute, number>> {
  if (!equipment || typeof equipment !== 'object' || Array.isArray(equipment)) return {};
  const result: Partial<Record<DerivedEPAttribute, number>> = {};
  for (const [slot, rawItem] of Object.entries(equipment as Record<string, unknown>)) {
    if (rawItem === null || rawItem === undefined) continue;
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) throw new Error(`装备槽 ${slot} 的物品结构无效`);
    const item = rawItem as Record<string, unknown>;
    const rawBonuses = item.derivedEPBonuses;
    if (rawBonuses === undefined) continue;
    if (!rawBonuses || typeof rawBonuses !== 'object' || Array.isArray(rawBonuses)) throw new Error(`装备槽 ${slot} 的衍生 EP 加成格式无效`);
    for (const [key, rawValue] of Object.entries(rawBonuses as Record<string, unknown>)) {
      if (!(DERIVED_EP_ATTRIBUTES as readonly string[]).includes(key)) throw new Error(`装备包含未知衍生 EP 属性：${key}`);
      if (typeof rawValue !== 'number' || !Number.isFinite(rawValue) || rawValue < 0 || rawValue > TIER_ENERGY_VALUES[MAX_CULTIVATION_TIER]) {
        throw new Error(`装备 ${key} EP 加成必须是有限的非负数，且不得超过 12 阶上限`);
      }
      const next = (result[key as DerivedEPAttribute] || 0) + rawValue;
      if (!Number.isFinite(next) || next > TIER_ENERGY_VALUES[MAX_CULTIVATION_TIER]) throw new Error(`装备 ${key} EP 加成总和超出 12 阶上限`);
      result[key as DerivedEPAttribute] = next;
    }
  }
  return result;
}
