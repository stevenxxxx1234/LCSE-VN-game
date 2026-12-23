import { normalizeAffinityRecords } from './affinityRules';
import { normalizeCharacterDisplayName } from './characterIdentityRules';

export interface RelationshipProjectionInput {
  characterId?: string;
  name: string;
  affinities?: Array<{ targetName: string; affinityValue: number }>;
  relationships?: Array<{ with: string; type: string }>;
}

export interface RelationshipPairProjection {
  a: string;
  b: string;
  tags: string[];
  aToB?: number;
  bToA?: number;
  met: true;
}

/**
 * Builds a deterministic, directed projection from legacy Character relationship
 * fields into the shared RelationEdge graph. Both story and erotic interaction
 * continue to reference the same pair and the same directed values.
 */
export function buildRelationshipPairProjections(
  characters: RelationshipProjectionInput[],
): RelationshipPairProjection[] {
  const byName = new Map(characters.filter(item => typeof item?.name === 'string' && item.name.trim()).map(item => [item.name, item]));
  const pairs = new Map<string, RelationshipPairProjection>();
  const ensurePair = (left: string, right: string): RelationshipPairProjection => {
    const [a, b] = [left, right].sort((x, y) => x.localeCompare(y));
    const key = JSON.stringify([a, b]);
    let pair = pairs.get(key);
    if (!pair) {
      pair = { a, b, tags: [], met: true };
      pairs.set(key, pair);
    }
    return pair;
  };

  for (const character of byName.values()) {
    for (const affinity of character.affinities || []) {
      const target = affinity?.targetName;
      if (!target || target === character.name || !byName.has(target) || !Number.isFinite(affinity.affinityValue)) continue;
      const pair = ensurePair(character.name, target);
      if (character.name === pair.a) {
        pair.aToB = Math.max(-100, Math.min(100, affinity.affinityValue));
      } else {
        pair.bToA = Math.max(-100, Math.min(100, affinity.affinityValue));
      }
    }
    for (const relationship of character.relationships || []) {
      const target = relationship?.with;
      const tag = typeof relationship?.type === 'string' ? relationship.type.trim() : '';
      if (!target || target === character.name || !byName.has(target) || !tag) continue;
      const pair = ensurePair(character.name, target);
      if (!pair.tags.includes(tag)) pair.tags.push(tag);
    }
  }

  return [...pairs.values()]
    .map(pair => ({ ...pair, tags: pair.tags.sort((a, b) => a.localeCompare(b)) }))
    .sort((a, b) => a.a.localeCompare(b.a) || a.b.localeCompare(b.b));
}


export interface RelationshipAffinityPairChange {
  a: string;
  b: string;
  /** Changed direction from sorted endpoint a to b. */
  aToB?: number;
  /** Changed direction from sorted endpoint b to a. */
  bToA?: number;
  /** True when a display-name endpoint was present before with a different CharacterId. */
  endpointIdentityChanged?: boolean;
  /** True when an endpoint name collides under the Character identity normalizer. */
  endpointNameAmbiguous?: boolean;
}

function projectionCharacterIdentity(character: RelationshipProjectionInput): string {
  const characterId = String(character.characterId || '').trim();
  return characterId ? `id:${characterId}` : `name:${character.name}`;
}

/**
 * Compute only directed affinity rows that changed between two caller-owned
 * character snapshots. Relation tags, met state, and unchanged directions are
 * deliberately excluded: absence is not a deletion instruction, and this
 * delta is suitable for projecting legacy interaction-engine writes without
 * replacing unresolved RelationEdge facts.
 */
