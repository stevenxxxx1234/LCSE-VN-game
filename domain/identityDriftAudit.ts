/**
 * V20.54 Stage2C read-only audit for Faction roles, name-based Locations,
 * and RelationshipEdge/Character compatibility projections.
 *
 * This module deliberately does not normalize, repair, migrate, or write any
 * Store. It distinguishes observed conflicts from missing/incomplete evidence.
 */
export type IdentityDriftStatus = 'VALID' | 'INCOMPLETE' | 'CONFLICT';
export type IdentityDriftSeverity = 'error' | 'warning';
export type IdentityDriftCode =
  | 'DRIFT_DOMAIN_NOT_PROVIDED'
  | 'FACTION_CHARACTER_REFERENCE_UNRESOLVED'
  | 'FACTION_ROLE_ASSIGNMENT_DUPLICATE'
  | 'FACTION_SINGLETON_ROLE_MULTIPLE'
  | 'FACTION_SINGLETON_ROLE_MISMATCH'
  | 'FACTION_ROLE_NAME_STALE'
  | 'FACTION_ROLE_NOT_IN_MEMBER_IDS'
  | 'FACTION_MEMBER_ID_DUPLICATE'
  | 'FACTION_LEGACY_MEMBER_UNRESOLVED'
  | 'FACTION_LEGACY_MEMBER_AMBIGUOUS'
  | 'FACTION_LEGACY_MEMBER_NOT_IN_MEMBER_IDS'
  | 'FACTION_LEGACY_MEMBER_NAME_MISSING'
  | 'FACTION_LEGACY_LEADER_MISMATCH'
  | 'FACTION_LEGACY_LEADER_ID_MISMATCH'
  | 'LOCATION_REFERENCE_UNRESOLVED'
  | 'LOCATION_REFERENCE_AMBIGUOUS'
  | 'RELATIONSHIP_ENDPOINT_UNRESOLVED'
  | 'RELATIONSHIP_ENDPOINT_AMBIGUOUS'
  | 'RELATIONSHIP_EDGE_KEY_MISMATCH'
  | 'RELATIONSHIP_EDGE_DUPLICATE'
  | 'RELATIONSHIP_SELF_EDGE'
  | 'RELATIONSHIP_EDGE_MISSING'
  | 'RELATIONSHIP_TAG_PROJECTION_DRIFT'
  | 'RELATIONSHIP_AFFINITY_PROJECTION_DRIFT';

export interface IdentityDriftDiagnostic {
  severity: IdentityDriftSeverity;
  code: IdentityDriftCode;
  domain: 'snapshot' | 'faction' | 'location' | 'relationship';
  entityId?: string;
  message: string;
}

export interface DriftCharacter {
  characterId?: string;
  name: string;
  location?: { countryName?: string; cityName?: string };
  affinities?: readonly { targetName: string; affinityValue: number }[];
  relationships?: readonly { with: string; type: string }[];
}

export interface DriftFaction {
  id: string;
  name: string;
  memberCharacterIds?: readonly string[];
  members?: readonly string[];
  leader?: string;
  leaderCharacterId?: string;
  ownerCharacterId?: string;
  controllerCharacterId?: string;
  roleAssignments?: readonly {
    characterId?: string;
    characterName?: string;
    roleKind?: string;
    title?: string;
  }[];
}

export interface DriftCity { id: string; name: string; parentRegionId?: string; level?: string; depth?: number; factions?: readonly DriftFaction[] }
export interface DriftCountry { id: string; name: string; level?: string; factions?: readonly DriftFaction[]; cities?: readonly DriftCity[] }
export interface DriftRelationshipEdge {
  storeKey?: string;
  id?: string;
  a: string;
  b: string;
  tags?: readonly string[];
  aToB?: number;
  bToA?: number;
  met?: boolean;
}

export interface IdentityDriftAuditInput {
  characters?: readonly DriftCharacter[];
  countries?: readonly DriftCountry[];
  relationshipEdges?: readonly DriftRelationshipEdge[];
}

export interface IdentityDriftAuditResult {
  status: IdentityDriftStatus;
  diagnostics: IdentityDriftDiagnostic[];
  counts: { characters: number; countries: number; cities: number; factions: number; relationships: number };
}

