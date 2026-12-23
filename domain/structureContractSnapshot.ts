import type { Item } from '../types';
import type { ItemOwnerCharacter } from './itemOwnership';
import { validateUniqueItemOwnership } from './itemOwnership';
import type { IdentityCharacterRow, IdentityRelationshipEdgeRow, IdentityWorldCountryRow } from './identityContracts';
import { buildStructureContractView, type StructureContractStatus, type StructureContractView } from './structureContractView';

export type StructureSnapshotDomainStatus = 'SUCCESS' | 'FAILED' | 'BLOCKED';
export interface StructureContractSnapshotMetadata {
  capturedAt: string;
  worldVersionBefore: number | null;
  worldVersionAfter: number | null;
  consistency: 'CONSISTENT' | 'INCOMPLETE';
  transactionState: 'IDLE' | 'BUSY' | 'CHANGED_DURING_CAPTURE';
  domains: {
    characters: { status: StructureSnapshotDomainStatus; error?: string };
    world: { status: StructureSnapshotDomainStatus; error?: string };
    relationships: { status: StructureSnapshotDomainStatus; error?: string };
    playerInventory: { status: StructureSnapshotDomainStatus; error?: string };
    characterInventories: { status: StructureSnapshotDomainStatus; error?: string };
    systemInventory: { status: StructureSnapshotDomainStatus; error?: string };
    equipment: { status: StructureSnapshotDomainStatus; error?: string };
  };
  itemOwnership: { status: StructureSnapshotDomainStatus; ok?: boolean; error?: string };
}
export interface StructureContractSnapshot {
  status: StructureContractStatus;
  metadata: StructureContractSnapshotMetadata;
  view: StructureContractView;
}
export interface StructureContractSnapshotReaders {
  isTransactionBusy: () => boolean;
  getWorldVersion: () => number;
  isHydrated: () => {
    characters: boolean;
    world: boolean;
    relationships: boolean;
    playerInventory: boolean;
    characterInventories: boolean;
    systemInventory: boolean;
  };
  readCharacters: () => readonly (IdentityCharacterRow & ItemOwnerCharacter)[];
  readPlayerInventory: () => readonly Item[];
  readCharacterInventories: () => Readonly<Record<string, readonly Item[]>>;
  readSystemInventory: () => readonly Item[];
  readCountries: () => readonly IdentityWorldCountryRow[];
  readRelationshipEdges: () => Readonly<Record<string, IdentityRelationshipEdgeRow>>;
  now?: () => Date;
}

function clone<T>(value: T, label: string): T {
  const encoded = JSON.stringify(value);
  if (encoded === undefined) throw new Error(`${label} 快照不可序列化`);
  return JSON.parse(encoded) as T;
}
function errorText(error: unknown): string { return error instanceof Error ? error.message : String(error); }
function blockedDomains(metadata: StructureContractSnapshotMetadata, reason: string): void {
  for (const key of Object.keys(metadata.domains) as (keyof StructureContractSnapshotMetadata['domains'])[]) {
    metadata.domains[key] = { status: 'BLOCKED', error: reason };
  }
}

/**
 * Synchronously captures detached domain snapshots in one JS turn. It never writes,
 * normalizes, repairs, persists, or mints identities. A stable worldVersion and idle
 * turn boundary are necessary but not claimed to be a database-wide ACID guarantee.
 */
