/**
 * V20.54 read-only identity contract inspection; V20.58 hardens catalog immutability.
 *
 * This module deliberately does not mint IDs, rewrite Store data, migrate saves,
 * or change gameplay rules. It describes the identity roots that already exist
 * in the current schema and reports incomplete/conflicting references so later
 * migrations can be planned without guessing.
 */

/** Deep-freeze the read-only contract catalog so nested arrays/records cannot drift at runtime. */
function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    if (!Object.isFrozen(value)) Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

export const IDENTITY_CONTRACTS = deepFreeze({
  character: {
    rootField: 'characterId',
    authority: 'ECS character component / useCharacterStore',
    stateProjection: 'Character component fields and UI projections',
    compatibility: 'Pre-V20.3 records may be hydrated with deterministic legacy CharacterId',
    mutableExamples: ['name', 'age', 'stats', 'equipment', 'location', 'relationships'],
  },
  item: {
    rootField: 'Item.id',
    authority: 'Global inventory + per-character inventory + system inventory + equipped-item ownership graph',
    stateProjection: 'Inventory and equipment views',
    compatibility: 'Legacy item records are validated by itemOwnership normalization; no separate ItemId type exists yet',
    mutableExamples: ['name', 'description', 'value', 'stats', 'current owner/container'],
  },
  faction: {
    rootField: 'Faction.id',
    authority: 'Country -> City -> Faction graph in useWorldStore',
    stateProjection: 'Faction roster/name/member projections',
    compatibility: 'Legacy member/leader names coexist with CharacterId references and roleAssignments',
    mutableExamples: ['name', 'description', 'tier', 'diplomacy', 'roster'],
  },
  location: {
    rootField: 'Country.id + City.id (composite location reference)',
    authority: 'Country/City graph in useWorldStore',
    stateProjection: 'Character.location.countryName/cityName',
    compatibility: 'Character.location does not yet persist a LocationId; name-pair resolution is legacy compatibility',
    mutableExamples: ['display names', 'description', 'population'],
  },
  relationship: {
    rootField: 'sorted endpoint display-name pair (`a::b`)',
    authority: 'useRelationStore.edges for shared directed affinity/type state',
    stateProjection: 'Character.affinities and Character.relationships',
    compatibility: 'Current edge identity is name-keyed, not CharacterId-keyed; preserve this persisted key until an explicit migration',
    mutableExamples: ['tags', 'aToB', 'bToA', 'met', 'sources'],
  },
} as const);

export type IdentityDiagnosticSeverity = 'error' | 'warning';
export type IdentityDiagnosticCode =
  | 'SNAPSHOT_DOMAIN_NOT_PROVIDED'
  | 'ITEM_OWNERSHIP_NOT_CHECKED'
  | 'CHARACTER_ID_MISSING'
  | 'CHARACTER_ID_INVALID'
  | 'CHARACTER_ID_DUPLICATE'
  | 'CHARACTER_RUNTIME_ID_MISMATCH'
  | 'CHARACTER_LIFECYCLE_STATE_INVALID'
  | 'CHARACTER_ENTITY_VERSION_INVALID'
  | 'ITEM_ID_MISSING'
  | 'ITEM_OWNERSHIP_CONFLICT'
  | 'WORLD_ID_MISSING'
  | 'WORLD_ID_DUPLICATE'
  | 'FACTION_CHARACTER_REFERENCE_UNRESOLVED'
  | 'LOCATION_REFERENCE_UNRESOLVED'
  | 'LOCATION_REFERENCE_AMBIGUOUS'
  | 'RELATIONSHIP_ENDPOINT_UNRESOLVED'
  | 'RELATIONSHIP_ENDPOINT_AMBIGUOUS'
  | 'RELATIONSHIP_EDGE_KEY_MISMATCH'
  | 'RELATIONSHIP_STORE_KEY_MISMATCH'
  | 'RELATIONSHIP_EDGE_ID_MISSING'
  | 'CHARACTER_EMPLOYER_FACTION_REFERENCE_UNRESOLVED'
  | 'FACTION_TARGET_REFERENCE_UNRESOLVED'
  | 'FACTION_HEADQUARTERS_REFERENCE_UNRESOLVED'
  | 'RELATIONSHIP_DIRECTION_VALUE_INVALID';