function push(
  diagnostics: IdentityDriftDiagnostic[], severity: IdentityDriftSeverity,
  code: IdentityDriftCode, domain: IdentityDriftDiagnostic['domain'],
  message: string, entityId?: string,
): void {
  diagnostics.push({ severity, code, domain, message, ...(entityId ? { entityId } : {}) });
}

function clean(value: unknown): string { return typeof value === 'string' ? value.trim() : ''; }
function sortedUnique(values: readonly string[] | undefined): string[] {
  return [...new Set((values || []).map(clean).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
function sameStrings(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/** Inspect a complete or partial snapshot without changing caller-owned data. */
export function inspectIdentityDrift(input: IdentityDriftAuditInput): IdentityDriftAuditResult {
  const diagnostics: IdentityDriftDiagnostic[] = [];
  if (!Array.isArray(input.characters)) {
    push(diagnostics, 'warning', 'DRIFT_DOMAIN_NOT_PROVIDED', 'snapshot', 'Character 快照未提供，跨域引用与投影无法完整判断。');
  }
  if (!Array.isArray(input.countries)) {
    push(diagnostics, 'warning', 'DRIFT_DOMAIN_NOT_PROVIDED', 'snapshot', 'World/Faction 快照未提供，势力角色与地点引用无法检查。');
  }
  if (!Array.isArray(input.relationshipEdges)) {
    push(diagnostics, 'warning', 'DRIFT_DOMAIN_NOT_PROVIDED', 'snapshot', 'Relationship Edge 快照未提供，关系投影无法与边状态比较。');
  }

  const characters: readonly DriftCharacter[] = Array.isArray(input.characters) ? input.characters : [];
  const countries: readonly DriftCountry[] = Array.isArray(input.countries) ? input.countries : [];
  const edges: readonly DriftRelationshipEdge[] = Array.isArray(input.relationshipEdges) ? input.relationshipEdges : [];
  const byCharacterId = new Map(characters.filter(row => clean(row.characterId)).map(row => [clean(row.characterId), row]));
  const byName = new Map<string, DriftCharacter[]>();
  for (const character of characters) {
    const name = clean(character.name);
    if (name) byName.set(name, [...(byName.get(name) || []), character]);
  }

  // Faction role semantics: owner and controller remain distinct. Legacy
  // `leader`/`leaderCharacterId` is treated as the old controller alias only.
  const allCities: DriftCity[] = [];
  const allFactions: DriftFaction[] = [];
  for (const country of countries) {
    const cities = country.cities || [];
    allCities.push(...cities);
    allFactions.push(...(country.factions || []));
    for (const city of cities) allFactions.push(...(city.factions || []));
  }
  for (const faction of allFactions) {
    const memberIds = (faction.memberCharacterIds || []).map(clean).filter(Boolean);
    const memberSet = new Set(memberIds);
    if (memberSet.size !== memberIds.length) {
      push(diagnostics, 'error', 'FACTION_MEMBER_ID_DUPLICATE', 'faction', `势力“${faction.name}”的 memberCharacterIds 含重复身份。`, faction.id);
    }
    for (const id of memberSet) {
      if (!byCharacterId.has(id)) push(diagnostics, 'warning', 'FACTION_CHARACTER_REFERENCE_UNRESOLVED', 'faction',
        `势力“${faction.name}”的成员 CharacterId“${id}”无法在角色快照中解析。`, faction.id);
    }

    const assignments = faction.roleAssignments || [];
    const assignmentKeys = new Set<string>();
    const roleIds = new Map<string, Set<string>>();
    for (const assignment of assignments) {
      const characterId = clean(assignment.characterId);
      const roleKind = clean(assignment.roleKind);
      if (!characterId || !roleKind) continue;
      const roleKey = roleKind === 'leader' ? 'controller' : roleKind;
      const uniqueKey = `${roleKey}\u0000${characterId}`;
      if (assignmentKeys.has(uniqueKey)) push(diagnostics, 'error', 'FACTION_ROLE_ASSIGNMENT_DUPLICATE', 'faction',
        `势力“${faction.name}”存在重复的 ${roleKey} 角色分配。`, faction.id);
      assignmentKeys.add(uniqueKey);
      const ids = roleIds.get(roleKey) || new Set<string>();
      ids.add(characterId);
      roleIds.set(roleKey, ids);
      const character = byCharacterId.get(characterId);
      if (!character) push(diagnostics, 'warning', 'FACTION_CHARACTER_REFERENCE_UNRESOLVED', 'faction',
        `势力“${faction.name}”的 ${roleKey} 分配引用了不存在的 CharacterId“${characterId}”。`, faction.id);
      else if (clean(assignment.characterName) && clean(assignment.characterName) !== clean(character.name)) {
        push(diagnostics, 'warning', 'FACTION_ROLE_NAME_STALE', 'faction',
          `势力“${faction.name}”的 ${roleKey} 分配名称“${assignment.characterName}”与当前角色显示名不一致；保留 ID，不自动改名。`, faction.id);
      }
      if (!memberSet.has(characterId)) push(diagnostics, 'warning', 'FACTION_ROLE_NOT_IN_MEMBER_IDS', 'faction',
        `势力“${faction.name}”的 ${roleKey} 角色未出现在 memberCharacterIds；需核对成员语义与兼容投影。`, faction.id);
    }

    for (const role of ['owner', 'controller']) {
      const ids = roleIds.get(role) || new Set<string>();
      if (ids.size > 1) push(diagnostics, 'error', 'FACTION_SINGLETON_ROLE_MULTIPLE', 'faction',
        `势力“${faction.name}”存在多个不同的 ${role} roleAssignments；所有者与掌控人仍分别判断。`, faction.id);
      const pointer = role === 'owner' ? clean(faction.ownerCharacterId)
        : clean(faction.controllerCharacterId) || clean(faction.leaderCharacterId);
      if (pointer && ids.size === 1 && !ids.has(pointer)) push(diagnostics, 'warning', 'FACTION_SINGLETON_ROLE_MISMATCH', 'faction',
        `势力“${faction.name}”的 ${role} 身份指针与 roleAssignments 指向不同角色；旧 leader 字段按 controller 兼容语义解释。`, faction.id);
    }

    const legacyNames = faction.members || [];
    for (const legacyNameRaw of legacyNames) {
      const legacyName = clean(legacyNameRaw);
      if (!legacyName) continue;
      const matches = byName.get(legacyName) || [];
      if (matches.length === 0) push(diagnostics, 'warning', 'FACTION_LEGACY_MEMBER_UNRESOLVED', 'faction',
        `势力“${faction.name}”的旧名称成员“${legacyName}”无法解析；保留兼容记录。`, faction.id);
      else if (matches.length > 1) push(diagnostics, 'warning', 'FACTION_LEGACY_MEMBER_AMBIGUOUS', 'faction',
        `势力“${faction.name}”的旧名称成员“${legacyName}”无法唯一解析；拒绝按名称合并。`, faction.id);
      else {
        const id = clean(matches[0].characterId);
        if (id && !memberSet.has(id)) push(diagnostics, 'warning', 'FACTION_LEGACY_MEMBER_NOT_IN_MEMBER_IDS', 'faction',
          `势力“${faction.name}”的旧成员名称“${legacyName}”可解析，但其 CharacterId 未出现在成员 ID 集合。`, faction.id);
      }
    }
    for (const id of memberSet) {
      const character = byCharacterId.get(id);
      if (character && !legacyNames.some(name => clean(name) === clean(character.name))) {
        push(diagnostics, 'warning', 'FACTION_LEGACY_MEMBER_NAME_MISSING', 'faction',
          `势力“${faction.name}”的成员 ID“${id}”没有对应的当前名称投影；该差异可能来自旧档或投影未同步。`, faction.id);
      }
    }
    const legacyLeader = clean(faction.leader);
    const legacyLeaderId = clean(faction.leaderCharacterId);
    const currentControllerId = clean(faction.controllerCharacterId);
    if (legacyLeaderId && currentControllerId && legacyLeaderId !== currentControllerId) {
      push(diagnostics, 'warning', 'FACTION_LEGACY_LEADER_ID_MISMATCH', 'faction',
        `势力“${faction.name}”的旧 leaderCharacterId 与 controllerCharacterId 指向不同角色；迁移优先级不得被误读为二者相同。`, faction.id);
    }
    const controllerId = currentControllerId || legacyLeaderId;
    if (legacyLeader && controllerId) {
      const controller = byCharacterId.get(controllerId);
      if (controller && clean(controller.name) !== legacyLeader) push(diagnostics, 'warning', 'FACTION_LEGACY_LEADER_MISMATCH', 'faction',
        `势力“${faction.name}”的旧 leader 名称与稳定 controller 身份不一致；不覆盖任一字段。`, faction.id);
    }
  }

  // Character.location is intentionally still a name pair. Duplicate world
  // display names are legal, so only a unique pair resolves deterministically.
  if (Array.isArray(input.countries)) {
    for (const character of characters) {
      const countryName = clean(character.location?.countryName);
      const cityName = clean(character.location?.cityName);
      if (!countryName || !cityName) continue;
      const matches = countries.filter(country => clean(country.name) === countryName).flatMap(country => [
        ...(clean(country.name) === cityName ? [{ country, city: undefined }] : []),
        ...(country.cities || []).filter(city => clean(city.name) === cityName).map(city => ({ country, city })),
      ]);
      if (matches.length === 0) push(diagnostics, 'warning', 'LOCATION_REFERENCE_UNRESOLVED', 'location',
        `人物“${character.name}”的位置“${countryName}/${cityName}”无法映射到当前世界图谱。`, character.characterId);
      else if (matches.length > 1) push(diagnostics, 'warning', 'LOCATION_REFERENCE_AMBIGUOUS', 'location',
        `人物“${character.name}”的位置“${countryName}/${cityName}”匹配多个合法同名地点；当前没有 LocationId 可消歧。`, character.characterId);
    }
  }

  // Rebuild the exact legacy projection shape without importing or mutating any
  // Store. Edge endpoints are sorted for persistence, while aToB/bToA remain
  // directed from the sorted endpoint a/b respectively.
  const projected = new Map<string, { a: string; b: string; tags: Set<string>; aToB?: number; bToA?: number }>();
  const ensureProjection = (left: string, right: string) => {
    const [a, b] = [left, right].sort();
    const key = `${a}\u0000${b}`;
    let row = projected.get(key);
    if (!row) { row = { a, b, tags: new Set<string>() }; projected.set(key, row); }
    return row;
  };
  for (const character of characters) {
    const source = clean(character.name);
    if (!source) continue;
    for (const affinity of character.affinities || []) {
      const target = clean(affinity.targetName);
      if (!target || target === source || !(byName.get(target)?.length) || !Number.isFinite(affinity.affinityValue)) continue;
      const row = ensureProjection(source, target);
      const value = Math.max(-100, Math.min(100, affinity.affinityValue));
      if (source === row.a) row.aToB = value; else row.bToA = value;
    }
    for (const relationship of character.relationships || []) {
      const target = clean(relationship.with);
      const tag = clean(relationship.type);
      if (!target || target === source || !(byName.get(target)?.length) || !tag) continue;
      ensureProjection(source, target).tags.add(tag);
    }
  }

  const edgeByPair = new Map<string, { edge: DriftRelationshipEdge; a: string; b: string; aToB?: number; bToA?: number }>();
  for (const edge of edges) {
    const rawA = clean(edge.a); const rawB = clean(edge.b);
    if (!rawA || !rawB) continue;
    if (rawA === rawB) {
      push(diagnostics, 'error', 'RELATIONSHIP_SELF_EDGE', 'relationship', `关系边不能连接同一人物“${rawA}”。`, edge.id || edge.storeKey);
      continue;
    }
    for (const endpoint of [rawA, rawB]) {
      const hits = byName.get(endpoint) || [];
      if (hits.length === 0) push(diagnostics, 'warning', 'RELATIONSHIP_ENDPOINT_UNRESOLVED', 'relationship', `关系边端点“${endpoint}”无法解析到当前角色。`, edge.id || edge.storeKey);
      else if (hits.length > 1) push(diagnostics, 'warning', 'RELATIONSHIP_ENDPOINT_AMBIGUOUS', 'relationship', `关系边端点“${endpoint}”无法唯一解析到当前角色。`, edge.id || edge.storeKey);
    }
    const [a, b] = [rawA, rawB].sort();
    const canonicalId = `${a}::${b}`;
    const legacyRawId = `${rawA}::${rawB}`;
    const acceptedKeys = new Set([canonicalId, legacyRawId]);
    if ((edge.id && !acceptedKeys.has(edge.id)) || (edge.storeKey && !acceptedKeys.has(edge.storeKey))) {
      push(diagnostics, 'error', 'RELATIONSHIP_EDGE_KEY_MISMATCH', 'relationship',
        `关系边 ID/Store 键与端点不一致；当前存档兼容路径只接受规范键或原始端点顺序键。`, edge.id || edge.storeKey);
    }
    if (edge.aToB !== undefined && (!Number.isFinite(edge.aToB) || edge.aToB < -100 || edge.aToB > 100)
      || edge.bToA !== undefined && (!Number.isFinite(edge.bToA) || edge.bToA < -100 || edge.bToA > 100)) {
      push(diagnostics, 'error', 'RELATIONSHIP_EDGE_KEY_MISMATCH', 'relationship', `关系边“${canonicalId}”的有向好感值超出合法范围。`, canonicalId);
    }
    const prior = edgeByPair.get(canonicalId);
    if (prior) {
      push(diagnostics, 'error', 'RELATIONSHIP_EDGE_DUPLICATE', 'relationship', `关系图中存在重复端点对“${canonicalId}”。`, canonicalId);
      continue;
    }
    // Save preflight swaps the directional values when the raw endpoint order
    // is reversed to canonical sorted order.
    edgeByPair.set(canonicalId, {
      edge, a, b,
      aToB: rawA === a ? edge.aToB : edge.bToA,
      bToA: rawA === a ? edge.bToA : edge.aToB,
    });
  }

  for (const [key, projection] of projected) {
    const edge = edgeByPair.get(`${projection.a}::${projection.b}`);
    if (!edge) {
      push(diagnostics, 'warning', 'RELATIONSHIP_EDGE_MISSING', 'relationship',
        `角色兼容投影“${projection.a}/${projection.b}”存在，但共享 RelationEdge 缺失。`, `${projection.a}::${projection.b}`);
      continue;
    }
    const projectedTags = sortedUnique([...projection.tags]);
    const edgeTags = sortedUnique(edge.edge.tags);
    if (!sameStrings(projectedTags, edgeTags)) push(diagnostics, 'warning', 'RELATIONSHIP_TAG_PROJECTION_DRIFT', 'relationship',
      `关系边“${projection.a}/${projection.b}”的 tags 与 Character.relationships 投影不一致。`, `${projection.a}::${projection.b}`);
    if (projection.aToB !== undefined && edge.aToB !== undefined && Math.abs(projection.aToB - edge.aToB) > 1e-9) {
      push(diagnostics, 'warning', 'RELATIONSHIP_AFFINITY_PROJECTION_DRIFT', 'relationship',
        `关系边“${projection.a}/${projection.b}”的 a→b 好感与 Character.affinities 投影不一致。`, `${projection.a}::${projection.b}`);
    }
    if (projection.bToA !== undefined && edge.bToA !== undefined && Math.abs(projection.bToA - edge.bToA) > 1e-9) {
      push(diagnostics, 'warning', 'RELATIONSHIP_AFFINITY_PROJECTION_DRIFT', 'relationship',
        `关系边“${projection.a}/${projection.b}”的 b→a 好感与 Character.affinities 投影不一致。`, `${projection.a}::${projection.b}`);
    }
  }

  const hasErrors = diagnostics.some(row => row.severity === 'error');
  const hasWarnings = diagnostics.some(row => row.severity === 'warning');
  return {
    status: hasErrors ? 'CONFLICT' : hasWarnings ? 'INCOMPLETE' : 'VALID',
    diagnostics,
    counts: {
      characters: characters.length, countries: countries.length, cities: allCities.length,
      factions: allFactions.length, relationships: edges.length,
    },
  };
}
