import type { Character } from '../types';

/** Display names are unique across every extant identity, including deceased characters. */
export function normalizeCharacterDisplayName(value: unknown): string {
  return String(value ?? '').normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
}

export function findCharacterNameCollision(
  characters: readonly Pick<Character, 'name' | 'characterId'>[],
  requestedName: unknown,
  excludeCharacterId?: string,
): Character | undefined {
  const normalized = normalizeCharacterDisplayName(requestedName);
  if (!normalized) return undefined;
  return characters.find(character => character.characterId !== excludeCharacterId
    && normalizeCharacterDisplayName(character.name) === normalized) as Character | undefined;
}

export function assertUniqueCharacterDisplayName(
  characters: readonly Pick<Character, 'name' | 'characterId'>[],
  requestedName: unknown,
  excludeCharacterId?: string,
): string {
  const displayName = String(requestedName ?? '').normalize('NFKC').trim().replace(/\s+/gu, ' ');
  if (!displayName) throw new Error('人物姓名不能为空。');
  if (displayName.length > 64) throw new Error('人物姓名不能超过 64 个字符。');
  if (displayName.includes('::')) throw new Error('人物姓名不能包含关系边保留分隔符“::”。');
  const collision = findCharacterNameCollision(characters, displayName, excludeCharacterId);
  if (collision) throw new Error(`人物姓名“${displayName}”已被使用（包括已故人物），不能重复登记。`);
  return displayName;
}

export function findLegacyDuplicateCharacterNames(
  characters: readonly Pick<Character, 'name' | 'characterId'>[],
): Array<{ normalizedName: string; characterIds: string[]; names: string[] }> {
  const groups = new Map<string, Array<{ name: string; characterId: string }>>();
  for (const character of characters) {
    const normalizedName = normalizeCharacterDisplayName(character.name);
    if (!normalizedName) continue;
    const group = groups.get(normalizedName) ?? [];
    group.push({ name: character.name, characterId: character.characterId || '' });
    groups.set(normalizedName, group);
  }
  return [...groups.entries()].filter(([, group]) => group.length > 1).map(([normalizedName, group]) => ({
    normalizedName,
    characterIds: group.map(row => row.characterId),
    names: group.map(row => row.name),
  }));
}

export function isLivingCharacter(character: { lifeStatus?: string }): boolean {
  return character.lifeStatus !== 'deceased';
}

export function matchesCharacterRegistrySearch(
  character: Pick<Character, 'name' | 'description' | 'relationships' | 'affinities'>,
  query: unknown,
): boolean {
  const normalizedQuery = normalizeCharacterDisplayName(query);
  if (!normalizedQuery) return true;
  const haystack = [
    character.name,
    character.description,
    ...(character.relationships || []).flatMap(row => [row.with, row.type]),
    ...(character.affinities || []).map(row => row.targetName),
  ].map(normalizeCharacterDisplayName).join('\n');
  return haystack.includes(normalizedQuery);
}
