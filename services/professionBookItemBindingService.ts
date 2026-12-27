import type { Character, Item } from '../types';
import { validateUniqueItemOwnership } from '../domain/itemOwnership';
import {
  bindProfessionBookItemV1, unbindProfessionBookItemV1,
  createEmptyProfessionBookItemBindingStateV1, validateProfessionBookItemBindingStateV1,
  type ProfessionBookItemBindingStateV1,
} from '../domain/professionBookItemBindingRules';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';
import { useWorldStore } from '../stores/useWorldStore';

interface BindingContext {
  actor: Character;
  ownedItems: Item[];
  allItems: Item[];
  bindingState: ProfessionBookItemBindingStateV1;
  bookLibrary: ReturnType<typeof useWorldStore.getState>['professionBookLibrary'];
  professionLibrary: ReturnType<typeof useWorldStore.getState>['professionDefinitionLibrary'];
  expectedWorldVersion: number;
  worldHour: number;
}
function readContext(actorCharacterId: string): BindingContext {
  const characterState = useCharacterStore.getState();
  const characters = characterState.getAllCharacters();
  const actors = characters.filter(row => row.characterId === actorCharacterId);
  if (actors.length !== 1) throw new Error('PROFESSION_BOOK_ITEM_BINDING:ACTOR_NOT_UNIQUE');
  if (actors[0].lifeStatus !== 'alive') throw new Error('PROFESSION_BOOK_ITEM_BINDING:ACTOR_NOT_ALIVE');
  const inventory = useInventoryStore.getState().inventory;
  const characterInventories = useCharacterInventoryStore.getState().inventories;
  const systemInventory = useSystemInventoryStore.getState().inventory;
  const ownership = validateUniqueItemOwnership(inventory, characters, characterInventories, systemInventory);
  if (!ownership.ok) throw new Error('PROFESSION_BOOK_ITEM_BINDING:OWNERSHIP_STATE_INVALID:' + (ownership.error || 'UNKNOWN'));
  const ownedItems = actorCharacterId === characterState.protagonistId
    ? inventory
    : (characterInventories[actorCharacterId] || []);
  const allItems = [
    ...inventory,
    ...Object.values(characterInventories).flat(),
    ...systemInventory,
    ...characters.flatMap(row => Object.values(row.equipment || {}).filter((item): item is Item => !!item)),
  ];
  const world = useWorldStore.getState();
  const game = useGameStore.getState();
  const bindingState = world.professionBookItemBindingState || createEmptyProfessionBookItemBindingStateV1();
  const bookLibrary = world.professionBookLibrary;
  const professionLibrary = world.professionDefinitionLibrary;
  const worldHour = game.gameTimeInHours;
  if (!Number.isSafeInteger(worldHour) || worldHour < 0) {
    throw new Error('PROFESSION_BOOK_ITEM_BINDING:WORLD_HOUR_INVALID');
  }
  return {
    actor: actors[0], ownedItems: [...ownedItems], allItems,
    bindingState: structuredClone(bindingState), bookLibrary, professionLibrary,
    expectedWorldVersion: game.worldVersion || 0, worldHour,
  };
}
function assertOwnedPhysicalBook(context: BindingContext, itemId: string): Item {
  const matches = context.ownedItems.filter(item => item.id === itemId);
  if (matches.length !== 1) throw new Error('PROFESSION_BOOK_ITEM_BINDING:ACTOR_MUST_OWN_EXACTLY_ONE_ITEM');
  return matches[0];
}
function assertBindingState(state: ProfessionBookItemBindingStateV1, context: BindingContext): void {
  const errors = validateProfessionBookItemBindingStateV1(state, context.bookLibrary, context.professionLibrary);
  if (errors.length) throw new Error('PROFESSION_BOOK_ITEM_BINDING:READBACK_INVALID:' + errors.join('|'));
}
export async function bindProfessionBookItem(input: {
  actorCharacterId: string; itemId: string; bookDefinitionId: string;
  bookDefinitionVersion: number; expectedBindingRevision: number;
}): Promise<ProfessionBookItemBindingStateV1> {
  const initial = readContext(input.actorCharacterId);
  if (initial.bindingState.revision !== input.expectedBindingRevision) {
    throw new Error('PROFESSION_BOOK_ITEM_BINDING:REVISION_CONFLICT');
  }
  const item = assertOwnedPhysicalBook(initial, input.itemId);
  const preview = bindProfessionBookItemV1({
    state: initial.bindingState, bookLibrary: initial.bookLibrary, professionLibrary: initial.professionLibrary,
    item, itemId: input.itemId, bookDefinitionId: input.bookDefinitionId,
    bookDefinitionVersion: input.bookDefinitionVersion, actorCharacterId: input.actorCharacterId,
    boundAtWorldHours: initial.worldHour,
  });
  return executeAuthoritativeMutation({
    mode: 'story', commandType: 'item.transaction', actorId: input.actorCharacterId,
    origin: 'item-transaction:profession-book-bind',
    parameters: {
      operation: 'profession-book-bind', itemId: input.itemId,
      bookDefinitionId: input.bookDefinitionId, bookDefinitionVersion: input.bookDefinitionVersion,
      expectedBindingRevision: input.expectedBindingRevision,
    },
    expectedWorldVersion: initial.expectedWorldVersion,
    mutate: () => {
      const latest = readContext(input.actorCharacterId);
      if (latest.bindingState.revision !== input.expectedBindingRevision
        || latest.bindingState.revision !== initial.bindingState.revision) {
        throw new Error('PROFESSION_BOOK_ITEM_BINDING:REVISION_CONFLICT');
      }
      const latestItem = assertOwnedPhysicalBook(latest, input.itemId);
      const next = bindProfessionBookItemV1({
        state: latest.bindingState, bookLibrary: latest.bookLibrary, professionLibrary: latest.professionLibrary,
        item: latestItem, itemId: input.itemId, bookDefinitionId: input.bookDefinitionId,
        bookDefinitionVersion: input.bookDefinitionVersion, actorCharacterId: input.actorCharacterId,
        boundAtWorldHours: latest.worldHour,
      });
      if (next.revision !== preview.revision) throw new Error('PROFESSION_BOOK_ITEM_BINDING:PREVIEW_DIVERGED');
      assertBindingState(next, latest);
      useWorldStore.setState({ professionBookItemBindingState: next });
      const saved = useWorldStore.getState().professionBookItemBindingState;
      if (!saved || JSON.stringify(saved) !== JSON.stringify(next)) {
        throw new Error('PROFESSION_BOOK_ITEM_BINDING:READBACK_MISMATCH');
      }
      assertBindingState(saved, latest);
      return structuredClone(saved);
    },
  });
}
export async function unbindProfessionBookItem(input: {
  actorCharacterId: string; itemId: string; expectedBindingVersion: number;
  expectedBindingRevision: number;
}): Promise<ProfessionBookItemBindingStateV1> {
  const initial = readContext(input.actorCharacterId);
  if (initial.bindingState.revision !== input.expectedBindingRevision) {
    throw new Error('PROFESSION_BOOK_ITEM_BINDING:REVISION_CONFLICT');
  }
  assertOwnedPhysicalBook(initial, input.itemId);
  const preview = unbindProfessionBookItemV1({
    state: initial.bindingState, bookLibrary: initial.bookLibrary, professionLibrary: initial.professionLibrary,
    itemId: input.itemId, expectedBindingVersion: input.expectedBindingVersion,
    actorCharacterId: input.actorCharacterId, unboundAtWorldHours: initial.worldHour,
  });
  return executeAuthoritativeMutation({
    mode: 'story', commandType: 'item.transaction', actorId: input.actorCharacterId,
    origin: 'item-transaction:profession-book-unbind',
    parameters: {
      operation: 'profession-book-unbind', itemId: input.itemId,
      expectedBindingVersion: input.expectedBindingVersion,
      expectedBindingRevision: input.expectedBindingRevision,
    },
    expectedWorldVersion: initial.expectedWorldVersion,
    mutate: () => {
      const latest = readContext(input.actorCharacterId);
      if (latest.bindingState.revision !== input.expectedBindingRevision
        || latest.bindingState.revision !== initial.bindingState.revision) {
        throw new Error('PROFESSION_BOOK_ITEM_BINDING:REVISION_CONFLICT');
      }
      assertOwnedPhysicalBook(latest, input.itemId);
      const next = unbindProfessionBookItemV1({
        state: latest.bindingState, bookLibrary: latest.bookLibrary, professionLibrary: latest.professionLibrary,
        itemId: input.itemId, expectedBindingVersion: input.expectedBindingVersion,
        actorCharacterId: input.actorCharacterId, unboundAtWorldHours: latest.worldHour,
      });
      if (next.revision !== preview.revision) throw new Error('PROFESSION_BOOK_ITEM_BINDING:PREVIEW_DIVERGED');
      assertBindingState(next, latest);
      useWorldStore.setState({ professionBookItemBindingState: next });
      const saved = useWorldStore.getState().professionBookItemBindingState;
      if (!saved || JSON.stringify(saved) !== JSON.stringify(next)) {
        throw new Error('PROFESSION_BOOK_ITEM_BINDING:READBACK_MISMATCH');
      }
      assertBindingState(saved, latest);
      return structuredClone(saved);
    },
  });
}
