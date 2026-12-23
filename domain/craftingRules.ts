import {
  MAX_ITEM_RARITY_TIER, MAX_ITEM_TIER, MIN_ITEM_RARITY_TIER, MIN_ITEM_TIER,
} from './numericRulePack';
import { DamageType, ItemCategory, ItemType, type Item, type PlayerAssets, type EquipmentSlot } from '../types';
import { assertWorldTextAllowed } from './worldContentPolicy';
import { validateUniqueItemOwnership } from './itemOwnership';

export interface RecipeMaterialRequirement {
  count: number;
  itemCategory?: ItemCategory;
  itemType?: ItemType;
  exactName?: string;
}
export interface CraftingRecipe {
  recipeItemId: string;
  requirements: RecipeMaterialRequirement[];
  output: Omit<Item, 'id'>;
}
export interface CraftingPlan {
  inventory: Item[];
  currencyAfter: number;
  craftingFee: number;
  consumedMaterialIds: string[];
  outputItem: Item;
  currencyBefore: number;
}

export function planCrafting(input: {
  inventory: readonly Item[];
  allCharacters: readonly { characterId?: string; name: string; equipment?: Partial<Record<EquipmentSlot, Item | null>> }[];
  assets: PlayerAssets;
  recipe: CraftingRecipe;
  outputItemId: string;
}): CraftingPlan {
  const { inventory, allCharacters, assets, recipe } = input;
  if (!recipe || typeof recipe.recipeItemId !== 'string' || !recipe.recipeItemId.trim()) throw new Error('制作图纸缺少有效物品 ID');
  const ownership = validateUniqueItemOwnership(inventory as Item[], allCharacters);
  if (!ownership.ok) throw new Error(ownership.error || '物品所有权校验失败');
  const recipeMatches = inventory.filter(item => item.id === recipe.recipeItemId);
  if (recipeMatches.length !== 1) throw new Error('配方或设计图必须且只能在制作者背包中');
  if (![ItemType.PROFESSION_BOOK, ItemType.SKILL_BOOK].includes(recipeMatches[0].type)) throw new Error('所选物品不是可用的配方或设计图');
  if (!Array.isArray(recipe.requirements) || recipe.requirements.length === 0) throw new Error('制作配方必须明确列出材料需求');
  if (!input.outputItemId || inventory.some(item => item.id === input.outputItemId)
    || allCharacters.some(character => Object.values(character.equipment || {}).some(item => item?.id === input.outputItemId))) {
    throw new Error('制造产物 ID 无效或已被使用');
  }
  const output = recipe.output;
  if (!output || !Object.values(ItemCategory).includes(output.category) || output.category === ItemCategory.EROTIC_ATTIRE
    || !Object.values(ItemType).includes(output.type) || typeof output.name !== 'string' || !output.name.trim()
    || !Number.isSafeInteger(output.value) || output.value < 0) {
    throw new Error('制造产物模板无效');
  }
  const currencyBefore = assets.currency;
  if (!Number.isSafeInteger(currencyBefore) || currencyBefore < 0) throw new Error('当前资金无效');
  const craftingFee = Math.round(output.value / 10);
  if (!Number.isSafeInteger(craftingFee) || craftingFee < 0) throw new Error('制造费用超出安全整数范围');
  if (currencyBefore < craftingFee) throw new Error(`制造资金不足：需要 ${craftingFee}，当前 ${currencyBefore}`);

  const remaining = [...inventory];
  const consumedMaterialIds: string[] = [];
  for (const requirement of recipe.requirements) {
    if (!Number.isSafeInteger(requirement.count) || requirement.count <= 0) throw new Error('材料需求数量必须为正安全整数');
    if (!requirement.itemCategory && !requirement.itemType && !requirement.exactName) throw new Error('材料需求必须指定类别、类型或精确名称');
    for (let count = 0; count < requirement.count; count += 1) {
      const index = remaining.findIndex(item => item.id !== recipe.recipeItemId
        && (requirement.itemCategory === undefined || item.category === requirement.itemCategory)
        && (requirement.itemType === undefined || item.type === requirement.itemType)
        && (requirement.exactName === undefined || item.name === requirement.exactName));
      if (index < 0) throw new Error('制作材料不足：已取消全部制造，不会扣除资金或材料');
      consumedMaterialIds.push(remaining[index].id);
      remaining.splice(index, 1);
    }
  }
  const outputItem: Item = { ...output, id: input.outputItemId };
  if (remaining.some(item => item.id === outputItem.id)) throw new Error('制造产物 ID 与剩余背包物品冲突');
  remaining.push(outputItem);
  return { inventory: remaining, currencyAfter: currencyBefore - craftingFee, craftingFee,
    consumedMaterialIds, outputItem, currencyBefore };
}


