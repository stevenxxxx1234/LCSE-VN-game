import type { Item } from '../types';
import { isFemaleSex } from '../services/genderUtils';

export interface ItemUseCharacter {
  characterId?: string;
  gender?: string;
}

/**
 * Only an explicit authoritative flag activates the restriction.
 * Missing values on legacy saves retain their existing unrestricted behavior.
 * Item ownership, transfer, gifting and sale are deliberately not checked here.
 */
export function isFemaleOnlyItem(item: Pick<Item, 'femaleOnly'> | null | undefined): boolean {
  return item?.femaleOnly === true;
}

export function validateFemaleOnlyItemUse(
  item: Pick<Item, 'femaleOnly'>,
  user: ItemUseCharacter,
): { ok: true } | { ok: false; error: string } {
  if (!isFemaleOnlyItem(item) || isFemaleSex(user.gender)) return { ok: true };
  return {
    ok: false,
    error: '该物品为女性专属，当前角色不能使用或装备；物品所有权与转交规则不因此改变。',
  };
}
