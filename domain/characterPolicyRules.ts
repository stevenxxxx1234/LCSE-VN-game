import type { Character } from '../types';

function normalizedGender(value: unknown): 'male' | 'female' | 'unknown' {
  const text = String(value ?? '').trim().toLowerCase();
  if (/女|female|woman|girl|f\b/.test(text)) return 'female';
  if (/男|male|man|boy|m\b/.test(text)) return 'male';
  return 'unknown';
}

/** Female protagonist-exclusive policy blocks all non-protagonist male social/relationship edges. */
export function isRelationshipBlockedByProtagonistExclusive(
  a: Pick<Character, 'characterId' | 'gender' | 'protagonistExclusive'>,
  b: Pick<Character, 'characterId' | 'gender' | 'protagonistExclusive'>,
  protagonistId: string | null,
): boolean {
  const exclusiveFemale = normalizedGender(a.gender) === 'female' && a.protagonistExclusive ? a
    : normalizedGender(b.gender) === 'female' && b.protagonistExclusive ? b : null;
  if (!exclusiveFemale) return false;
  const other = exclusiveFemale === a ? b : a;
  return normalizedGender(other.gender) === 'male' && other.characterId !== protagonistId;
}

export function canUseEroticInteractionTarget(character: Pick<Character, 'gender'>): boolean {
  return normalizedGender(character.gender) === 'female';
}



/** Protagonist-exclusive is a player policy reserved for non-protagonist female NPCs. */
export function assertExclusivePolicyTargetAllowed(
  character: Pick<Character, 'characterId' | 'gender' | 'name'>,
  protagonistId: string | null,
  updates: Partial<Pick<Character, 'protagonistExclusive'>>,
): void {
  if (updates.protagonistExclusive !== true) return;
  if (character.characterId && character.characterId === protagonistId) {
    throw new Error('主角不能设置为主角专属 NPC。');
  }
  if (normalizedGender(character.gender) !== 'female') {
    throw new Error(`主角专属规则仅适用于女性 NPC（${character.name}）。`);
  }
}

/** Only the dedicated settings service may change player-owned character policies. */
export function assertCharacterPolicyMutationAllowed(
  current: Pick<Character, 'name' | 'preventDeath' | 'protagonistExclusive'>,
  updates: Partial<Pick<Character, 'preventDeath' | 'protagonistExclusive'>>,
  origin?: string,
): void {
  if (updates.preventDeath !== undefined && updates.preventDeath !== current.preventDeath
      && origin !== 'character-policy:prevent-death:store') {
    throw new Error(`角色「${current.name}」的禁止死亡设置只能通过人物政策管理操作修改。`);
  }
  if (updates.protagonistExclusive !== undefined && updates.protagonistExclusive !== current.protagonistExclusive
      && origin !== 'character-policy:exclusive-memory'
      && origin !== 'character-policy:protagonist-exclusive:store') {
    throw new Error(`角色「${current.name}」的主角专属设置只能通过人物政策管理操作修改。`);
  }
}

/** Refuse a death transition at the domain write boundary for protected living characters. */
export function assertCharacterDeathTransitionAllowed(
  current: Pick<Character, 'lifeStatus' | 'preventDeath' | 'name'>,
  updates: Partial<Pick<Character, 'lifeStatus' | 'preventDeath'>>,
): void {
  if (current.lifeStatus !== 'deceased' && current.preventDeath === true && updates.lifeStatus === 'deceased') {
    throw new Error(`角色「${current.name}」已启用禁止死亡，任何剧情、战斗或世界模拟写入都不能将其改为死亡。`);
  }
}

/** Reject relationship projections that would create a prohibited link in either direction. */
export function assertCharacterRelationshipProjectionAllowed(
  character: Pick<Character, 'characterId' | 'name' | 'gender' | 'protagonistExclusive' | 'relationships' | 'affinities'>,
  otherCharacters: readonly Pick<Character, 'characterId' | 'name' | 'gender' | 'protagonistExclusive'>[],
  protagonistId: string | null,
  projection?: Pick<Character, 'relationships' | 'affinities'>,
): void {
  const relationships = projection?.relationships ?? character.relationships ?? [];
  const affinities = projection?.affinities ?? character.affinities ?? [];
  for (const other of otherCharacters) {
    if (other.characterId === character.characterId || other.name === character.name) continue;
    if (!isRelationshipBlockedByProtagonistExclusive(character, other, protagonistId)) continue;
    if (relationships.some(row => row.with === other.name) || affinities.some(row => row.targetName === other.name)) {
      throw new Error(`角色「${character.name}」已受主角专属关系规则约束，不能与「${other.name}」建立或保留人物关系。`);
    }
  }
}


/** Filter AI-proposed affinity changes that violate a character's exclusive boundary. */
export function filterAllowedAffinityChanges<T extends { source: string; target: string }>(
  changes: readonly T[],
  characters: readonly Pick<Character, 'characterId' | 'name' | 'gender' | 'protagonistExclusive'>[],
  protagonistId: string | null,
): T[] {
  const byName = new Map(characters.map(character => [character.name, character]));
  return changes.filter(change => {
    const source = byName.get(change.source);
    const target = byName.get(change.target);
    if (!source || !target) return true;
    return !isRelationshipBlockedByProtagonistExclusive(source, target, protagonistId);
  });
}
