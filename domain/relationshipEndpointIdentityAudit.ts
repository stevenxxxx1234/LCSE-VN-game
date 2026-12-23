/**
 * V20.61.3 read-only relationship endpoint identity audit.
 *
 * It compares caller-supplied current Character identities, name-keyed relation
 * edges and retained DomainEvents. It proposes stable-ID endpoint mappings only
 * as diagnostics. It never rekeys an edge, changes direction, writes a Store,
 * emits an event, persists data, or authorizes a migration.
 */
import { isValidCharacterId } from './characterIdentity';
import { normalizeCharacterDisplayName } from './characterIdentityRules';
import { normalizeRelationEdges, type NormalizedRelationEdge } from './persistentGraphPreflight';
import { buildRelationshipJournalEvidenceAudit } from './relationshipJournalEvidence';
import { validateDomainEvent, type DomainEvent } from './domainEvent';

export type EndpointAuditCoverageClaim = 'COMPLETE' | 'PARTIAL' | 'UNVERIFIED';
export type EndpointMappingStatus =
  | 'EXACT_CURRENT_NAME_TO_CHARACTER_ID_CANDIDATE'
  | 'CURRENT_NAME_MATCH_PARTIAL_SNAPSHOT'
  | 'RENAME_ALIAS_REQUIRES_REVIEW'
  | 'PURGED_IDENTITY_REQUIRES_REVIEW'
  | 'NAME_REUSE_CONFLICT'
  | 'ALIAS_IDENTITY_CONFLICT'
  | 'NORMALIZED_NAME_ONLY_NOT_MAPPED'
  | 'UNKNOWN_ENDPOINT_DEFERRED'
  | 'INVALID_ENDPOINT';

export interface EndpointIdentityDiagnostic {
  code: string;
  severity: 'INFO' | 'WARNING' | 'BLOCKING';
  message: string;
  edgeKey?: string;
  endpoint?: string;
}

export interface EndpointIdentityCharacterRecord {
  exactName: string;
  characterId: string | null;
  lifeStatus: string | null;
  evidence: 'CHARACTER_ID_SHAPE_ONLY' | 'RUNTIME_ENTITY_KEY_MATCHED' | 'RUNTIME_ENTITY_KEY_MISMATCH' | 'INVALID_CHARACTER_ID';
}

export interface EndpointIdentityMapping {
  edgeKey: string;
  edgeEndpoint: string;
  status: EndpointMappingStatus;
  characterId?: string;
  matchedName?: string;
  aliasCharacterId?: string;
  reasons: readonly string[];
}

export interface StableIdPairCandidate {
  sourceEdgeKey: string;
  displayNameA: string;
  displayNameB: string;
  characterIdA: string;
  characterIdB: string;
  proposedA: string;
  proposedB: string;
  proposedAToB: number;
  proposedBToA: number;
  directionWouldSwap: boolean;
  originalAToB: number;
  originalBToA: number;
  tags: readonly string[];
  met: boolean;
  sources: readonly string[];
  status: 'CANDIDATE_ONLY' | 'MANUAL_REVIEW';
  reasons: readonly string[];
}