export interface IdentityDiagnostic {
  severity: IdentityDiagnosticSeverity;
  code: IdentityDiagnosticCode;
  entityType: 'snapshot' | 'character' | 'item' | 'country' | 'city' | 'faction' | 'location' | 'relationship';
  entityId?: string;
  message: string;
}

export interface IdentityCharacterRow {
  characterId?: string;
  /** ECS runtime Map key exposed by getAllEntitiesWithComponent; diagnostic only. */
  runtimeEntityId?: string;
  /** Exact read-only source path; never used as an identity value. */
  sourcePath?: string;
  /** Current point-in-time lifecycle state, not a transition history. */
  lifeStatus?: string;
  deceasedAtHours?: number;
  entityVersion?: number;
  name: string;
  location?: { countryName?: string; cityName?: string };
  /** Existing profession employment links; legacy employerName remains a display compatibility field. */
  professions?: readonly { employerFactionId?: string; employerName?: string }[];
  affinities?: readonly { targetName: string; affinityValue: number }[];
  relationships?: readonly { with: string; type: string }[];
}

export interface IdentityWorldFactionRow {
  id?: string;
  sourcePath?: string;
  name: string;
  /** Legacy/display compatibility only; never used as a stable Character identity. */
  leader?: string;
  members?: string[];
  memberCharacterIds?: string[];
  leaderCharacterId?: string;
  ownerCharacterId?: string;
  controllerCharacterId?: string;
  headquartersFactionId?: string;
  diplomacy?: readonly { targetFactionId?: string }[];
  roleAssignments?: Array<{ characterId?: string; characterName?: string; roleKind?: string; title?: string }>;
}

export interface IdentityWorldCityRow {
  id?: string;
  sourcePath?: string;
  name: string;
  factions?: IdentityWorldFactionRow[];
}

export interface IdentityWorldCountryRow {
  id?: string;
  sourcePath?: string;
  name: string;
  /** Factions registered directly on the actual highest-region root. */
  factions?: IdentityWorldFactionRow[];
  cities?: IdentityWorldCityRow[];
}

export type IdentityItemOwnerKind = 'player-inventory' | 'character-inventory' | 'system-pool' | 'equipment';
export interface IdentityItemRow {
  id?: string; name?: string; sourcePath?: string;
  /** Read-only container provenance; validateUniqueItemOwnership remains the sole ownership rule. */
  ownerKind?: IdentityItemOwnerKind;
  ownerCharacterId?: string;
}
export interface IdentityRelationshipEdgeRow {
  /** Persisted Record key in useRelationStore.edges; captured independently from payload id. */
  storeKey?: string;
  /** RelationEdge.id payload field; never substituted with storeKey during capture. */
  id?: string;
  a: string;
  b: string;
  /** Raw direction values are relative to the stored edge endpoints a and b. */
  aToB?: number;
  bToA?: number;
  tags?: readonly string[];
  met?: boolean;
}

export interface IdentitySnapshotInput {
  characters?: readonly IdentityCharacterRow[];
  /** Canonical flattened item instances across every owner/container, if available. */
  items?: readonly IdentityItemRow[];
  /** Result from validateUniqueItemOwnership; reuses the existing ownership authority. */
  itemOwnershipCheck?: { ok: boolean; error?: string };
  countries?: readonly IdentityWorldCountryRow[];
  relationshipEdges?: readonly IdentityRelationshipEdgeRow[];
}

export interface IdentityInspectionResult {
  status: 'VALID' | 'INCOMPLETE' | 'CONFLICT';
  diagnostics: IdentityDiagnostic[];
  counts: { characters: number; items: number; countries: number; cities: number; factions: number; relationships: number };
}

const CHARACTER_ID_PATTERN = /^char_[A-Za-z0-9_-]{8,80}$/;

function add(
  diagnostics: IdentityDiagnostic[], severity: IdentityDiagnosticSeverity, code: IdentityDiagnosticCode,
  entityType: IdentityDiagnostic['entityType'], message: string, entityId?: string,
): void {
  diagnostics.push({ severity, code, entityType, message, ...(entityId ? { entityId } : {}) });
}

