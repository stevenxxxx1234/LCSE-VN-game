import type { Character } from '../types';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { executeAuthoritativeMutation } from './authoritativeMutation';

export async function updateCharacterByIdAuthoritatively(
  characterId: string,
  updates: Partial<Character>,
  origin = 'character-sheet:edit',
  expectedEntityVersion?: number,
  commandId?: string,
): Promise<void> {
  if (!characterId || !/^char_[A-Za-z0-9_-]{8,80}$/.test(characterId) || !updates || typeof updates !== 'object' || Array.isArray(updates)) {
    throw new Error('角色修改请求缺少有效 CharacterId 或更新数据');
  }
  const initial = useCharacterStore.getState().getAllCharacters().find(character => character.characterId === characterId);
  if (!initial) throw new Error(`角色身份 ${characterId} 不存在，无法修改`);
  const fields = Object.keys(updates).filter(field => !['characterId', 'entityVersion', 'name'].includes(field)).sort();
  if (fields.length === 0) return;
  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'character.update',
    actorId: useCharacterStore.getState().getProtagonist()?.characterId || 'system',
    targetId: characterId,
    origin,
    parameters: { characterId, fields },
    commandId,
    mutate: () => {
      const latest = useCharacterStore.getState().getAllCharacters().find(character => character.characterId === characterId);
      if (!latest) throw new Error(`角色身份 ${characterId} 在修改提交前已不存在`);
      if (expectedEntityVersion !== undefined && (latest.entityVersion || 0) !== expectedEntityVersion) {
        throw new Error(`角色 ${latest.name} 在操作期间已被其他操作修改，已拒绝覆盖较新的资料`);
      }
      useCharacterStore.getState()._internal_updateCharacter(characterId, updates, {
        origin: `${origin}:store-projection`, parameters: { characterId, fields },
      });
      return undefined;
    },
  });
}

/** Compatibility adapter for older callers: names are accepted only when unique. */
export async function updateCharacterAuthoritatively(
  characterIdentifier: string,
  updates: Partial<Character>,
  origin = 'character-sheet:edit',
  expectedEntityVersion?: number,
): Promise<void> {
  if (!characterIdentifier || !updates || typeof updates !== 'object' || Array.isArray(updates)) {
    throw new Error('角色修改请求无效');
  }
  const characters = useCharacterStore.getState().getAllCharacters();
  const byId = characters.find(character => character.characterId === characterIdentifier);
  if (byId) return updateCharacterByIdAuthoritatively(byId.characterId!, updates, origin, expectedEntityVersion);
  const byName = characters.filter(character => character.name === characterIdentifier);
  if (byName.length !== 1 || !byName[0].characterId) {
    throw new Error(byName.length === 0
      ? `角色 ${characterIdentifier} 不存在，无法修改`
      : `角色姓名“${characterIdentifier}”不唯一，请使用 CharacterId 修改`);
  }
  return updateCharacterByIdAuthoritatively(byName[0].characterId, updates, origin, expectedEntityVersion);
}

/** Small shared error adapter for non-component callers. */
export function reportCharacterMutationError(error: unknown): void {
  useGameStore.getState()._setError(error instanceof Error ? error.message : String(error));
}