export interface RelationshipEndpointIdentityAuditReport {
  version: '20.61.3';
  kind: 'READ_ONLY_RELATIONSHIP_ENDPOINT_IDENTITY_AUDIT';
  provenance: 'SYNTHETIC_ONLY_NOT_REAL_SAVE_OR_LIVE_JOURNAL';
  sourceSemantics: {
    characterIdValidator: 'isValidCharacterId';
    displayNameCollisionNormalizer: 'normalizeCharacterDisplayName';
    relationEdgeValidator: 'normalizeRelationEdges';
    journalEvidence: 'buildRelationshipJournalEvidenceAudit';
    exactDisplayNameIsRequiredForMapping: true;
    renameAliasesAreDiagnosticOnly: true;
    renameAliasSourceOrigin: 'character:rename-authoritative';
    purgeSignalSourceOrigin: 'character-lifecycle:purge-completely';
    deceasedCharactersRemainEligibleEndpoints: true;
  };
  guarantees: {
    readsStores: false;
    writesStores: false;
    persists: false;
    dispatchesCommands: false;
    emitsEvents: false;
    rekeysRelationEdges: false;
    changesGameplayDirection: false;
    deletesOrRestoresEdges: false;
    mintsIds: false;
    authorizesMigration: false;
  };
  coverage: {
    characters: EndpointAuditCoverageClaim;
    relationEdges: EndpointAuditCoverageClaim;
    domainEvents: EndpointAuditCoverageClaim;
    exactCurrentNameMappingAllowed: boolean;
    characterSnapshotIdentityValid: boolean;
    relationEdgeSnapshotValid: boolean;
    negativeAbsenceInferenceAllowed: false;
    eventHistoryCompleteness: 'NOT_ESTABLISHED';
  };
  summary: {
    characterCount: number;
    validCharacterIdentityCount: number;
    deceasedCharacterCount: number;
    invalidCharacterIdCount: number;
    duplicateCharacterIdCount: number;
    normalizedNameCollisionCount: number;
    edgeCount: number;
    validEdgeCount: number;
    invalidEdgeCount: number;
    exactEndpointMappings: number;
    partialSnapshotEndpointMatches: number;
    renameAliasReviewCount: number;
    purgeSignalReviewCount: number;
    unknownEndpointCount: number;
    stableIdPairCandidateCount: number;
    stableIdPairManualReviewCount: number;
    stableIdPairCollisionCount: number;
    blockingDiagnostics: number;
  };
  characters: readonly EndpointIdentityCharacterRecord[];
  endpointMappings: readonly EndpointIdentityMapping[];
  stableIdPairCandidates: readonly StableIdPairCandidate[];
  renameAliases: readonly {
    oldName: string;
    newName: string;
    characterId: string;
    eventId: string;
    journalSequence: number | null;
    status: 'COMMITTED_OBSERVED_REQUIRES_REVIEW';
  }[];
  purgeSignals: readonly {
    characterName: string | null;
    characterId: string | null;
    eventId: string;
    journalSequence: number | null;
    status: 'COMMITTED_PURGE_SIGNAL_ONLY';
  }[];
  lifecycleSignals: readonly {
    commandType: string;
    eventId: string;
    journalSequence: number | null;
    status: 'COMMITTED_AGGREGATE_SIGNAL_ONLY';
  }[];
  journalCoverage: ReturnType<typeof buildRelationshipJournalEvidenceAudit>['coverage'];
  diagnostics: readonly EndpointIdentityDiagnostic[];
  limitations: readonly string[];
}

interface CharacterInputRow {
  name: string;
  characterId: string;
  lifeStatus: string | null;
  evidence: EndpointIdentityCharacterRecord['evidence'];
}

interface AliasRow {
  oldName: string;
  newName: string;
  characterId: string;
  eventId: string;
  journalSequence: number | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isCoverageClaim(value: unknown): value is EndpointAuditCoverageClaim {
  return value === 'COMPLETE' || value === 'PARTIAL' || value === 'UNVERIFIED';
}

function codeUnitCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

function addDiagnostic(
  diagnostics: EndpointIdentityDiagnostic[],
  code: string,
  severity: EndpointIdentityDiagnostic['severity'],
  message: string,
  edgeKey?: string,
  endpoint?: string,
): void {
  diagnostics.push({ code, severity, message, ...(edgeKey ? { edgeKey } : {}), ...(endpoint ? { endpoint } : {}) });
}

function safeEventText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 500 && !value.endsWith('…');
}

function eventSummary(event: DomainEvent): Record<string, unknown> | null {
  return isRecord(event.parametersSummary) ? event.parametersSummary : null;
}

/**
 * Audit the compatibility mapping without changing the current display-name
 * relation key. Character snapshots must include deceased entities to claim a
 * complete endpoint set. Events only supply positive historical clues; their
 * absence can never prove that a rename, purge or reset did not occur.
 */
