import { EquipmentSlot, Item, ItemType } from '../types';
import { validateUniqueItemOwnership } from './itemOwnership';
import { isFemaleSex } from '../services/genderUtils';
import { validateFemaleOnlyItemUse } from './femaleOnlyRules';

const SLOT_TO_ITEM_TYPES: Readonly<Record<EquipmentSlot, readonly ItemType[]>> = {
  [EquipmentSlot.LEFT_HAND]: [ItemType.SINGLE_HANDED_WEAPON],
  [EquipmentSlot.RIGHT_HAND]: [ItemType.SINGLE_HANDED_WEAPON],
  [EquipmentSlot.CLOTHES]: [ItemType.CLOTHES],
  [EquipmentSlot.SHOES]: [ItemType.SHOES],
  [EquipmentSlot.RING]: [ItemType.RING],
  [EquipmentSlot.NECKLACE]: [ItemType.NECKLACE],
  [EquipmentSlot.SPECIAL]: [ItemType.SPECIAL_EQUIPMENT],
  [EquipmentSlot.LINGERIE]: [ItemType.LINGERIE],
  [EquipmentSlot.STOCKINGS]: [ItemType.STOCKINGS],
  // Technique/skill slots are legacy projections only. Books are study items,
  // never equipment instances; learned abilities are managed by the ability domain.
  [EquipmentSlot.TECHNIQUE]: [],
  [EquipmentSlot.SPIRIT_TECHNIQUE]: [],
  [EquipmentSlot.SKILL_1]: [],
  [EquipmentSlot.SKILL_2]: [],
  [EquipmentSlot.SKILL_3]: [],
  [EquipmentSlot.SKILL_4]: [],
  [EquipmentSlot.SKILL_5]: [],
  [EquipmentSlot.ULTIMATE_1]: [],
  [EquipmentSlot.ULTIMATE_2]: [],
};

export function isItemCompatibleWithSlot(item: Pick<Item, 'type'>, slot: EquipmentSlot): boolean {
  return SLOT_TO_ITEM_TYPES[slot]?.includes(item.type) ?? false;
}

export function isEroticAttireSlot(slot: EquipmentSlot): boolean {
  return slot === EquipmentSlot.LINGERIE || slot === EquipmentSlot.STOCKINGS;
}

/** Only a female NPC (never the protagonist) may use erotic-attire slots. */
export function canCharacterUseEroticAttireSlots(character: { gender?: string; characterId?: string; charm?: number }, slot: EquipmentSlot, protagonistId?: string | null): boolean {
  if (!isEroticAttireSlot(slot)) return true;
  return !!character.characterId
    && character.characterId !== (protagonistId || null)
    && isFemaleSex(character.gender)
    && Number.isFinite(Number(character.charm))
    && Number(character.charm) >= 70;
}

export function validateEquipRequest(input: {
  item: Item;
  slot: EquipmentSlot;
  inventory: readonly Item[];
  allCharacters: readonly { characterId?: string; name: string; gender?: string; charm?: number; equipment?: Partial<Record<EquipmentSlot, Item | null>> }[];
  targetCharacterName: string;
  targetCharacterId?: string;
  protagonistId?: string | null;
}): { ok: boolean; error?: string } {
  const ownership = validateUniqueItemOwnership(input.inventory, input.allCharacters);
  if (!ownership.ok) return { ok: false, error: ownership.error || '物品所有权状态异常。' };

  const matchingItems = input.inventory.filter(candidate => candidate.id === input.item.id);
  if (matchingItems.length !== 1) return { ok: false, error: '该物品不在当前背包中，或背包物品 ID 不唯一，无法装备。' };
  const ownedItem = matchingItems[0];
  const femaleOnlyUse = validateFemaleOnlyItemUse(ownedItem, targetMatches[0]);
  if (!femaleOnlyUse.ok) return femaleOnlyUse;
  if (!isItemCompatibleWithSlot(ownedItem, input.slot)) return { ok: false, error: `物品类型“${ownedItem.type}”不能放入“${input.slot}”槽位。` };

  const targetMatches = input.targetCharacterId
    ? input.allCharacters.filter(character => character.characterId === input.targetCharacterId)
    : input.allCharacters.filter(character => character.name === input.targetCharacterName);
  if (targetMatches.length === 0) return { ok: false, error: '找不到装备目标角色。' };
  if (targetMatches.length > 1) return { ok: false, error: '装备目标姓名不唯一，请使用稳定角色 ID 定位。' };
  if (!canCharacterUseEroticAttireSlots(targetMatches[0], input.slot, input.protagonistId)) {
    const target = targetMatches[0];
    if (isEroticAttireSlot(input.slot) && isFemaleSex(target.gender)
      && !!target.characterId && target.characterId !== (input.protagonistId || null)
      && (!Number.isFinite(Number(target.charm)) || Number(target.charm) < 70)) {
      return { ok: false, error: '女性 NPC 的魅力值必须达到 70，才能装备情爱内衣或情爱丝袜。' };
    }
    return { ok: false, error: '情爱内衣与情爱丝袜仅允许女性 NPC 穿戴，主角与男性 NPC 不可装备。' };
  }

  // The ownership validator has already checked every equipment slot, but keep
  // this explicit guard close to the operation for a clearer rejection reason.
  const alreadyEquipped = input.allCharacters.some(character =>
    Object.values(character.equipment ?? {}).some(equipped => equipped?.id === ownedItem.id),
  );
  if (alreadyEquipped) return { ok: false, error: '该物品已处于装备状态，不能重复装备。' };
  return { ok: true };
}
