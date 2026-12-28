import type { Item } from '../types';
import { validateUniqueItemOwnership } from '../domain/itemOwnership';
import {
  bindProfessionToolItemV1, unbindProfessionToolItemV1,
  createEmptyProfessionToolItemBindingStateV1, validateProfessionToolItemBindingStateV1,
  type ProfessionToolItemBindingStateV1,
} from '../domain/professionToolItemBindingRules';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';
import { useWorldStore } from '../stores/useWorldStore';

interface BindingContext {
  ownedItems: Item[];
  bindingState: ProfessionToolItemBindingStateV1;
  toolLibrary: ReturnType<typeof useWorldStore.getState>['professionToolLibrary'];
  professionLibrary: ReturnType<typeof useWorldStore.getState>['professionDefinitionLibrary'];
  expectedWorldVersion: number;
  worldHour: number;
}
function readContext(actorCharacterId: string): BindingContext {
  const characterState = useCharacterStore.getState();
  const characters = characterState.getAllCharacters();
  const actors = characters.filter(row => row.characterId === actorCharacterId);
  if (actors.length !== 1) throw new Error('PROFESSION_TOOL_ITEM_BINDING:ACTOR_NOT_UNIQUE');
  if (actors[0].lifeStatus !== 'alive') throw new Error('PROFESSION_TOOL_ITEM_BINDING:ACTOR_NOT_ALIVE');
  const inventory = useInventoryStore.getState().inventory;
  const characterInventories = useCharacterInventoryStore.getState().inventories;
  const systemInventory = useSystemInventoryStore.getState().inventory;
  const ownership = validateUniqueItemOwnership(inventory, characters, characterInventories, systemInventory);
  if (!ownership.ok) throw new Error('PROFESSION_TOOL_ITEM_BINDING:OWNERSHIP_STATE_INVALID:' + (ownership.error || 'UNKNOWN'));
  const ownedItems = actorCharacterId === characterState.protagonistId
    ? inventory : (characterInventories[actorCharacterId] || []);
  const world = useWorldStore.getState();
  const game = useGameStore.getState();
  const bindingState = world.professionToolItemBindingState === undefined
    ? createEmptyProfessionToolItemBindingStateV1() : world.professionToolItemBindingState;
  const toolLibrary = world.professionToolLibrary;
  const professionLibrary = world.professionDefinitionLibrary;
  const worldHour = game.gameTimeInHours;
  if (!Number.isSafeInteger(worldHour) || worldHour < 0) {
    throw new Error('PROFESSION_TOOL_ITEM_BINDING:WORLD_HOUR_INVALID');
  }
  return {
    ownedItems: [...ownedItems], bindingState: structuredClone(bindingState),
    toolLibrary, professionLibrary, expectedWorldVersion: game.worldVersion || 0, worldHour,
  };
}
function assertOwnedPhysicalTool(context: BindingContext, itemId: string): Item {
  const matches = context.ownedItems.filter(item => item.id === itemId);
  if (matches.length !== 1) throw new Error('PROFESSION_TOOL_ITEM_BINDING:ACTOR_MUST_OWN_EXACTLY_ONE_ITEM');
  return matches[0];
}
function assertBindingState(state: ProfessionToolItemBindingStateV1, context: BindingContext): void {
  const errors = validateProfessionToolItemBindingStateV1(state, context.toolLibrary, context.professionLibrary);
  if (errors.length) throw new Error('PROFESSION_TOOL_ITEM_BINDING:READBACK_INVALID:' + errors.join('|'));
}
export async function bindProfessionToolItem(input: {
  actorCharacterId: string; itemId: string; toolDefinitionId: string;
  toolDefinitionVersion: number; expectedBindingRevision: number;
}): Promise<ProfessionToolItemBindingStateV1> {
  const initial = readContext(input.actorCharacterId);
  if (initial.bindingState.revision !== input.expectedBindingRevision) {
    throw new Error('PROFESSION_TOOL_ITEM_BINDING:REVISION_CONFLICT');
  }
  const item = assertOwnedPhysicalTool(initial, input.itemId);
  const preview = bindProfessionToolItemV1({
    state: initial.bindingState, toolLibrary: initial.toolLibrary, professionLibrary: initial.professionLibrary,
    item, itemId: input.itemId, toolDefinitionId: input.toolDefinitionId,
    toolDefinitionVersion: input.toolDefinitionVersion, actorCharacterId: input.actorCharacterId,
    boundAtWorldHours: initial.worldHour,
  });
  return executeAuthoritativeMutation({
    mode: 'story', commandType: 'item.transaction', actorId: input.actorCharacterId,
    origin: 'item-transaction:profession-tool-bind',
    parameters: {
      operation: 'profession-tool-bind', itemId: input.itemId,
      toolDefinitionId: input.toolDefinitionId, toolDefinitionVersion: input.toolDefinitionVersion,
      expectedBindingRevision: input.expectedBindingRevision,
    },
    expectedWorldVersion: initial.expectedWorldVersion,
    mutate: () => {
      const latest = readContext(input.actorCharacterId);
      if (latest.bindingState.revision !== input.expectedBindingRevision
        || latest.bindingState.revision !== initial.bindingState.revision) {
        throw new Error('PROFESSION_TOOL_ITEM_BINDING:REVISION_CONFLICT');
      }
      const latestItem = assertOwnedPhysicalTool(latest, input.itemId);
      const next = bindProfessionToolItemV1({
        state: latest.bindingState, toolLibrary: latest.toolLibrary, professionLibrary: latest.professionLibrary,
        item: latestItem, itemId: input.itemId, toolDefinitionId: input.toolDefinitionId,
        toolDefinitionVersion: input.toolDefinitionVersion, actorCharacterId: input.actorCharacterId,
        boundAtWorldHours: latest.worldHour,
      });
      if (next.revision !== preview.revision) throw new Error('PROFESSION_TOOL_ITEM_BINDING:PREVIEW_DIVERGED');
      assertBindingState(next, latest);
      useWorldStore.setState({ professionToolItemBindingState: next });
      const saved = useWorldStore.getState().professionToolItemBindingState;
      if (!saved || JSON.stringify(saved) !== JSON.stringify(next)) {
        throw new Error('PROFESSION_TOOL_ITEM_BINDING:READBACK_MISMATCH');
      }
      assertBindingState(saved, latest);
      return structuredClone(saved);
    },
  });
}
export async function unbindProfessionToolItem(input: {
  actorCharacterId: string; itemId: string; expectedBindingVersion: number;
  expectedBindingRevision: number;
}): Promise<ProfessionToolItemBindingStateV1> {
  const initial = readContext(input.actorCharacterId);
  if (initial.bindingState.revision !== input.expectedBindingRevision) {
    throw new Error('PROFESSION_TOOL_ITEM_BINDING:REVISION_CONFLICT');
  }
  assertOwnedPhysicalTool(initial, input.itemId);
  const preview = unbindProfessionToolItemV1({
    state: initial.bindingState, toolLibrary: initial.toolLibrary, professionLibrary: initial.professionLibrary,
    itemId: input.itemId, expectedBindingVersion: input.expectedBindingVersion,
    actorCharacterId: input.actorCharacterId, unboundAtWorldHours: initial.worldHour,
  });
  return executeAuthoritativeMutation({
    mode: 'story', commandType: 'item.transaction', actorId: input.actorCharacterId,
    origin: 'item-transaction:profession-tool-unbind',
    parameters: {
      operation: 'profession-tool-unbind', itemId: input.itemId,
      expectedBindingVersion: input.expectedBindingVersion,
      expectedBindingRevision: input.expectedBindingRevision,
    },
    expectedWorldVersion: initial.expectedWorldVersion,
    mutate: () => {
      const latest = readContext(input.actorCharacterId);
      if (latest.bindingState.revision !== input.expectedBindingRevision
        || latest.bindingState.revision !== initial.bindingState.revision) {
        throw new Error('PROFESSION_TOOL_ITEM_BINDING:REVISION_CONFLICT');
      }
      assertOwnedPhysicalTool(latest, input.itemId);
      const next = unbindProfessionToolItemV1({
        state: latest.bindingState, toolLibrary: latest.toolLibrary, professionLibrary: latest.professionLibrary,
        itemId: input.itemId, expectedBindingVersion: input.expectedBindingVersion,
        actorCharacterId: input.actorCharacterId, unboundAtWorldHours: latest.worldHour,
      });
      if (next.revision !== preview.revision) throw new Error('PROFESSION_TOOL_ITEM_BINDING:PREVIEW_DIVERGED');
      assertBindingState(next, latest);
      useWorldStore.setState({ professionToolItemBindingState: next });
      const saved = useWorldStore.getState().professionToolItemBindingState;
      if (!saved || JSON.stringify(saved) !== JSON.stringify(next)) {
        throw new Error('PROFESSION_TOOL_ITEM_BINDING:READBACK_MISMATCH');
      }
      assertBindingState(saved, latest);
      return structuredClone(saved);
    },
  });
}