export function collectStructureContractSnapshot(readers: StructureContractSnapshotReaders): StructureContractSnapshot {
  const metadata: StructureContractSnapshotMetadata = {
    capturedAt: (readers.now || (() => new Date()))().toISOString(),
    worldVersionBefore: null,
    worldVersionAfter: null,
    consistency: 'CONSISTENT',
    transactionState: 'IDLE',
    domains: {
      characters: { status: 'BLOCKED' }, world: { status: 'BLOCKED' },
      relationships: { status: 'BLOCKED' }, playerInventory: { status: 'BLOCKED' },
      characterInventories: { status: 'BLOCKED' }, systemInventory: { status: 'BLOCKED' },
      equipment: { status: 'BLOCKED' },
    },
    itemOwnership: { status: 'BLOCKED' },
  };
  let characters: readonly (IdentityCharacterRow & ItemOwnerCharacter)[] | undefined;
  let countries: readonly IdentityWorldCountryRow[] | undefined;
  let relationshipEdges: IdentityRelationshipEdgeRow[] | undefined;
  let playerInventory: readonly Item[] | undefined;
  let characterInventories: Readonly<Record<string, readonly Item[]>> | undefined;
  let systemInventory: readonly Item[] | undefined;
  let hydrated: ReturnType<StructureContractSnapshotReaders['isHydrated']> | undefined;

  try { metadata.worldVersionBefore = readers.getWorldVersion(); }
  catch (error) { metadata.consistency = 'INCOMPLETE'; blockedDomains(metadata, `读取世界版本失败：${errorText(error)}`); }
  let busy = true;
  try { busy = readers.isTransactionBusy(); }
  catch { busy = true; metadata.consistency = 'INCOMPLETE'; }
  if (busy) {
    metadata.transactionState = 'BUSY';
    metadata.consistency = 'INCOMPLETE';
    blockedDomains(metadata, '当前存在权威回合事务或无法确认事务状态，拒绝生成可用结构快照。');
  } else {
    try { hydrated = readers.isHydrated(); }
    catch (error) {
      hydrated = { characters: false, world: false, relationships: false, playerInventory: false, characterInventories: false, systemInventory: false };
      metadata.consistency = 'INCOMPLETE';
      blockedDomains(metadata, `读取 Store hydration 状态失败：${errorText(error)}`);
    }
    if (hydrated) {
      const read = <T>(domain: keyof StructureContractSnapshotMetadata['domains'], isReady: boolean, action: () => T, label: string): T | undefined => {
        if (!isReady) {
          metadata.domains[domain] = { status: 'BLOCKED', error: `${label} Store 尚未完成 hydration。` };
          metadata.consistency = 'INCOMPLETE';
          return undefined;
        }
        try { const result = clone(action(), label); metadata.domains[domain] = { status: 'SUCCESS' }; return result; }
        catch (error) { metadata.domains[domain] = { status: 'FAILED', error: errorText(error) }; metadata.consistency = 'INCOMPLETE'; return undefined; }
      };
      characters = read('characters', hydrated.characters, readers.readCharacters, 'Character');
      metadata.domains.equipment = characters ? { status: 'SUCCESS' } : { status: metadata.domains.characters.status, error: '角色快照不可用，无法检查装备槽物品。' };
      countries = read('world', hydrated.world, readers.readCountries, 'Country/City/Faction');
      const edgeMap = read('relationships', hydrated.relationships, readers.readRelationshipEdges, 'Relationship');
      if (edgeMap) relationshipEdges = Object.entries(edgeMap).map(([storeKey, edge]) => ({ ...edge, storeKey }));
      const player = read('playerInventory', hydrated.playerInventory, readers.readPlayerInventory, 'Player inventory');
      const personal = read('characterInventories', hydrated.characterInventories, readers.readCharacterInventories, 'Character inventories');
      const system = read('systemInventory', hydrated.systemInventory, readers.readSystemInventory, 'System inventory');
      if (player && personal && system && characters) {
        playerInventory = player; characterInventories = personal; systemInventory = system;
      } else {
        metadata.consistency = 'INCOMPLETE';
        const sourceFailed = (hydrated.playerInventory && !player) || (hydrated.characterInventories && !personal) || (hydrated.systemInventory && !system) || (hydrated.characters && !characters);
        metadata.itemOwnership = { status: sourceFailed ? 'FAILED' : 'BLOCKED', error: '主角背包、NPC 个人背包、系统物品池及角色装备必须全部完成 hydration 并成功读取，才能验证完整物品所有权图。' };
      }
    }
  }

  try { metadata.worldVersionAfter = readers.getWorldVersion(); }
  catch (error) { metadata.consistency = 'INCOMPLETE'; }
  let busyAfter = true;
  try { busyAfter = readers.isTransactionBusy(); } catch { busyAfter = true; }
  if (busyAfter && metadata.transactionState !== 'BUSY') {
    metadata.transactionState = 'CHANGED_DURING_CAPTURE'; metadata.consistency = 'INCOMPLETE';
  }
  if (metadata.worldVersionBefore === null || metadata.worldVersionAfter === null
    || !Number.isSafeInteger(metadata.worldVersionBefore) || !Number.isSafeInteger(metadata.worldVersionAfter)
    || metadata.worldVersionBefore < 0 || metadata.worldVersionAfter < 0
    || metadata.worldVersionBefore !== metadata.worldVersionAfter) {
    metadata.consistency = 'INCOMPLETE';
  }

  let items: { id?: string; name?: string; sourcePath?: string; ownerKind?: 'player-inventory' | 'character-inventory' | 'system-pool' | 'equipment'; ownerCharacterId?: string }[] | undefined;
  let itemOwnershipCheck: { ok: boolean; error?: string } | undefined;
  if (characters && playerInventory && characterInventories && systemInventory) {
    const equipped = characters.flatMap((character, characterIndex) => {
      const characterPath = typeof character.sourcePath === 'string' && character.sourcePath.trim()
        ? character.sourcePath.trim() : `characters[${characterIndex}]`;
      return Object.entries(character.equipment || {})
        .flatMap(([slot, item]) => item ? [{ item, sourcePath: `${characterPath}.equipment.${slot}`, ownerKind: 'equipment' as const, ownerCharacterId: character.characterId }] : []);
    });
    items = [
      ...playerInventory.map((item, index) => ({ item, sourcePath: `playerInventory[${index}]`, ownerKind: 'player-inventory' as const, ownerCharacterId: undefined as string | undefined })),
      ...Object.entries(characterInventories).flatMap(([characterId, rows]) => rows.map((item, index) => ({
        item, sourcePath: `characterInventories[${JSON.stringify(characterId)}][${index}]`, ownerKind: 'character-inventory' as const, ownerCharacterId: characterId,
      }))),
      ...systemInventory.map((item, index) => ({ item, sourcePath: `systemInventory[${index}]`, ownerKind: 'system-pool' as const, ownerCharacterId: undefined as string | undefined })),
      ...equipped,
    ].map(({ item, sourcePath, ownerKind, ownerCharacterId }) => ({ id: item?.id, name: item?.name, sourcePath, ownerKind, ownerCharacterId }));
    itemOwnershipCheck = validateUniqueItemOwnership(playerInventory, characters, characterInventories, systemInventory);
    metadata.itemOwnership = itemOwnershipCheck.ok
      ? { status: 'SUCCESS', ok: true }
      : { status: 'FAILED', ok: false, error: itemOwnershipCheck.error || '物品所有权图校验失败。' };
  }
  const view = buildStructureContractView({
    characters: characters?.map(({ characterId, runtimeEntityId, sourcePath, lifeStatus, deceasedAtHours, entityVersion, name, location, professions, affinities, relationships }) => ({
      characterId, runtimeEntityId, sourcePath, lifeStatus, deceasedAtHours, entityVersion, name, location, professions, affinities, relationships,
    })),
    items,
    itemOwnershipCheck,
    countries,
    relationshipEdges,
  });
  // An unstable/partial capture cannot be promoted to a globally authoritative conflict verdict.
  // Preserve row diagnostics in `view`, but make the envelope fail closed as INCOMPLETE.
  const status: StructureContractStatus = metadata.consistency === 'INCOMPLETE' ? 'INCOMPLETE' : view.status;
  return { status, metadata, view };
}
