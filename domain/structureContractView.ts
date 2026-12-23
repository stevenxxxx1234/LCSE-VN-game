import { inspectIdentitySnapshot, type IdentitySnapshotInput, type IdentityDiagnostic, type IdentityWorldFactionRow } from './identityContracts';
import { inspectIdentityDrift, type IdentityDriftAuditResult } from './identityDriftAudit';

export type StructureContractKind = 'character' | 'item' | 'country' | 'city' | 'faction' | 'location' | 'relationship';
export type StructureContractStatus = 'VALID' | 'INCOMPLETE' | 'CONFLICT';
export interface StructureContractReference {
  role: string;
  identityField: string;
  identityValue: string | null;
}
export interface StructureContractRecordDiagnostic extends IdentityDiagnostic {
  /** Exact projection row that this diagnostic belongs to; never an identity key. */
  sourcePath: string;
}
export type IdentityEvidenceStatus = 'OBSERVED' | 'INCOMPLETE' | 'CONFLICT' | 'DEFERRED';
export interface IdentityEvidenceLayer {
  status: IdentityEvidenceStatus;
  sourceField: string;
  observedValue: string | null;
  reason: string;
}
export interface StructureEntityVersionObservation {
  status: 'OBSERVED' | 'DEFERRED';
  sourceField: 'Character.entityVersion';
  observedValue: number | null;
  reason: string;
}
export interface StructureLifecycleObservation {
  status: 'OBSERVED' | 'DEFERRED';
  sourceField: 'Character.lifeStatus';
  observedValue: 'alive' | 'deceased' | null;
  deceasedAtHours: number | null;
  reason: string;
}
export interface StructureIdentityEvidence {
  /** A present value in the current authoritative source; not proof of cross-time continuity. */
  registeredIdentity: IdentityEvidenceLayer;
  /** No persisted schemaVersion/entityVersion is currently established for these domain records. */
  schemaConformity: IdentityEvidenceLayer;
  /** A single snapshot cannot prove lifecycle/instance continuity without authoritative history. */
  instanceContinuity: IdentityEvidenceLayer;
}
export interface StructureContractRecord {
  kind: StructureContractKind;
  identityField: string;
  /** Null means the current authoritative snapshot has no stable identity value. */
  identityValue: string | null;
  /** Diagnostic-only source path; never used as an entity identity. */
  sourcePath: string;
  status: StructureContractStatus;
  references: readonly StructureContractReference[];
  diagnostics: readonly StructureContractRecordDiagnostic[];
  identityEvidence: StructureIdentityEvidence;
  /** Point-in-time Character state only; not evidence of the transition history. */
  lifecycleObservation?: StructureLifecycleObservation;
  /** Per-entity optimistic-concurrency revision; it is not a schema version or history log. */
  entityVersionObservation?: StructureEntityVersionObservation;
  /** Raw RelationEdge direction values; aToB/bToA are never swapped or normalized by this view. */
  relationshipDirectionObservation?: {
    status: IdentityEvidenceStatus;
    endpointA: string | null;
    endpointB: string | null;
    aToB: number | null;
    bToA: number | null;
    reason: string;
  };
}
export interface StructureContractView {
  schemaVersion: 1;
  status: StructureContractStatus;
  records: readonly StructureContractRecord[];
  diagnostics: readonly IdentityDiagnostic[];
  /** Reuses the existing cross-domain compatibility auditor; it is not a second writer or registry. */
  compatibilityAudit: IdentityDriftAuditResult;
  counts: { characters: number; items: number; countries: number; cities: number; factions: number; locations: number; relationships: number };
}