function inspectIdRows(
  rows: readonly { id?: string; name: string }[], kind: 'country' | 'city' | 'faction', diagnostics: IdentityDiagnostic[],
): Set<string> {
  const ids = new Set<string>();
  for (const row of rows) {
    const id = typeof row.id === 'string' ? row.id.trim() : '';
    if (!id) {
      add(diagnostics, 'warning', 'WORLD_ID_MISSING', kind, `${kind}“${row.name}”缺少持久化 ID；当前兼容路径可在规范化时生成 legacy ID。`);
      continue;
    }
    if (ids.has(id)) add(diagnostics, 'error', 'WORLD_ID_DUPLICATE', kind, `${kind} ID“${id}”在同类身份集合中重复。`, id);
    ids.add(id);
  }
  return ids;
}

/** Inspect a read-only snapshot. It never repairs, normalizes, or mutates inputs. */
export function inspectIdentitySnapshot(input: IdentitySnapshotInput): IdentityInspectionResult {
  const diagnostics: IdentityDiagnostic[] = [];
  // A partial snapshot is useful for diagnostics, but absence of a domain is
  // not evidence that the domain is valid. Keep missing evidence explicit so
  // callers cannot accidentally treat an uninspected world as VALID.
  if (!Array.isArray(input.characters)) {
    add(diagnostics, 'warning', 'SNAPSHOT_DOMAIN_NOT_PROVIDED', 'snapshot', 'Character 快照未提供，无法检查角色身份及跨域角色引用。');
  }
  if (!Array.isArray(input.items)) {
    add(diagnostics, 'warning', 'SNAPSHOT_DOMAIN_NOT_PROVIDED', 'snapshot', 'Item 实例快照未提供，无法检查物品实例身份。');
  }
  if (!input.itemOwnershipCheck || typeof input.itemOwnershipCheck.ok !== 'boolean') {
    add(diagnostics, 'warning', 'ITEM_OWNERSHIP_NOT_CHECKED', 'item', '未提供跨全局背包、角色背包、系统物品池及装备槽的所有权校验结果。');
  }
  if (!Array.isArray(input.countries)) {
    add(diagnostics, 'warning', 'SNAPSHOT_DOMAIN_NOT_PROVIDED', 'snapshot', 'World/Faction 快照未提供，无法检查地点和势力身份引用。');
  }
  if (!Array.isArray(input.relationshipEdges)) {
    add(diagnostics, 'warning', 'SNAPSHOT_DOMAIN_NOT_PROVIDED', 'snapshot', 'Relationship Edge 快照未提供，无法检查关系端点和持久化键。');
  }
  const characterIds = new Set<string>();
  const characterNames = new Map<string, number>();
  for (const character of Array.isArray(input.characters) ? input.characters : []) {
    const id = typeof character.characterId === 'string' ? character.characterId.trim() : '';
    if (!id) add(diagnostics, 'warning', 'CHARACTER_ID_MISSING', 'character', `人物“${character.name}”仍处于旧档/未完成 hydrate 的身份状态。`);
    else if (!CHARACTER_ID_PATTERN.test(id)) add(diagnostics, 'error', 'CHARACTER_ID_INVALID', 'character', `人物“${character.name}”的 CharacterId 格式无效。`, id);
    else if (characterIds.has(id)) add(diagnostics, 'error', 'CHARACTER_ID_DUPLICATE', 'character', `CharacterId“${id}”被多个角色实体占用。`, id);
    else characterIds.add(id);
    if (character.runtimeEntityId !== undefined) {
      const runtimeId = typeof character.runtimeEntityId === 'string' ? character.runtimeEntityId.trim() : '';
      if (runtimeId && id && runtimeId !== id) {
        add(diagnostics, 'error', 'CHARACTER_RUNTIME_ID_MISMATCH', 'character',
          `人物“${character.name}”的 ECS 运行时实体键与 Character.characterId 不一致。`, id || runtimeId);
      }
    }
    if (character.lifeStatus !== undefined && !['alive', 'deceased'].includes(character.lifeStatus)) {
      add(diagnostics, 'warning', 'CHARACTER_LIFECYCLE_STATE_INVALID', 'character',
        `人物“${character.name}”的当前 lifeStatus 不属于已知状态，生命周期观察应保持不完整。`, id || undefined);
    }
    if (character.entityVersion !== undefined
        && (!Number.isSafeInteger(character.entityVersion) || character.entityVersion < 0)) {
      add(diagnostics, 'warning', 'CHARACTER_ENTITY_VERSION_INVALID', 'character',
        `人物“${character.name}”的 entityVersion 不是非负安全整数；版本观察应保持不完整。`, id || undefined);
    }
    const name = String(character.name || '').trim();
    if (name) characterNames.set(name, (characterNames.get(name) || 0) + 1);
  }

  const itemIds = new Set<string>();
  for (const item of Array.isArray(input.items) ? input.items : []) {
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id) add(diagnostics, 'error', 'ITEM_ID_MISSING', 'item', `物品“${item.name || '未命名'}”缺少稳定实例 ID。`);
    else if (itemIds.has(id)) add(diagnostics, 'error', 'ITEM_OWNERSHIP_CONFLICT', 'item', `物品 ID“${id}”在传入的全局实例集合中重复。`, id);
    else itemIds.add(id);
  }
  if (input.itemOwnershipCheck && typeof input.itemOwnershipCheck.ok === 'boolean' && !input.itemOwnershipCheck.ok) {
    add(diagnostics, 'error', 'ITEM_OWNERSHIP_CONFLICT', 'item', input.itemOwnershipCheck.error || '现有物品所有权校验失败。');
  }

  let cityCount = 0;
  let factionCount = 0;
  const countries: readonly IdentityWorldCountryRow[] = Array.isArray(input.countries) ? input.countries : [];
  inspectIdRows(countries, 'country', diagnostics);
  const allCities: IdentityWorldCityRow[] = [];
  const allFactions: IdentityWorldFactionRow[] = [];
  for (const country of countries) {
    const cities = country.cities || [];
    allCities.push(...cities);
    allFactions.push(...(country.factions || []));
    for (const city of cities) allFactions.push(...(city.factions || []));
  }
  cityCount = allCities.length;
  factionCount = allFactions.length;
  inspectIdRows(allCities, 'city', diagnostics);
  inspectIdRows(allFactions, 'faction', diagnostics);

  const knownCharacterIds = new Set([...characterIds]);
  const knownFactionIds = new Set(allFactions.map(faction => typeof faction.id === 'string' ? faction.id.trim() : '').filter(Boolean));
  for (const faction of allFactions) {
    const refs = [
      ...(faction.memberCharacterIds || []), faction.leaderCharacterId, faction.ownerCharacterId,
      faction.controllerCharacterId, ...(faction.roleAssignments || []).map(row => row.characterId),
    ].filter((id): id is string => typeof id === 'string' && !!id.trim());
    for (const id of new Set(refs)) {
      if (!knownCharacterIds.has(id)) add(diagnostics, 'warning', 'FACTION_CHARACTER_REFERENCE_UNRESOLVED', 'faction',
        `势力“${faction.name}”引用的 CharacterId“${id}”当前无法在角色快照中解析。`, faction.id);
    }
    if (faction.headquartersFactionId?.trim() && !knownFactionIds.has(faction.headquartersFactionId.trim())) {
      add(diagnostics, 'warning', 'FACTION_HEADQUARTERS_REFERENCE_UNRESOLVED', 'faction',
        `势力“${faction.name}”引用的总部势力 ID“${faction.headquartersFactionId}”当前无法在世界图谱中解析。`, faction.id);
    }
    for (const diplomacy of faction.diplomacy || []) {
      const targetId = typeof diplomacy.targetFactionId === 'string' ? diplomacy.targetFactionId.trim() : '';
      if (targetId && !knownFactionIds.has(targetId)) add(diagnostics, 'warning', 'FACTION_TARGET_REFERENCE_UNRESOLVED', 'faction',
        `势力“${faction.name}”的外交关系引用目标势力 ID“${targetId}”当前无法在世界图谱中解析。`, faction.id);
    }
  }
  if (Array.isArray(input.characters)) {
    for (const character of input.characters) {
      for (const profession of character.professions || []) {
        const factionId = typeof profession.employerFactionId === 'string' ? profession.employerFactionId.trim() : '';
        if (factionId && !knownFactionIds.has(factionId)) add(diagnostics, 'warning', 'CHARACTER_EMPLOYER_FACTION_REFERENCE_UNRESOLVED', 'character',
          `人物“${character.name}”的职业合同引用雇主势力 ID“${factionId}”当前无法在世界图谱中解析；保留原始 employment reference。`, character.characterId);
      }
    }
  }

  if (Array.isArray(input.countries)) {
    for (const character of Array.isArray(input.characters) ? input.characters : []) {
      const countryName = character.location?.countryName;
      const cityName = character.location?.cityName;
      if (!countryName || !cityName) continue;
      const matches = countries.filter(country => country.name === countryName).flatMap(country => [
        ...(country.name === cityName ? [{ country, city: undefined }] : []),
        ...(country.cities || []).filter(city => city.name === cityName).map(city => ({ country, city })),
      ]);
      if (matches.length === 0) add(diagnostics, 'warning', 'LOCATION_REFERENCE_UNRESOLVED', 'location',
        `人物“${character.name}”的位置名称引用“${countryName}/${cityName}”无法解析。`, character.characterId);
      else if (matches.length > 1) add(diagnostics, 'warning', 'LOCATION_REFERENCE_AMBIGUOUS', 'location',
        `人物“${character.name}”的位置名称引用“${countryName}/${cityName}”匹配多个地点；当前 Character.location 尚未使用 LocationId。`, character.characterId);
    }
  }

  const relationshipEdges = Array.isArray(input.relationshipEdges) ? input.relationshipEdges : [];
  for (const edge of relationshipEdges) {
    const aCount = characterNames.get(edge.a) || 0;
    const bCount = characterNames.get(edge.b) || 0;
    if (aCount === 0) add(diagnostics, 'warning', 'RELATIONSHIP_ENDPOINT_UNRESOLVED', 'relationship', `关系边端点“${edge.a}”无法解析到角色。`, edge.id);
    else if (aCount > 1) add(diagnostics, 'warning', 'RELATIONSHIP_ENDPOINT_AMBIGUOUS', 'relationship', `关系边端点“${edge.a}”对应多个角色。`, edge.id);
    if (bCount === 0) add(diagnostics, 'warning', 'RELATIONSHIP_ENDPOINT_UNRESOLVED', 'relationship', `关系边端点“${edge.b}”无法解析到角色。`, edge.id);
    else if (bCount > 1) add(diagnostics, 'warning', 'RELATIONSHIP_ENDPOINT_AMBIGUOUS', 'relationship', `关系边端点“${edge.b}”对应多个角色。`, edge.id);
    const expectedId = [edge.a, edge.b].sort().join('::');
    const legacyInputId = `${edge.a}::${edge.b}`;
    if (edge.storeKey && edge.storeKey !== expectedId) add(diagnostics, 'error', 'RELATIONSHIP_STORE_KEY_MISMATCH', 'relationship',
      `关系边 Store Map Key“${edge.storeKey}”与按端点排序生成的持久化键“${expectedId}”不一致。`, edge.id || expectedId);
    if (!edge.id) add(diagnostics, 'warning', 'RELATIONSHIP_EDGE_ID_MISSING', 'relationship',
      `关系边 payload 缺少 edge.id；Store Map Key“${edge.storeKey || '未提供'}”不会被伪装成 payload ID。`, edge.storeKey || expectedId);
    else if (edge.id !== expectedId && edge.id !== legacyInputId) add(diagnostics, 'error', 'RELATIONSHIP_EDGE_KEY_MISMATCH', 'relationship',
      `关系边 payload ID“${edge.id}”与当前持久化名称端点键“${expectedId}”及可识别的反向旧键“${legacyInputId}”均不一致。`, edge.id);
  }

  const hasErrors = diagnostics.some(row => row.severity === 'error');
  const hasWarnings = diagnostics.some(row => row.severity === 'warning');
  return {
    status: hasErrors ? 'CONFLICT' : hasWarnings ? 'INCOMPLETE' : 'VALID',
    diagnostics,
    counts: {
      characters: Array.isArray(input.characters) ? input.characters.length : 0,
      items: Array.isArray(input.items) ? input.items.length : 0,
      countries: countries.length,
      cities: cityCount,
      factions: factionCount,
      relationships: relationshipEdges.length,
    },
  };
}
