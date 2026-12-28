import { EquipmentSlot } from '../types';
import { isFemaleSex } from '../services/genderUtils';

const FEMALE_ONLY_EQUIPMENT_SLOTS = [
  EquipmentSlot.LINGERIE,
  EquipmentSlot.STOCKINGS,
] as const;

export interface CharacterEquipmentSlotShape {
  gender?: string;
  name?: string;
  equipment?: Partial<Record<EquipmentSlot, unknown>> | Record<string, unknown> | null;
}

/**
 * Female-only equipment slots are part of the character-state schema, not a
 * presentation preference. For non-female characters the keys must not exist;
 * an own key whose value is null is still an invalid slot definition.
 *
 * This rule intentionally does not encode protagonist/charm equip policy.
 */
export function getForbiddenFemaleOnlyEquipmentSlotKeys(
  character: CharacterEquipmentSlotShape,
): string[] {
  if (isFemaleSex(character.gender)) return [];
  const equipment = character.equipment;
  if (!equipment || typeof equipment !== 'object' || Array.isArray(equipment)) return [];
  return FEMALE_ONLY_EQUIPMENT_SLOTS.filter(slot =>
    Object.prototype.hasOwnProperty.call(equipment, slot),
  );
}

export function validateFemaleOnlyEquipmentSlotShape(
  character: CharacterEquipmentSlotShape,
): { ok: true } | { ok: false; error: string; forbiddenSlots: string[] } {
  const forbiddenSlots = getForbiddenFemaleOnlyEquipmentSlotKeys(character);
  if (forbiddenSlots.length === 0) return { ok: true };
  return {
    ok: false,
    forbiddenSlots,
    error: `非女性角色“${String(character.name || character.gender || '未知')}”的装备状态不得定义女性专属槽位：${forbiddenSlots.join('、')}（即使值为 null 也属于槽位存在）。`,
  };
}

export function assertFemaleOnlyEquipmentSlotShape(character: CharacterEquipmentSlotShape): void {
  const result = validateFemaleOnlyEquipmentSlotShape(character);
  if (!result.ok) throw new Error(result.error);
}