function freezeDeep<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) freezeDeep(child);
  }
  return value;
}
function clean(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
function localStatus(
  kind: StructureContractKind, identityValue: string | null,
  diagnostics: readonly StructureContractRecordDiagnostic[],
): StructureContractStatus {
  if (diagnostics.some(row => row.severity === 'error')) return 'CONFLICT';
  if (diagnostics.some(row => row.severity === 'warning')) return 'INCOMPLETE';
  if (kind === 'item' && !identityValue) return 'CONFLICT';
  if (!identityValue || kind === 'location') return 'INCOMPLETE';
  return 'VALID';
}
function attachDiagnostics(
  audit: readonly IdentityDiagnostic[], kind: StructureContractKind,
  identityValue: string | null, sourcePath: string, diagnosticEntityId: string | readonly string[] | null = identityValue,
  extra: readonly IdentityDiagnostic[] = [],
): StructureContractRecordDiagnostic[] {
  const diagnosticIds = new Set((Array.isArray(diagnosticEntityId) ? diagnosticEntityId : [diagnosticEntityId]).filter((value): value is string => typeof value === 'string' && !!value));
  const matched = audit.filter(row => row.entityType === kind && !!row.entityId && diagnosticIds.has(row.entityId));
  return [...matched, ...extra].map(row => ({ ...row, sourcePath }));
}
function missingDiagnostic(
  severity: IdentityDiagnostic['severity'], code: IdentityDiagnostic['code'],
  entityType: IdentityDiagnostic['entityType'], message: string,
): IdentityDiagnostic {
  return { severity, code, entityType, message };
}
function aggregateStatus(statuses: readonly StructureContractStatus[], inspected: StructureContractStatus): StructureContractStatus {
  if (inspected === 'CONFLICT' || statuses.includes('CONFLICT')) return 'CONFLICT';
  if (inspected === 'INCOMPLETE' || statuses.includes('INCOMPLETE')) return 'INCOMPLETE';
  return 'VALID';
}

/**
 * Creates an ephemeral, read-only contract projection over caller-supplied authoritative snapshots.
 * It does not read Stores, mint IDs, normalize data, persist, or retain mutable payload references.
 */
export function buildStructureContractView(input: IdentitySnapshotInput): StructureContractView {
  const audit = inspectIdentitySnapshot(input);
  const records: StructureContractRecord[] = [];
  const addRecord = (
    kind: StructureContractKind, identityField: string, identityValue: string | null, sourcePath: string,
    references: StructureContractReference[] = [], diagnosticEntityId: string | readonly string[] | null = identityValue,
    extraDiagnostics: readonly IdentityDiagnostic[] = [],
    evidenceSource?: { sourceField: string; reason: string },
    lifecycleObservation?: StructureLifecycleObservation,
    entityVersionObservation?: StructureEntityVersionObservation,
    relationshipDirectionObservation?: StructureContractRecord['relationshipDirectionObservation'],
  ) => {
    const diagnostics = attachDiagnostics(audit.diagnostics, kind, identityValue, sourcePath, diagnosticEntityId, extraDiagnostics);
    const status = localStatus(kind, identityValue, diagnostics);
    const evidenceStatus: IdentityEvidenceStatus = !identityValue ? 'INCOMPLETE' : diagnostics.some(row => row.severity === 'error') ? 'CONFLICT' : 'OBSERVED';
    records.push({
      kind, identityField, identityValue, sourcePath, status, references, diagnostics,
      identityEvidence: {
        registeredIdentity: {
          status: evidenceStatus, sourceField: evidenceSource?.sourceField || identityField, observedValue: identityValue,
          reason: evidenceSource?.reason || (identityValue ? '当前快照观察到该契约声明的身份字段；这只证明本次采集中的值，不证明跨时间连续性。' : '当前权威快照没有提供可观察的身份值。'),
        },
        schemaConformity: {
          status: 'DEFERRED', sourceField: 'schemaVersion/entityVersion', observedValue: null,
          reason: '当前对应领域记录未建立可核实的持久化 schemaVersion/entityVersion 契约；不合成版本字段，也不把局部形状检查提升为完整 Schema 一致性。',
        },
        instanceContinuity: {
          status: 'DEFERRED', sourceField: 'lifecycle/provenance history', observedValue: null,
          reason: '当前快照没有足够的权威生命周期/来源谱系历史来证明跨时间实例连续性；不从死亡、复活、重生或重置行为推断身份延续。',
        },
      },
      ...(lifecycleObservation ? { lifecycleObservation } : {}),
      ...(entityVersionObservation ? { entityVersionObservation } : {}),
      ...(relationshipDirectionObservation ? { relationshipDirectionObservation } : {}),
    });
  };

  for (const [index, character] of (input.characters || []).entries()) {
    const id = clean(character.characterId);
    const runtimeEntityId = clean(character.runtimeEntityId);
    const characterPath = clean(character.sourcePath) || `characters[${index}]`;
    const characterDiagnostics = id ? [] : [missingDiagnostic('warning', 'CHARACTER_ID_MISSING', 'character', `人物“${character.name}”缺少稳定 CharacterId。`)];
    const lifeStatus = character.lifeStatus === 'alive' || character.lifeStatus === 'deceased' ? character.lifeStatus : null;
    const lifecycleObservation: StructureLifecycleObservation = {
      status: lifeStatus ? 'OBSERVED' : 'DEFERRED',
      sourceField: 'Character.lifeStatus',
      observedValue: lifeStatus,
      deceasedAtHours: lifeStatus === 'deceased' && Number.isFinite(character.deceasedAtHours) ? character.deceasedAtHours! : null,
      reason: lifeStatus
        ? '仅观察当前角色生命状态；死亡/存活状态不证明对象创建、死亡、复活、purge 或继承的完整历史。'
        : '当前记录没有可识别的 lifeStatus；不推断默认存活，也不重写旧档。',
    };
    const observedEntityVersion = Number.isSafeInteger(character.entityVersion) && (character.entityVersion as number) >= 0
      ? character.entityVersion as number : null;
    const entityVersionObservation: StructureEntityVersionObservation = {
      status: observedEntityVersion === null ? 'DEFERRED' : 'OBSERVED',
      sourceField: 'Character.entityVersion',
      observedValue: observedEntityVersion,
      reason: observedEntityVersion === null
        ? '当前记录没有可验证的非负安全整数 entityVersion；不推断版本，也不补写默认值。'
        : '观察到角色当前持久化的单实体并发版本；该值不是 schemaVersion，也不能单独还原历史变更序列。',
    };
    const characterReferences: StructureContractReference[] = runtimeEntityId ? [
      { role: 'runtime-entity-key', identityField: 'ECS Entity.id', identityValue: runtimeEntityId },
    ] : [];
    for (const [professionIndex, profession] of (character.professions || []).entries()) {
      const employerFactionId = clean(profession.employerFactionId);
      const employerName = clean(profession.employerName);
      if (employerFactionId) characterReferences.push({
        role: `profession-employer-faction-${professionIndex}`, identityField: `Character.professions[${professionIndex}].employerFactionId`, identityValue: employerFactionId,
      });
      if (employerName) characterReferences.push({
        role: `profession-legacy-employer-name-${professionIndex}`, identityField: `Character.professions[${professionIndex}].employerName (display compatibility)`, identityValue: employerName,
      });
    }
    const evidenceSource = runtimeEntityId ? {
      sourceField: 'ECS Entity.id ↔ Character.characterId',
      reason: !id
        ? '当前 ECS 运行时实体键存在，但 Character 组件没有可观察的 characterId；不能用运行时键替代组件身份字段。'
        : runtimeEntityId === id
          ? '当前 ECS 运行时实体键与 Character 组件中的 characterId 在本次采集中一致；不构成跨时间身份连续性证明。'
          : '当前 ECS 运行时实体键与 Character 组件中的 characterId 不一致；本次身份来源校验冲突。',
    } : undefined;
    addRecord('character', 'characterId', id, characterPath, characterReferences, [id, runtimeEntityId].filter((value): value is string => !!value), characterDiagnostics, evidenceSource, lifecycleObservation, entityVersionObservation);
    const countryName = clean(character.location?.countryName);
    const cityName = clean(character.location?.cityName);
    if (countryName || cityName) {
      // Character.location currently stores a name pair, not a LocationId. Never synthesize one.
      const locationPath = `${characterPath}.location`;
      const locationReferences: StructureContractReference[] = [
        { role: 'country-name-compatibility-reference', identityField: 'Character.location.countryName', identityValue: countryName },
        { role: 'city-name-compatibility-reference', identityField: 'Character.location.cityName', identityValue: cityName },
      ];
      const candidateMatches = (input.countries || []).flatMap(country => country.name === countryName ? [
        ...(country.name === cityName ? [{ country, city: undefined }] : []),
        ...(country.cities || []).filter(city => city.name === cityName).map(city => ({ country, city })),
      ] : []);
      if (candidateMatches.length === 1) {
        const match = candidateMatches[0];
        locationReferences.push({ role: 'resolved-country-id-candidate', identityField: 'Country.id (name-resolved candidate, not LocationId)', identityValue: clean(match.country.id) });
        locationReferences.push(match.city
          ? { role: 'resolved-city-id-candidate', identityField: 'City.id (name-resolved candidate, not LocationId)', identityValue: clean(match.city.id) }
          : { role: 'resolved-root-country-id-candidate', identityField: 'Country.id (root location candidate; no CityId)', identityValue: clean(match.country.id) });
      } else if (candidateMatches.length > 1) {
        candidateMatches.forEach((match, matchIndex) => {
          locationReferences.push(
            { role: `ambiguous-country-candidate-${matchIndex}`, identityField: 'Country.id (ambiguous name-resolved candidate)', identityValue: clean(match.country.id) },
            ...(match.city ? [{ role: `ambiguous-city-candidate-${matchIndex}`, identityField: 'City.id (ambiguous name-resolved candidate)', identityValue: clean(match.city.id) }] :
              [{ role: `ambiguous-root-country-candidate-${matchIndex}`, identityField: 'Country.id (ambiguous root-location candidate)', identityValue: clean(match.country.id) }]),
          );
        });
      }
      addRecord('location', 'countryName/cityName (legacy compatibility; no LocationId)', null, locationPath, locationReferences, id);
    }
  }
  for (const [index, item] of (input.items || []).entries()) {
    const itemId = clean(item.id);
    const itemDiagnostics: IdentityDiagnostic[] = itemId ? [] : [missingDiagnostic('error', 'ITEM_ID_MISSING', 'item', `物品“${item.name || '未命名'}”缺少稳定实例 ID。`)];
    if (!input.itemOwnershipCheck || input.itemOwnershipCheck.ok !== true) {
      itemDiagnostics.push(missingDiagnostic('warning', 'ITEM_OWNERSHIP_NOT_CHECKED', 'item',
        '全局所有权检查未能证明该物品单独存在冲突；需将该记录标记为不完整，而不是把整个物品集合错误归因到此实例。'));
    }
    const itemReferences: StructureContractReference[] = [];
    if (item.ownerKind) itemReferences.push({ role: 'owner-container', identityField: 'snapshot.ownerKind (observed container only)', identityValue: item.ownerKind });
    if (item.ownerCharacterId) itemReferences.push({ role: 'owner-character', identityField: 'Character.characterId', identityValue: clean(item.ownerCharacterId) });
    addRecord('item', 'Item.id', itemId, clean(item.sourcePath) || `items[${index}]`, itemReferences, itemId, itemDiagnostics,
      { sourceField: 'Item.id + sourcePath', reason: 'Item.id 是当前观察到的实例身份；sourcePath/ownerKind 仅说明本次快照从哪个容器读取，不取代 validateUniqueItemOwnership 的所有权判定，也不证明历史所有权谱系。' });
  }
  const addFactionRecord = (
    faction: IdentityWorldFactionRow,
    factionPath: string,
    countryId: string | null,
    cityId?: string | null,
  ): void => {
    const factionId = clean(faction.id);
    const references: StructureContractReference[] = [
      { role: 'parent-country', identityField: 'Country.id', identityValue: countryId },
      ...(cityId ? [{ role: 'parent-city', identityField: 'City.id', identityValue: cityId }] : [{ role: 'parent-root-region', identityField: 'Country.id (root registration)', identityValue: countryId }]),
      { role: 'owner', identityField: 'Character.characterId', identityValue: clean(faction.ownerCharacterId) },
      { role: 'controller', identityField: 'Character.characterId', identityValue: clean(faction.controllerCharacterId) },
      { role: 'leader-character', identityField: 'Character.characterId', identityValue: clean(faction.leaderCharacterId) },
      { role: 'headquarters-faction', identityField: 'Faction.headquartersFactionId', identityValue: clean(faction.headquartersFactionId) },
    ];
    (faction.memberCharacterIds || []).forEach((characterId, memberIndex) => references.push({
      role: `member-character-${memberIndex}`, identityField: 'Faction.memberCharacterIds[] → Character.characterId', identityValue: clean(characterId),
    }));
    (faction.roleAssignments || []).forEach((assignment, assignmentIndex) => references.push({
      role: `role-assignment-character-${assignmentIndex}`, identityField: `Faction.roleAssignments[${assignmentIndex}].characterId`, identityValue: clean(assignment.characterId),
    }));
    (faction.diplomacy || []).forEach((diplomacy, diplomacyIndex) => references.push({
      role: `diplomacy-target-${diplomacyIndex}`, identityField: `Faction.diplomacy[${diplomacyIndex}].targetFactionId`, identityValue: clean(diplomacy.targetFactionId),
    }));
    if (clean(faction.leader)) references.push({
      role: 'legacy-leader-display-name', identityField: 'Faction.leader (display-name compatibility; not identity)', identityValue: clean(faction.leader),
    });
    (faction.members || []).forEach((memberName, memberIndex) => references.push({
      role: `legacy-member-display-name-${memberIndex}`, identityField: 'Faction.members[] (display-name compatibility; not identity)', identityValue: clean(memberName),
    }));
    const factionDiagnostics = factionId ? [] : [missingDiagnostic('warning', 'WORLD_ID_MISSING', 'faction', `势力“${faction.name}”缺少持久化 ID。`)];
    addRecord('faction', 'Faction.id', factionId, factionPath, references, factionId, factionDiagnostics, {
      sourceField: cityId ? 'useWorldStore.countries[].cities[].factions[].id' : 'useWorldStore.countries[].factions[].id',
      reason: '观察到当前世界图谱中的 Faction.id。当前源码在 world graph 写入规范化时处理 ID，但记录不含显式/legacy 生成来源 provenance；不得由 ID 格式反推来源。',
    });
  };
  for (const [countryIndex, country] of (input.countries || []).entries()) {
    const countryId = clean(country.id);
    const countryPath = clean(country.sourcePath) || `countries[${countryIndex}]`;
    const countryDiagnostics = countryId ? [] : [missingDiagnostic('warning', 'WORLD_ID_MISSING', 'country', `国家/地区“${country.name}”缺少持久化 ID。`)];
    addRecord('country', 'Country.id', countryId, countryPath, [], countryId, countryDiagnostics, {
      sourceField: 'useWorldStore.countries[].id',
      reason: '观察到当前 useWorldStore 世界图谱中的 Country.id。normalizeWorldGraphIds 可在写入路径采用显式 ID 或 legacy 路径哈希生成 ID，但当前记录没有 provenance 标记区分两者；不推断生成来源。',
    });
    for (const [factionIndex, faction] of (country.factions || []).entries()) {
      addFactionRecord(faction, clean(faction.sourcePath) || `${countryPath}.factions[${factionIndex}]`, countryId);
    }
    for (const [cityIndex, city] of (country.cities || []).entries()) {
      const cityId = clean(city.id);
      const cityPath = clean(city.sourcePath) || `${countryPath}.cities[${cityIndex}]`;
      const cityDiagnostics = cityId ? [] : [missingDiagnostic('warning', 'WORLD_ID_MISSING', 'city', `城市“${city.name}”缺少持久化 ID。`)];
      addRecord('city', 'City.id', cityId, cityPath, [
        { role: 'parent-country', identityField: 'Country.id', identityValue: countryId },
      ], cityId, cityDiagnostics, {
        sourceField: 'useWorldStore.countries[].cities[].id',
        reason: '观察到当前世界图谱中的 City.id。来源可能是显式 ID 或既有 legacy 路径规范化结果；无来源字段可区分，故只记录观察值。',
      });
      for (const [factionIndex, faction] of (city.factions || []).entries()) {
        addFactionRecord(faction, clean(faction.sourcePath) || `${cityPath}.factions[${factionIndex}]`, countryId, cityId);
      }
    }
  }
  for (const [index, edge] of (input.relationshipEdges || []).entries()) {
    const edgeId = clean(edge.id);
    const endpointA = clean(edge.a);
    const endpointB = clean(edge.b);
    const canonicalPair = endpointA && endpointB ? [endpointA, endpointB].sort().join('::') : null;
    const relationshipPath = `relationshipEdges[${index}]`;
    const relationshipDiagnostics: IdentityDiagnostic[] = edgeId ? [] : [missingDiagnostic('warning', 'RELATIONSHIP_EDGE_ID_MISSING', 'relationship', '关系边 payload 缺少 edge.id；不能以 Store Map Key 替代。')];
    const directionInvalid = [edge.aToB, edge.bToA].some(value => value !== undefined && (!Number.isFinite(value) || value < -100 || value > 100));
    const directionObserved = edge.aToB !== undefined || edge.bToA !== undefined;
    if (directionInvalid) relationshipDiagnostics.push(missingDiagnostic('error', 'RELATIONSHIP_DIRECTION_VALUE_INVALID', 'relationship', 'RelationEdge.aToB / bToA 必须是 [-100, 100] 范围内的有限数值；本次保留原始值并报告冲突。'));
    const relationshipDirectionObservation: NonNullable<StructureContractRecord['relationshipDirectionObservation']> = {
      status: directionInvalid ? 'CONFLICT' : directionObserved ? 'OBSERVED' : 'DEFERRED',
      endpointA: endpointA,
      endpointB: endpointB,
      aToB: typeof edge.aToB === 'number' ? edge.aToB : null,
      bToA: typeof edge.bToA === 'number' ? edge.bToA : null,
      reason: directionInvalid
        ? '观察到的方向值不是有限数值或超出当前关系域范围 [-100, 100]；原始端点与方向值保持不变。'
        : directionObserved
          ? '原样保留 RelationEdge.aToB / bToA；数值始终相对于本条 edge 当前存储的 a/b 端点，不因排序或展示重映射而互换。'
          : '当前边没有可观察的 aToB/bToA 值；不补默认好感值。',
    };
    addRecord('relationship', 'sorted endpoint display-name pair (a::b)', canonicalPair,
      relationshipPath, [
        { role: 'store-map-key', identityField: 'useRelationStore.edges[storeKey]', identityValue: clean(edge.storeKey) },
        { role: 'payload-edge-id', identityField: 'RelationEdge.id', identityValue: edgeId },
        { role: 'endpoint-a', identityField: 'RelationEdge.a / Character.name', identityValue: clean(edge.a) },
        { role: 'endpoint-b', identityField: 'RelationEdge.b / Character.name', identityValue: clean(edge.b) },
      ], [edgeId, clean(edge.storeKey), canonicalPair].filter((value): value is string => !!value), relationshipDiagnostics,
      { sourceField: 'RelationEdge.id + sorted endpoint display-name pair', reason: '当前关系身份仍是持久化名称端点键；Store Map Key 与 payload edge.id 分别观察，不做 re-key。' },
      undefined, undefined, relationshipDirectionObservation);
  }
  // Reuse the existing read-only cross-domain audit for Faction role/name
  // compatibility and relationship graph projections. This is deliberately
  // separate from the identity registry checks and never repairs source data.
  const compatibilityAudit = inspectIdentityDrift({
    characters: input.characters?.map(character => ({
      characterId: character.characterId, name: character.name, location: character.location,
      affinities: character.affinities, relationships: character.relationships,
    })),
    countries: input.countries?.map(country => ({
      id: country.id || '', name: country.name,
      factions: (country.factions || []).map(faction => ({
        id: faction.id || '', name: faction.name,
        memberCharacterIds: faction.memberCharacterIds, members: faction.members, leader: faction.leader,
        leaderCharacterId: faction.leaderCharacterId, ownerCharacterId: faction.ownerCharacterId,
        controllerCharacterId: faction.controllerCharacterId, roleAssignments: faction.roleAssignments,
      })),
      cities: (country.cities || []).map(city => ({
        id: city.id || '', name: city.name,
        factions: (city.factions || []).map(faction => ({
          id: faction.id || '', name: faction.name,
          memberCharacterIds: faction.memberCharacterIds, members: faction.members, leader: faction.leader,
          leaderCharacterId: faction.leaderCharacterId, ownerCharacterId: faction.ownerCharacterId,
          controllerCharacterId: faction.controllerCharacterId, roleAssignments: faction.roleAssignments,
        })),
      })),
    })),
    relationshipEdges: input.relationshipEdges?.map(edge => ({
      storeKey: edge.storeKey, id: edge.id, a: edge.a, b: edge.b,
      tags: edge.tags, aToB: edge.aToB, bToA: edge.bToA, met: edge.met,
    })),
  });
  const counts = {
    characters: input.characters?.length || 0,
    items: input.items?.length || 0,
    countries: input.countries?.length || 0,
    cities: (input.countries || []).reduce((sum, row) => sum + (row.cities?.length || 0), 0),
    factions: (input.countries || []).reduce((sum, country) => sum + (country.factions?.length || 0) + (country.cities || []).reduce((citySum, city) => citySum + (city.factions?.length || 0), 0), 0),
    locations: records.filter(row => row.kind === 'location').length,
    relationships: input.relationshipEdges?.length || 0,
  };
  const status = aggregateStatus(records.map(row => row.status), audit.status);
  // Keep the supplemental compatibility audit separate: its legacy projection
  // warnings are visible to callers but do not silently change the original
  // identity-contract status contract.
  return freezeDeep({ schemaVersion: 1 as const, status, records, diagnostics: audit.diagnostics, compatibilityAudit, counts });
}