export function buildChangedAffinityPairProjections(
  previousCharacters: RelationshipProjectionInput[],
  currentCharacters: RelationshipProjectionInput[],
): RelationshipAffinityPairChange[] {
  const previousByIdentity = new Map(previousCharacters.map(character => [projectionCharacterIdentity(character), character]));
  const previousByName = new Map(previousCharacters.map(character => [character.name, character]));
  const currentByName = new Map(currentCharacters.map(character => [character.name, character]));
  const countNormalizedNames = (characters: RelationshipProjectionInput[]) => {
    const counts = new Map<string, number>();
    for (const character of characters) {
      const normalized = normalizeCharacterDisplayName(character.name);
      if (normalized) counts.set(normalized, (counts.get(normalized) || 0) + 1);
    }
    return counts;
  };
  const previousNameCounts = countNormalizedNames(previousCharacters);
  const currentNameCounts = countNormalizedNames(currentCharacters);
  const changes = new Map<string, RelationshipAffinityPairChange>();

  for (const source of currentCharacters) {
    if (!source?.name) continue;
    const previousSource = previousByIdentity.get(projectionCharacterIdentity(source));
    const previousAffinities = new Map(
      normalizeAffinityRecords(previousSource?.affinities || []).map(record => [record.targetName, record.affinityValue]),
    );
    const normalizedCurrent = normalizeAffinityRecords(source.affinities || []);

    for (const affinity of normalizedCurrent) {
      const target = currentByName.get(affinity.targetName);
      if (!target || target.name === source.name) continue;
      const previousSourceByName = previousByName.get(source.name);
      const sourceIdentityChanged = !!previousSourceByName
        && projectionCharacterIdentity(previousSourceByName) !== projectionCharacterIdentity(source);
      const previousTarget = previousByName.get(target.name);
      const targetIdentityUnchanged = !!previousTarget
        && projectionCharacterIdentity(previousTarget) === projectionCharacterIdentity(target);
      const targetIdentityChanged = !!previousTarget && !targetIdentityUnchanged;
      const endpointIdentityChanged = sourceIdentityChanged || targetIdentityChanged;
      const sourceNameKey = normalizeCharacterDisplayName(source.name);
      const targetNameKey = normalizeCharacterDisplayName(target.name);
      const endpointNameAmbiguous = (previousNameCounts.get(sourceNameKey) || 0) > 1
        || (currentNameCounts.get(sourceNameKey) || 0) > 1
        || (previousNameCounts.get(targetNameKey) || 0) > 1
        || (currentNameCounts.get(targetNameKey) || 0) > 1;
      const previousValue = previousAffinities.get(target.name);
      const changed = !previousSource || !targetIdentityUnchanged
        || previousValue === undefined || previousValue !== affinity.affinityValue;
      if (!changed) continue;

      const [a, b] = [source.name, target.name].sort((left, right) => left.localeCompare(right));
      const key = JSON.stringify([a, b]);
      const pair = changes.get(key) || { a, b };
      if (endpointIdentityChanged) pair.endpointIdentityChanged = true;
      if (endpointNameAmbiguous) pair.endpointNameAmbiguous = true;
      if (source.name === a) pair.aToB = affinity.affinityValue;
      else pair.bToA = affinity.affinityValue;
      changes.set(key, pair);
    }
  }

  return [...changes.values()].sort((left, right) => left.a.localeCompare(right.a) || left.b.localeCompare(right.b));
}

export function pruneOrphanedRelationEdgeIds(
  edgeEndpoints: Array<{ id: string; a: string; b: string }>,
  activeCharacterNames: string[],
): string[] {
  const active = new Set(activeCharacterNames);
  return edgeEndpoints.filter(edge => !active.has(edge.a) || !active.has(edge.b)).map(edge => edge.id).sort();
}

/**
 * Re-keys the single shared relationship graph when a character is renamed.
 * Directional values remain attached to the same real-world direction even when
 * the lexical ordering of the two endpoint names changes.
 */
export function renameRelationEdgeEndpoints<T extends { id: string; a: string; b: string; aToB: number; bToA: number; tags: string[]; sources: string[] }>(
  edges: Record<string, T>,
  oldName: string,
  newName: string,
): Record<string, Omit<T, 'aToBTrack' | 'bToATrack'>> {
  const oldValue = String(oldName || '').trim();
  const newValue = String(newName || '').trim();
  if (!oldValue || !newValue || oldValue === newValue) throw new Error('关系图重命名参数无效');

  const result: Record<string, Omit<T, 'aToBTrack' | 'bToATrack'>> = {};
  for (const edge of Object.values(edges || {})) {
    const renamedA = edge.a === oldValue ? newValue : edge.a;
    const renamedB = edge.b === oldValue ? newValue : edge.b;
    if (!renamedA || !renamedB || renamedA === renamedB) {
      throw new Error('角色重命名会产生自我关系边，已拒绝提交');
    }
    const [a, b] = [renamedA, renamedB].sort();
    const id = `${a}::${b}`;
    if (result[id]) throw new Error('角色重命名会合并两条现有关系边，已拒绝覆盖');
    const directionUnchanged = a === renamedA;
    const { aToBTrack: _legacyATrack, bToATrack: _legacyBTrack, ...sharedEdge } = edge as T & { aToBTrack?: unknown; bToATrack?: unknown };
    result[id] = {
      ...sharedEdge,
      id,
      a,
      b,
      aToB: directionUnchanged ? edge.aToB : edge.bToA,
      bToA: directionUnchanged ? edge.bToA : edge.aToB,
      tags: [...new Set((edge.tags || []).filter(Boolean))],
      sources: [...new Set((edge.sources || []).filter(Boolean))],
    } as Omit<T, 'aToBTrack' | 'bToATrack'>;
  }
  return result;
}
