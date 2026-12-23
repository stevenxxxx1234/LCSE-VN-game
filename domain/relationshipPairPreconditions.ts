import { isValidCharacterId } from './characterIdentity';
import { normalizeCharacterDisplayName } from './characterIdentityRules';

export interface RelationshipPairEndpointSnapshot {
  characterId?: string;
  name: string;
  entityVersion?: number;
}

export interface RelationshipPairPreconditionInput<T extends RelationshipPairEndpointSnapshot = RelationshipPairEndpointSnapshot> {
  expectedWorldVersion: number;
  actualWorldVersion: number;
  endpointA: T;
  endpointB: T;
  currentCharacters: readonly T[];
}

/**
 * Fail-closed identity/version guard for a prepared relationship pair.
 * Display names remain the persisted RelationEdge key for compatibility, but
 * they are never used to recover a missing or replaced stable identity.
 */
export function assertRelationshipPairPreconditions<T extends RelationshipPairEndpointSnapshot>(input: RelationshipPairPreconditionInput<T>): {
  latestA: T;
  latestB: T;
} {
  if (!Number.isSafeInteger(input.expectedWorldVersion) || input.expectedWorldVersion < 0
    || input.actualWorldVersion !== input.expectedWorldVersion) {
    throw new Error('关系计划对应的世界版本已变化，拒绝提交过期关系。');
  }

  const resolve = (captured: T): T => {
    if (!isValidCharacterId(captured.characterId)
      || !Number.isSafeInteger(captured.entityVersion) || (captured.entityVersion as number) < 0) {
      throw new Error('关系端点缺少可验证的 CharacterId 或 entityVersion，拒绝按显示名推断身份。');
    }
    const matches = input.currentCharacters.filter(character => character.characterId === captured.characterId);
    if (matches.length !== 1) throw new Error('关系端点 CharacterId 不存在或不唯一，拒绝写入。');
    const latest = matches[0];
    if (latest.name !== captured.name) throw new Error('关系端点显示名已变化，拒绝提交过期关系。');
    if (!Number.isSafeInteger(latest.entityVersion) || latest.entityVersion !== captured.entityVersion) {
      throw new Error('关系端点 entityVersion 已变化，拒绝提交过期关系。');
    }
    const normalizedName = normalizeCharacterDisplayName(captured.name);
    if (!normalizedName || input.currentCharacters.some(character => character.characterId !== captured.characterId
      && normalizeCharacterDisplayName(character.name) === normalizedName)) {
      throw new Error('关系端点显示名存在 NFKC/空白规范化碰撞，拒绝推断身份。');
    }
    return latest;
  };

  const latestA = resolve(input.endpointA);
  const latestB = resolve(input.endpointB);
  if (latestA.characterId === latestB.characterId || latestA.name === latestB.name) {
    throw new Error('关系双方必须是两个不同且身份明确的角色。');
  }
  return { latestA, latestB };
}
