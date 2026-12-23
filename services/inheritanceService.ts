import type { Character } from '../types';
import '../domain/v214ModelExtensions';
import { planInheritanceDistribution } from '../domain/inheritanceRules';
import { appendEconomyLedger } from '../domain/economy';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useGameStore } from '../stores/useGameStore';
import { unequipItem, transferItem } from './itemTransactionService';

function findCharacter(id: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === id);
  if (matches.length !== 1) throw new Error(matches.length ? '继承角色 ID 不唯一' : '找不到继承相关角色');
  return matches[0];
}

export async function designateInheritanceHeir(ownerId: string, heirId: string | null): Promise<void> {
  const owner = findCharacter(ownerId);
  if (owner.lifeStatus === 'deceased') throw new Error('角色死亡后不能更改继承人');
  if (heirId) {
    if (heirId === ownerId) throw new Error('角色不能指定自己为继承人');
    const heir = findCharacter(heirId);
    if (heir.lifeStatus === 'deceased') throw new Error('不能指定已故角色为继承人');
  }
  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'character.update', actorId: ownerId, targetId: ownerId,
    origin: 'inheritance:designate-heir', parameters: { heirId },
    mutate: () => useCharacterStore.getState()._internal_updateCharacter(ownerId, { designatedHeirCharacterId: heirId },
      { origin: 'inheritance:designate-heir', parameters: { heirId } }),
  });
}

export async function distributeInheritance(ownerId: string, beneficiaryId: string): Promise<{ transferredItemIds: string[]; transferredCurrency: number }> {
  const owner = findCharacter(ownerId);
  if (owner.lifeStatus !== 'deceased' || !owner.inheritanceEstate) throw new Error('角色尚未死亡或没有正式遗产事件');
  const estate = owner.inheritanceEstate;
  if (estate.status === 'distributed') return { transferredItemIds: estate.itemIds, transferredCurrency: 0 };
  if (estate.beneficiaryCharacterId !== beneficiaryId) throw new Error('当前角色不是已指定的法定继承人');
  const beneficiary = findCharacter(beneficiaryId);
  if (beneficiary.lifeStatus === 'deceased') throw new Error('已故角色不能接收遗产');
  const isOwnerProtagonist = useCharacterStore.getState().protagonistId === ownerId;
  const bag = isOwnerProtagonist ? useInventoryStore.getState().inventory : (useCharacterInventoryStore.getState().inventories[ownerId] || []);
  const equipped = Object.entries(owner.equipment || {}).flatMap(([slot, item]) => item ? [{ slot: slot as keyof Character['equipment'], item }] : []);
  const actualItemIds = [...bag.map(item => item.id), ...equipped.map(row => row.item.id)].sort();
  if (JSON.stringify(actualItemIds) !== JSON.stringify([...estate.itemIds].sort())) throw new Error('死亡后物品所有权变化，遗产清单校验失败');

  const transferredItemIds: string[] = [];
  const result = await executeAuthoritativeMutation({
    mode: 'story', commandType: 'inheritance.distribute', actorId: ownerId, targetId: beneficiaryId,
    commandId: `${estate.eventId}:distribute`, origin: 'inheritance:distribute',
    parameters: { estateEventId: estate.eventId, ownerId, beneficiaryId, itemIds: estate.itemIds },
    beforeExecute: async () => {
      for (const row of equipped) await unequipItem(ownerId, row.slot as any);
      for (const itemId of estate.itemIds) {
        await transferItem(itemId, ownerId, beneficiaryId);
        transferredItemIds.push(itemId);
      }
    },
    mutate: () => {
      const currentOwner = findCharacter(ownerId);
      const currentBeneficiary = findCharacter(beneficiaryId);
      const plan = planInheritanceDistribution({ estate: currentOwner.inheritanceEstate!, deceasedAssets: currentOwner.assets,
        beneficiaryAssets: currentBeneficiary.assets, deceasedCharacterId: ownerId, beneficiaryCharacterId: beneficiaryId,
        nowHours: useGameStore.getState().gameTimeInHours });
      const deceasedAssets = appendEconomyLedger(plan.deceasedAssets, [plan.deceasedLedgerEntry]);
      const beneficiaryAssets = appendEconomyLedger(plan.beneficiaryAssets, [plan.beneficiaryLedgerEntry]);
      useCharacterStore.getState()._internal_updateCharacter(ownerId, {
        assets: deceasedAssets, inheritanceEstate: { ...currentOwner.inheritanceEstate!, status: 'distributed' },
      }, { origin: 'inheritance:estate-debit', parameters: { estateEventId: estate.eventId, beneficiaryId } });
      useCharacterStore.getState()._internal_updateCharacter(beneficiaryId, { assets: beneficiaryAssets },
        { origin: 'inheritance:estate-credit', parameters: { estateEventId: estate.eventId, ownerId } });
      return { transferredItemIds: [...transferredItemIds], transferredCurrency: currentOwner.assets.currency };
    },
  });
  return result;
}