export function buildRelationshipEndpointIdentityAudit(input: {
  characters: unknown;
  relationEdges: unknown;
  domainEvents: unknown;
  snapshotCoverage?: {
    characters?: EndpointAuditCoverageClaim;
    relationEdges?: EndpointAuditCoverageClaim;
    domainEvents?: EndpointAuditCoverageClaim;
  };
  eventRetentionLimit?: number;
}): RelationshipEndpointIdentityAuditReport {
  const diagnostics: EndpointIdentityDiagnostic[] = [];
  const suppliedCoverage = isRecord(input?.snapshotCoverage) ? input.snapshotCoverage : {};
  const charactersCoverage = isCoverageClaim(suppliedCoverage.characters) ? suppliedCoverage.characters : 'UNVERIFIED';
  const edgesCoverage = isCoverageClaim(suppliedCoverage.relationEdges) ? suppliedCoverage.relationEdges : 'UNVERIFIED';
  const eventsCoverage = isCoverageClaim(suppliedCoverage.domainEvents) ? suppliedCoverage.domainEvents : 'UNVERIFIED';

  if (input?.snapshotCoverage !== undefined && !isRecord(input.snapshotCoverage)) {
    addDiagnostic(diagnostics, 'SNAPSHOT_COVERAGE_INVALID', 'BLOCKING', 'snapshotCoverage 必须是完整性声明对象。');
  }
  for (const [key, value] of Object.entries(suppliedCoverage)) {
    if (value !== undefined && !isCoverageClaim(value)) {
      addDiagnostic(diagnostics, 'SNAPSHOT_COVERAGE_CLAIM_INVALID', 'BLOCKING', `${key} 完整性声明必须是 COMPLETE、PARTIAL 或 UNVERIFIED。`);
    }
  }

  const rawCharacters = Array.isArray(input?.characters) ? input.characters : [];
  let characterSnapshotIdentityValid = Array.isArray(input?.characters);
  if (!Array.isArray(input?.characters)) {
    addDiagnostic(diagnostics, 'CHARACTER_SNAPSHOT_INVALID', 'BLOCKING', 'characters 必须是调用方提供的角色实体数组。');
  }
  const rawEdges = isRecord(input?.relationEdges) ? input.relationEdges : null;
  const relationEdgeInputWithinLimit = !!rawEdges && Object.keys(rawEdges).length <= 100_000;
  let relationEdgeSnapshotValid = relationEdgeInputWithinLimit;
  if (!rawEdges) addDiagnostic(diagnostics, 'RELATION_EDGE_SNAPSHOT_INVALID', 'BLOCKING', 'relationEdges 必须是关系边对象快照。');
  else if (!relationEdgeInputWithinLimit) addDiagnostic(diagnostics, 'RELATION_EDGE_SNAPSHOT_TOO_LARGE', 'BLOCKING', '关系边快照超过现有 save-preflight 的 100000 条上限。');
  if (!Array.isArray(input?.domainEvents)) {
    addDiagnostic(diagnostics, 'DOMAIN_EVENT_SNAPSHOT_INVALID', 'WARNING', 'domainEvents 不是事件数组；不会把缺失历史解释为空历史。');
  }

  const normalizedNameRows = new Map<string, Array<{ name: string; characterId: string }>>();
  const characterRecords: EndpointIdentityCharacterRecord[] = [];
  const validRows: CharacterInputRow[] = [];
  const characterIdCounts = new Map<string, number>();

  rawCharacters.forEach((candidate, index) => {
    if (!isRecord(candidate) || typeof candidate.name !== 'string' || !candidate.name.trim()) {
      characterSnapshotIdentityValid = false;
      addDiagnostic(diagnostics, 'CHARACTER_ROW_INVALID', 'BLOCKING', '角色快照行缺少非空显示名。', undefined, `characters[${index}]`);
      return;
    }
    const name = candidate.name;
    const displayNameAllowed = name.trim() === name && name.length <= 64 && !name.includes('::')
      && normalizeCharacterDisplayName(name).length > 0;
    if (!displayNameAllowed) {
      characterSnapshotIdentityValid = false;
      addDiagnostic(diagnostics, 'CURRENT_CHARACTER_DISPLAY_NAME_NOT_MAPPABLE', 'BLOCKING', `角色“${name}”不符合当前显示名键约束；不会作为精确端点映射。`, undefined, `characters[${index}]`);
    }
    const validCharacterId = isValidCharacterId(candidate.characterId);
    const id: string | null = validCharacterId ? String(candidate.characterId) : null;
    const idValid = id !== null;
    const runtimeKeyProvided = Object.hasOwn(candidate, 'runtimeEntityId');
    const runtimeKeyMatches = runtimeKeyProvided && idValid && candidate.runtimeEntityId === id;
    const evidence: EndpointIdentityCharacterRecord['evidence'] = !idValid
      ? 'INVALID_CHARACTER_ID'
      : runtimeKeyProvided
        ? runtimeKeyMatches ? 'RUNTIME_ENTITY_KEY_MATCHED' : 'RUNTIME_ENTITY_KEY_MISMATCH'
        : 'CHARACTER_ID_SHAPE_ONLY';
    const lifeStatus = typeof candidate.lifeStatus === 'string' ? candidate.lifeStatus : null;
    characterRecords.push({ exactName: name, characterId: id, lifeStatus, evidence });
    const normalized = normalizeCharacterDisplayName(name);
    if (normalized) {
      const group = normalizedNameRows.get(normalized) ?? [];
      group.push({ name, characterId: id ?? (typeof candidate.characterId === 'string' ? candidate.characterId : '<INVALID_ID>') });
      normalizedNameRows.set(normalized, group);
    }

    if (!idValid) {
      characterSnapshotIdentityValid = false;
      addDiagnostic(diagnostics, 'INVALID_CHARACTER_ID', 'BLOCKING', `角色“${name}”缺少有效的 char_* CharacterId；不会生成身份映射。`, undefined, `characters[${index}]`);
      return;
    }
    characterIdCounts.set(id!, (characterIdCounts.get(id!) || 0) + 1);
    if (runtimeKeyProvided && !runtimeKeyMatches) {
      characterSnapshotIdentityValid = false;
      addDiagnostic(diagnostics, 'RUNTIME_ENTITY_KEY_MISMATCH', 'BLOCKING', `角色“${name}”的 runtimeEntityId 与 CharacterId 不一致，不能作为稳定身份映射。`, undefined, `characters[${index}]`);
      return;
    }
    validRows.push({ name, characterId: id!, lifeStatus, evidence });
  });

  const duplicateCharacterIds = new Set([...characterIdCounts].filter(([, count]) => count > 1).map(([id]) => id));
  for (const id of duplicateCharacterIds) {
    characterSnapshotIdentityValid = false;
    addDiagnostic(diagnostics, 'DUPLICATE_CHARACTER_ID', 'BLOCKING', `CharacterId “${id}” 在角色快照中重复出现。`);
  }
  const normalizedNameCollisions = new Map<string, Array<{ name: string; characterId: string }>>();
  for (const [normalized, rows] of normalizedNameRows) {
    if (rows.length > 1) {
      characterSnapshotIdentityValid = false;
      normalizedNameCollisions.set(normalized, rows);
      addDiagnostic(diagnostics, 'NORMALIZED_NAME_COLLISION', 'BLOCKING', `显示名规范化后发生碰撞：${rows.map(row => `${row.name} (${row.characterId})`).join(' / ')}。`);
    }
  }

  const usableCharacters = validRows.filter(row => !duplicateCharacterIds.has(row.characterId)
    && !(row.evidence === 'RUNTIME_ENTITY_KEY_MISMATCH')
    && !normalizedNameCollisions.has(normalizeCharacterDisplayName(row.name))
    && row.name.length > 0 && row.name.length <= 64 && row.name.trim() === row.name
    && !row.name.includes('::') && normalizeCharacterDisplayName(row.name).length > 0);
  const exactNameMap = new Map(usableCharacters.map(row => [row.name, row]));
  const normalizedMap = new Map<string, CharacterInputRow[]>();
  for (const row of validRows) {
    const key = normalizeCharacterDisplayName(row.name);
    if (!key) continue;
    const rows = normalizedMap.get(key) ?? [];
    rows.push(row);
    normalizedMap.set(key, rows);
  }

  const rawEvents = Array.isArray(input?.domainEvents) ? input.domainEvents : null;
  const requestedRetentionLimit = input?.eventRetentionLimit ?? 20_000;
  const retentionLimitValid = Number.isSafeInteger(requestedRetentionLimit) && requestedRetentionLimit > 0;
  if (!retentionLimitValid) addDiagnostic(diagnostics, 'EVENT_RETENTION_LIMIT_INVALID', 'BLOCKING', 'eventRetentionLimit 必须是正的安全整数；本次审计回退到当前已知默认保留上限 20000。');
  const journalAudit = buildRelationshipJournalEvidenceAudit(rawEvents, retentionLimitValid ? requestedRetentionLimit : 20_000);
  const validEvents = (rawEvents ?? []).filter(validateDomainEvent) as DomainEvent[];
  const allSequenced = validEvents.length > 0 && validEvents.every(event => Number.isSafeInteger(event.journalSequence));
  const orderedEvents = allSequenced
    ? [...validEvents].sort((a, b) => a.journalSequence! - b.journalSequence!)
    : validEvents;
  const renameAliases: AliasRow[] = [];
  const purgeSignals: Array<{ characterName: string | null; characterId: string | null; eventId: string; journalSequence: number | null; status: 'COMMITTED_PURGE_SIGNAL_ONLY' }> = [];
  const lifecycleSignals: Array<{ commandType: string; eventId: string; journalSequence: number | null; status: 'COMMITTED_AGGREGATE_SIGNAL_ONLY' }> = [];

  for (const event of orderedEvents) {
    const summary = eventSummary(event);
    const sequence = Number.isSafeInteger(event.journalSequence) ? event.journalSequence! : null;
    if (event.commandType === 'character.rename' && event.origin === 'character:rename-authoritative'
      && event.status === 'committed' && summary) {
      const characterId = summary.characterId;
      const oldName = summary.oldName;
      const newName = summary.newName;
      if (isValidCharacterId(event.targetId) && characterId === event.targetId
        && safeEventText(oldName) && safeEventText(newName) && oldName !== newName
        && !oldName.includes('::') && !newName.includes('::')) {
        renameAliases.push({ oldName, newName, characterId, eventId: event.eventId, journalSequence: sequence });
      } else {
        addDiagnostic(diagnostics, 'RENAME_EVENT_INSUFFICIENT_IDENTITY_EVIDENCE', 'WARNING', `已提交改名事件 ${event.eventId} 缺少一致的稳定身份/完整旧新名称摘要；不生成别名。`);
      }
    }
    if (event.commandType === 'character.purge' && event.origin === 'character-lifecycle:purge-completely'
      && event.status === 'committed' && summary) {
      const characterId = isValidCharacterId(summary.characterId) ? summary.characterId : null;
      const characterName = safeEventText(summary.characterName) ? summary.characterName : null;
      purgeSignals.push({ characterName, characterId, eventId: event.eventId, journalSequence: sequence, status: 'COMMITTED_PURGE_SIGNAL_ONLY' });
    }
    if (event.status === 'committed' && ['character.clear', 'world.reset', 'world.initialize'].includes(event.commandType)) {
      lifecycleSignals.push({ commandType: event.commandType, eventId: event.eventId, journalSequence: sequence, status: 'COMMITTED_AGGREGATE_SIGNAL_ONLY' });
    }
  }

  const aliasEvidenceKeys = new Set<string>();
  const uniqueRenameAliases = renameAliases.filter(alias => {
    const key = JSON.stringify([alias.oldName, alias.newName, alias.characterId]);
    if (aliasEvidenceKeys.has(key)) return false;
    aliasEvidenceKeys.add(key);
    return true;
  });
  const aliasesByOldName = new Map<string, AliasRow[]>();
  for (const alias of uniqueRenameAliases) {
    const rows = aliasesByOldName.get(alias.oldName) ?? [];
    rows.push(alias);
    aliasesByOldName.set(alias.oldName, rows);
  }
  const aliasConflictNames = new Set<string>();
  for (const [oldName, aliases] of aliasesByOldName) {
    const ids = new Set(aliases.map(alias => alias.characterId));
    const currentOwner = exactNameMap.get(oldName);
    if (ids.size > 1 || (currentOwner && !ids.has(currentOwner.characterId))) {
      aliasConflictNames.add(oldName);
      addDiagnostic(diagnostics, 'NAME_REUSE_CONFLICT', 'BLOCKING', `旧名“${oldName}”存在改名历史与当前/历史身份冲突；不得将旧名自动映射到 CharacterId。`, undefined, oldName);
    }
  }

  const pairCandidates: StableIdPairCandidate[] = [];
  const pairCounts = new Map<string, number>();
  let invalidEdgeCount = 0;
  let edgeCount = rawEdges ? Object.keys(rawEdges).length : 0;
  const normalizedEdgeRows: Array<[string, NormalizedRelationEdge]> = [];
  const sourceEdgeKeysByNormalizedPair = new Map<string, string[]>();
  if (rawEdges && relationEdgeInputWithinLimit) {
    for (const [sourceKey, rawEdge] of Object.entries(rawEdges)) {
      try {
        const normalized = normalizeRelationEdges({ [sourceKey]: rawEdge }, '关系端点身份审计');
        const normalizedKey = Object.keys(normalized)[0];
        const edge = normalized[normalizedKey];
        normalizedEdgeRows.push([sourceKey, edge]);
        const keys = sourceEdgeKeysByNormalizedPair.get(normalizedKey) ?? [];
        keys.push(sourceKey);
        sourceEdgeKeysByNormalizedPair.set(normalizedKey, keys);
      } catch (error) {
        relationEdgeSnapshotValid = false;
        invalidEdgeCount += 1;
        addDiagnostic(diagnostics, 'RELATION_EDGE_INVALID', 'BLOCKING', error instanceof Error ? error.message : String(error), sourceKey);
      }
    }
  }
  for (const [normalizedKey, sourceKeys] of sourceEdgeKeysByNormalizedPair) {
    if (sourceKeys.length > 1) {
      relationEdgeSnapshotValid = false;
      addDiagnostic(diagnostics, 'DUPLICATE_NORMALIZED_DISPLAY_PAIR', 'BLOCKING', `多条关系边规范化到相同显示名键 ${normalizedKey}：${sourceKeys.join(', ')}。`);
    }
  }

  const validEdgeRows = normalizedEdgeRows;
  const endpointMappings: EndpointIdentityMapping[] = [];
  const mapEndpoint = (edgeKey: string, endpoint: string): EndpointIdentityMapping => {
    const aliases = aliasesByOldName.get(endpoint) ?? [];
    const aliasIds = new Set(aliases.map(alias => alias.characterId));
    const current = exactNameMap.get(endpoint);
    const purgeSignal = purgeSignals.find(purge => purge.characterName === endpoint
      || (!!purge.characterId && (aliasIds.has(purge.characterId) || current?.characterId === purge.characterId)));
    if (purgeSignal) {
      return { edgeKey, edgeEndpoint: endpoint, status: 'PURGED_IDENTITY_REQUIRES_REVIEW', ...(purgeSignal.characterId ? { aliasCharacterId: purgeSignal.characterId } : {}), reasons: ['观察到与端点名称、当前身份或改名身份线索相符的 committed character.purge 信号；事件不含逐边 tombstone，不能自动删除或恢复关系。'] };
    }
    if (aliasConflictNames.has(endpoint)) {
      return { edgeKey, edgeEndpoint: endpoint, status: 'NAME_REUSE_CONFLICT', reasons: ['改名事件旧名与当前或其他历史身份冲突。'] };
    }
    if (current) {
      if (charactersCoverage === 'COMPLETE') {
        return { edgeKey, edgeEndpoint: endpoint, status: 'EXACT_CURRENT_NAME_TO_CHARACTER_ID_CANDIDATE', characterId: current.characterId, matchedName: current.name, reasons: ['端点与当前角色显示名逐字匹配；CharacterId 格式和当前名称唯一性检查通过。', '映射仅为候选，不会改写关系边。'] };
      }
      return { edgeKey, edgeEndpoint: endpoint, status: 'CURRENT_NAME_MATCH_PARTIAL_SNAPSHOT', characterId: current.characterId, matchedName: current.name, reasons: ['端点与提供的当前角色名逐字匹配，但 Character 快照未声明 COMPLETE。'] };
    }
    if (aliases.length > 0 && aliasIds.size === 1) {
      const alias = aliases[aliases.length - 1];
      return { edgeKey, edgeEndpoint: endpoint, status: 'RENAME_ALIAS_REQUIRES_REVIEW', aliasCharacterId: alias.characterId, matchedName: alias.newName, reasons: ['仅根据观察到的 committed character.rename 事件发现旧名线索；事件历史不完整且关系端点可能已被重用，禁止自动重键。'] };
    }
    if (aliases.length > 0 && aliasIds.size > 1) {
      return { edgeKey, edgeEndpoint: endpoint, status: 'ALIAS_IDENTITY_CONFLICT', reasons: ['同一个旧名被多个已提交改名事件关联到不同 CharacterId。'] };
    }
    const normalized = normalizeCharacterDisplayName(endpoint);
    const normalizedMatches = normalizedMap.get(normalized) ?? [];
    if (normalizedMatches.length === 1 && normalizedMatches[0].name !== endpoint) {
      return { edgeKey, edgeEndpoint: endpoint, status: 'NORMALIZED_NAME_ONLY_NOT_MAPPED', matchedName: normalizedMatches[0].name, reasons: ['仅规范化后的名称相似；持久关系端点是精确显示名，不允许用 NFKC/大小写/空白折叠推断迁移映射。'] };
    }
    if (!endpoint || endpoint.includes('::')) {
      return { edgeKey, edgeEndpoint: endpoint, status: 'INVALID_ENDPOINT', reasons: ['端点为空或包含关系键保留分隔符 ::。'] };
    }
    return { edgeKey, edgeEndpoint: endpoint, status: 'UNKNOWN_ENDPOINT_DEFERRED', reasons: [charactersCoverage === 'COMPLETE'
      ? '完整当前角色快照中不存在精确端点；缺少足以证明历史端点失效的逐边生命周期证据。'
      : 'Character 快照不完整或未验证，不能据此判断端点是否存在。'] };
  };

  for (const [edgeKey, edge] of validEdgeRows) {
    const mapA = mapEndpoint(edgeKey, edge.a);
    const mapB = mapEndpoint(edgeKey, edge.b);
    endpointMappings.push(mapA, mapB);
    if (!['EXACT_CURRENT_NAME_TO_CHARACTER_ID_CANDIDATE', 'CURRENT_NAME_MATCH_PARTIAL_SNAPSHOT'].includes(mapA.status)
      || !['EXACT_CURRENT_NAME_TO_CHARACTER_ID_CANDIDATE', 'CURRENT_NAME_MATCH_PARTIAL_SNAPSHOT'].includes(mapB.status)
      || !mapA.characterId || !mapB.characterId) continue;
    const [proposedA, proposedB] = [mapA.characterId, mapB.characterId].sort(codeUnitCompare);
    const directionWouldSwap = proposedA !== mapA.characterId;
    const pairKey = JSON.stringify([proposedA, proposedB]);
    pairCounts.set(pairKey, (pairCounts.get(pairKey) || 0) + 1);
    pairCandidates.push({
      sourceEdgeKey: edgeKey,
      displayNameA: edge.a,
      displayNameB: edge.b,
      characterIdA: mapA.characterId,
      characterIdB: mapB.characterId,
      proposedA,
      proposedB,
      proposedAToB: directionWouldSwap ? edge.bToA : edge.aToB,
      proposedBToA: directionWouldSwap ? edge.aToB : edge.bToA,
      directionWouldSwap,
      originalAToB: edge.aToB,
      originalBToA: edge.bToA,
      tags: edge.tags,
      met: edge.met,
      sources: edge.sources,
      status: charactersCoverage === 'COMPLETE' && edgesCoverage === 'COMPLETE'
        && characterSnapshotIdentityValid && relationEdgeSnapshotValid
        && mapA.status === 'EXACT_CURRENT_NAME_TO_CHARACTER_ID_CANDIDATE'
        && mapB.status === 'EXACT_CURRENT_NAME_TO_CHARACTER_ID_CANDIDATE'
        && (sourceEdgeKeysByNormalizedPair.get(edge.id)?.length ?? 0) === 1
        ? 'CANDIDATE_ONLY' : 'MANUAL_REVIEW',
      reasons: [
        '候选按 CharacterId code-unit 顺序排列；不会写入 RelationStore。',
        directionWouldSwap ? '稳定身份排序与现有显示名端点排序方向相反；候选方向值交换以保持同一角色间的有向语义。' : '稳定身份排序与现有显示名端点排序方向一致；候选方向值保持原序。',
        'tags/met/sources 保持原始规范化载荷；本轮不作字段权威优先级裁决。',
        ...(charactersCoverage !== 'COMPLETE' ? ['角色快照未声明 COMPLETE；此映射仅供人工核查。'] : []),
        ...(!characterSnapshotIdentityValid ? ['角色快照本身包含身份/名称错误；即使调用方声明 COMPLETE，也不能作为完整映射依据。'] : []),
        ...(edgesCoverage !== 'COMPLETE' ? ['关系边快照未声明 COMPLETE；无法排除输入外的重复/冲突边。'] : []),
        ...(!relationEdgeSnapshotValid ? ['关系边快照存在无效行、重复键或超限；不能作为完整关系映射依据。'] : []),
        ...((sourceEdgeKeysByNormalizedPair.get(edge.id)?.length ?? 0) > 1 ? ['多条原始关系边规范化到同一显示名关系键。'] : []),
      ],
    });
  }

  for (const candidate of pairCandidates) {
    const key = JSON.stringify([candidate.proposedA, candidate.proposedB]);
    if ((pairCounts.get(key) || 0) > 1) {
      const index = pairCandidates.indexOf(candidate);
      pairCandidates[index] = {
        ...candidate,
        status: 'MANUAL_REVIEW',
        reasons: [...candidate.reasons, '多条显示名关系边映射到同一个稳定 CharacterId 对；需要人工判断重复/别名关系，不得自动合并。'],
      };
    }
  }

  const renameAliasReviewCount = endpointMappings.filter(row => row.status === 'RENAME_ALIAS_REQUIRES_REVIEW').length;
  const purgeSignalReviewCount = endpointMappings.filter(row => row.status === 'PURGED_IDENTITY_REQUIRES_REVIEW').length;
  const exactEndpointMappings = endpointMappings.filter(row => row.status === 'EXACT_CURRENT_NAME_TO_CHARACTER_ID_CANDIDATE').length;
  const partialSnapshotEndpointMatches = endpointMappings.filter(row => row.status === 'CURRENT_NAME_MATCH_PARTIAL_SNAPSHOT').length;
  const unknownEndpointCount = endpointMappings.filter(row => row.status === 'UNKNOWN_ENDPOINT_DEFERRED').length;
  const deceasedCharacterCount = characterRecords.filter(row => row.lifeStatus === 'deceased').length;
  const invalidCharacterIdCount = characterRecords.filter(row => row.evidence === 'INVALID_CHARACTER_ID').length;
  const stableIdPairManualReviewCount = pairCandidates.filter(row => row.status === 'MANUAL_REVIEW').length;
  const stableIdPairCollisionCount = pairCandidates.filter(row =>
    (pairCounts.get(JSON.stringify([row.proposedA, row.proposedB])) || 0) > 1).length;
  const normalizedNameCollisionCount = normalizedNameCollisions.size;
  const blockingDiagnostics = diagnostics.filter(row => row.severity === 'BLOCKING').length;

  const limitations = [
    '本轮未获得真实脱敏 .json/.sav/.save 旧档；所有输入测试均为 synthetic-only，不构成真实存档迁移兼容证明。',
    'ECSManager.toJSON 为兼容旧档保留 name-keyed serialized id；本审计只在调用方显式提供 runtimeEntityId 时检查运行时键，不把 serialized id 当作 CharacterId。',
    'CharacterId 当前形状与显示名当前唯一性检查不证明跨世界 identityRoot、genesis、永久 never-reuse、完整 lineage 或生命周期历史；当前显示名的历史重用也只能由观察到的事件线索提示。',
    'DomainEventJournal 的 20,000 条保留上限、bounded parametersSummary、序列缺口与缺失逐边 tombstone，使事件历史 completeness 仍为 NOT_ESTABLISHED。',
    'committed rename/purge/reset 只提供正向诊断线索；没有观察到事件不能证明其未发生，观察到事件也不足以决定某条关系边应删除或重键。',
    '角色快照与关系边快照完整性均由调用方声明；即使声明 COMPLETE，本模块也不能独立证明调用方确实包含所有当前实体、deceased 角色和关系边。',
    '候选 stable-ID 端点顺序仅用于后续迁移设计讨论；不修改当前显示名键、aToB/bToA、tags、met 或 sources。',
  ];

  return deepFreeze({
    version: '20.61.3',
    kind: 'READ_ONLY_RELATIONSHIP_ENDPOINT_IDENTITY_AUDIT',
    provenance: 'SYNTHETIC_ONLY_NOT_REAL_SAVE_OR_LIVE_JOURNAL',
    sourceSemantics: {
      characterIdValidator: 'isValidCharacterId',
      displayNameCollisionNormalizer: 'normalizeCharacterDisplayName',
      relationEdgeValidator: 'normalizeRelationEdges',
      journalEvidence: 'buildRelationshipJournalEvidenceAudit',
      exactDisplayNameIsRequiredForMapping: true,
      renameAliasesAreDiagnosticOnly: true,
      renameAliasSourceOrigin: 'character:rename-authoritative',
      purgeSignalSourceOrigin: 'character-lifecycle:purge-completely',
      deceasedCharactersRemainEligibleEndpoints: true,
    },
    guarantees: {
      readsStores: false,
      writesStores: false,
      persists: false,
      dispatchesCommands: false,
      emitsEvents: false,
      rekeysRelationEdges: false,
      changesGameplayDirection: false,
      deletesOrRestoresEdges: false,
      mintsIds: false,
      authorizesMigration: false,
    },
    coverage: {
      characters: charactersCoverage,
      relationEdges: edgesCoverage,
      domainEvents: eventsCoverage,
      exactCurrentNameMappingAllowed: charactersCoverage === 'COMPLETE' && characterSnapshotIdentityValid,
      characterSnapshotIdentityValid,
      relationEdgeSnapshotValid,
      negativeAbsenceInferenceAllowed: false,
      eventHistoryCompleteness: 'NOT_ESTABLISHED',
    },
    summary: {
      characterCount: rawCharacters.length,
      validCharacterIdentityCount: usableCharacters.length,
      deceasedCharacterCount,
      invalidCharacterIdCount,
      duplicateCharacterIdCount: duplicateCharacterIds.size,
      normalizedNameCollisionCount,
      edgeCount,
      validEdgeCount: validEdgeRows.length,
      invalidEdgeCount,
      exactEndpointMappings,
      partialSnapshotEndpointMatches,
      renameAliasReviewCount,
      purgeSignalReviewCount,
      unknownEndpointCount,
      stableIdPairCandidateCount: pairCandidates.length,
      stableIdPairManualReviewCount,
      stableIdPairCollisionCount,
      blockingDiagnostics,
    },
    characters: characterRecords,
    endpointMappings,
    stableIdPairCandidates: pairCandidates,
    renameAliases: uniqueRenameAliases.map(alias => ({ ...alias, status: 'COMMITTED_OBSERVED_REQUIRES_REVIEW' as const })),
    purgeSignals,
    lifecycleSignals,
    journalCoverage: journalAudit.coverage,
    diagnostics,
    limitations,
  });
}