/** Reads a typed recipe embedded in the book itself; callers cannot substitute a different recipe at execution time. */
export function readCraftingRecipe(book: Item): CraftingRecipe {
  const root = book.effects && typeof book.effects === 'object' && !Array.isArray(book.effects) ? book.effects as Record<string, unknown> : {};
  const raw = root.craftingRecipe;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('该配方/设计图尚未包含正式制作数据');
  const value = raw as Record<string, any>;
  if (!Array.isArray(value.requirements) || !value.output || typeof value.output !== 'object') throw new Error('配方/设计图结构无效');
  const requirements: RecipeMaterialRequirement[] = value.requirements.map((row: any) => {
    if (!row || typeof row !== 'object') throw new Error('配方材料条目无效');
    const requirement: RecipeMaterialRequirement = { count: row.count };
    if (row.itemCategory !== undefined) {
      if (!Object.values(ItemCategory).includes(row.itemCategory)) throw new Error('配方材料类别无效');
      requirement.itemCategory = row.itemCategory;
    }
    if (row.itemType !== undefined) {
      if (!Object.values(ItemType).includes(row.itemType)) throw new Error('配方材料类型无效');
      requirement.itemType = row.itemType;
    }
    if (row.exactName !== undefined) {
      if (typeof row.exactName !== 'string' || !row.exactName.trim()) throw new Error('配方材料名称无效');
      requirement.exactName = row.exactName;
    }
    return requirement;
  });
  const out = value.output;
  const statKeys = ['physicalDamage', 'energyDamage', 'mentalDamage', 'dodgeRate', 'hitRate', 'externalDamageReduction', 'internalDamageReduction'];
  const statsValid = !!out.stats && typeof out.stats === 'object' && !Array.isArray(out.stats)
    && Object.entries(out.stats).every(([key, stat]) => statKeys.includes(key)
      && typeof stat === 'number' && Number.isFinite(stat) && Math.abs(stat) <= 1_000_000);
  const plainEffects = out.effects === undefined || (!!out.effects && typeof out.effects === 'object' && !Array.isArray(out.effects)
    && Object.getPrototypeOf(out.effects) === Object.prototype);
  if (!Object.values(ItemCategory).includes(out.category) || out.category === ItemCategory.EROTIC_ATTIRE
    || !Object.values(ItemType).includes(out.type)
    || !out.grade || typeof out.grade.name !== 'string' || !Number.isInteger(out.grade.tier) || out.grade.tier < MIN_ITEM_TIER || out.grade.tier > MAX_ITEM_TIER
    || !Number.isInteger(out.grade.rarityTier) || out.grade.rarityTier < MIN_ITEM_RARITY_TIER || out.grade.rarityTier > MAX_ITEM_RARITY_TIER || !statsValid || !plainEffects
    || typeof out.name !== 'string' || typeof out.description !== 'string' || !Number.isSafeInteger(out.value) || out.value < 0
    || (out.damageType !== undefined && !Object.values(DamageType).includes(out.damageType))) {
    throw new Error('配方产物数据字段无效');
  }
  const output: Omit<Item, 'id'> = {
    name: assertWorldTextAllowed(out.name.trim(), '制造产物名称'),
    description: assertWorldTextAllowed(out.description, '制造产物说明'),
    category: out.category, type: out.type,
    grade: { ...out.grade, name: assertWorldTextAllowed(out.grade.name, '制造产物品质') },
    stats: { ...out.stats }, value: out.value,
    ...(out.damageType !== undefined ? { damageType: out.damageType } : {}),
    ...(out.effects !== undefined ? { effects: { ...out.effects } } : {}),
  };
  return { recipeItemId: book.id, requirements, output };
}
