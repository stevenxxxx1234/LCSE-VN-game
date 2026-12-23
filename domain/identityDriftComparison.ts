import {
  inspectIdentityDrift,
  type DriftCharacter,
  type DriftCountry,
  type DriftRelationshipEdge,
  type IdentityDriftAuditInput,
  type IdentityDriftAuditResult,
} from './identityDriftAudit';

export type IdentityEvidenceSource = 'TURN_ROLLBACK_SNAPSHOT' | 'LIVE_STORE';
export type IdentityEvidencePhase =
  | 'ROLLBACK_TARGET'
  | 'POST_ROLLBACK_STABLE'
  | 'POST_COMMIT_STABLE'
  | 'ROLLBACK_FAILED'
  | 'TRANSACTION_INTERMEDIATE';
export type IdentityEvidenceTransactionState = 'IDLE' | 'BUSY' | 'CHANGED_DURING_CAPTURE' | 'CAPTURED_PRE_WRITE';
export type IdentityComparisonStatus = 'MATCH' | 'DIFFERENT' | 'INCOMPLETE';
export type IdentityComparisonDomainStatus = 'MATCH' | 'DIFFERENT' | 'UNAVAILABLE';

export interface IdentityDriftEvidenceSnapshot {
  source: IdentityEvidenceSource;
  phase: IdentityEvidencePhase;
  transactionId: string | null;
  capturedAt: string;
  worldVersion: number | null;
  consistency: 'CONSISTENT' | 'INCOMPLETE';
  transactionState: IdentityEvidenceTransactionState;
  input: IdentityDriftAuditInput;
}

export interface RollbackCompletionEvidence {
  /** Must be recorded by the caller only after awaiting the matching rollback operation. */
  source: 'AWAITED_ROLLBACK_CALL';
  transactionId: string;
  outcome: 'ROLLED_BACK' | 'COMMITTED' | 'ROLLBACK_FAILED';
  completedAt: string;
}

export interface IdentityDriftComparisonResult {
  status: IdentityComparisonStatus;
  transactionId: string | null;
  domains: {
    characters: IdentityComparisonDomainStatus;
    factions: IdentityComparisonDomainStatus;
    locations: IdentityComparisonDomainStatus;
    relationships: IdentityComparisonDomainStatus;
  };
  reasons: string[];
  rollbackAudit: IdentityDriftAuditResult | null;
  liveAudit: IdentityDriftAuditResult | null;
  report: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!isRecord(value)) return value;
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) result[key] = stableValue(value[key]);
  return result;
}

function stableJson(value: unknown): string {
  return JSON.stringify(stableValue(value));
}

function sortedRows<T>(rows: readonly T[], key: (row: T) => string): T[] {
  return [...rows].sort((a, b) => key(a).localeCompare(key(b)));
}

function characterProjection(rows: readonly DriftCharacter[]): unknown {
  return sortedRows(rows, row => `${row.characterId || ''}\u0000${row.name}`).map(row => ({
    characterId: row.characterId ?? null,
    name: row.name,
    location: row.location ? {
      countryName: row.location.countryName ?? null,
      cityName: row.location.cityName ?? null,
    } : null,
    affinities: sortedRows(row.affinities || [], item => `${item.targetName}\u0000${item.affinityValue}`).map(item => ({
      targetName: item.targetName,
      affinityValue: item.affinityValue,
    })),
    relationships: sortedRows(row.relationships || [], item => `${item.with}\u0000${item.type}`).map(item => ({
      with: item.with,
      type: item.type,
    })),
  }));
}

function locationProjection(rows: readonly DriftCountry[]): unknown {
  return sortedRows(rows, row => row.id).map(country => ({
    id: country.id,
    name: country.name,
    level: country.level ?? null,
    cities: sortedRows(country.cities || [], row => row.id).map(city => ({
      id: city.id,
      name: city.name,
      parentRegionId: city.parentRegionId ?? null,
      level: city.level ?? null,
      depth: city.depth ?? null,
    })),
  }));
}

function factionProjection(rows: readonly DriftCountry[]): unknown {
  const projectFaction = (faction: NonNullable<DriftCountry['factions']>[number]) => ({
    id: faction.id,
    name: faction.name,
    memberCharacterIds: [...(faction.memberCharacterIds || [])].sort(),
    members: [...(faction.members || [])].sort(),
    leader: faction.leader ?? null,
    leaderCharacterId: faction.leaderCharacterId ?? null,
    ownerCharacterId: faction.ownerCharacterId ?? null,
    controllerCharacterId: faction.controllerCharacterId ?? null,
    roleAssignments: sortedRows(faction.roleAssignments || [], item => `${item.roleKind || ''}\u0000${item.characterId || ''}\u0000${item.characterName || ''}`).map(item => ({
      characterId: item.characterId ?? null,
      characterName: item.characterName ?? null,
      roleKind: item.roleKind ?? null,
      title: item.title ?? null,
    })),
  });
  return sortedRows(rows, row => row.id).map(country => ({
    id: country.id,
    factions: sortedRows(country.factions || [], row => row.id).map(projectFaction),
    cities: sortedRows(country.cities || [], row => row.id).map(city => ({
      id: city.id,
      factions: sortedRows(city.factions || [], row => row.id).map(projectFaction),
    })),
  }));
}

function relationshipProjection(rows: readonly DriftRelationshipEdge[]): unknown {
  // Keep endpoint order, Store key, aToB and bToA exactly as persisted. Never reverse or re-key here.
  return sortedRows(rows, row => `${row.storeKey || ''}\u0000${row.id || ''}`).map(row => ({
    storeKey: row.storeKey ?? null,
    id: row.id ?? null,
    a: row.a,
    b: row.b,
    tags: [...(row.tags || [])].sort(),
    aToB: row.aToB ?? null,
    bToA: row.bToA ?? null,
    met: row.met ?? null,
  }));
}

export function createIncompleteIdentityDriftComparison(transactionId: string | null, reasons: string[]): IdentityDriftComparisonResult {
  const result: IdentityDriftComparisonResult = {
    status: 'INCOMPLETE',
    transactionId,
    domains: { characters: 'UNAVAILABLE', factions: 'UNAVAILABLE', locations: 'UNAVAILABLE', relationships: 'UNAVAILABLE' },
    reasons,
    rollbackAudit: null,
    liveAudit: null,
    report: '',
  };
  result.report = JSON.stringify(result, null, 2);
  return result;
}

/**
 * Compare the pre-action rollback point with a stable live capture made only after
 * the matching rollback operation has resolved successfully. This is evidence comparison,
 * not a repair routine and not a general comparison against the latest Undo point.
 */
export function compareIdentityDriftEvidence(
  rollback: IdentityDriftEvidenceSnapshot,
  live: IdentityDriftEvidenceSnapshot,
  completion: RollbackCompletionEvidence,
): IdentityDriftComparisonResult {
  const reasons: string[] = [];
  if (rollback.source !== 'TURN_ROLLBACK_SNAPSHOT' || rollback.phase !== 'ROLLBACK_TARGET') reasons.push('回滚基线不是明确标记的 Turn rollback snapshot。');
  if (live.source !== 'LIVE_STORE' || live.phase !== 'POST_ROLLBACK_STABLE') reasons.push('实时证据不是回滚成功后的稳定 Store 快照；不得将提交态或事务中间态当作回滚结果。');
  if (completion.source !== 'AWAITED_ROLLBACK_CALL') reasons.push('缺少来自已等待回滚调用的完成凭证。');
  if (completion.outcome !== 'ROLLED_BACK') reasons.push(`事务终态为 ${completion.outcome}，不是成功回滚。`);
  if (!rollback.transactionId || rollback.transactionId !== live.transactionId || rollback.transactionId !== completion.transactionId) reasons.push('回滚快照、实时证据与完成凭证的 transactionId 不一致。');
  if (rollback.consistency !== 'CONSISTENT' || live.consistency !== 'CONSISTENT') reasons.push('至少一份快照的采集一致性不完整。');
  if (live.transactionState !== 'IDLE') reasons.push('实时快照采集时事务并非 IDLE。');
  if (rollback.transactionState !== 'CAPTURED_PRE_WRITE') reasons.push('回滚基线未证明是在本事务写入前捕获。');
  if (!Number.isSafeInteger(rollback.worldVersion) || rollback.worldVersion! < 0
      || !Number.isSafeInteger(live.worldVersion) || live.worldVersion! < 0) reasons.push('worldVersion 缺失或无效。');
  else if (rollback.worldVersion !== live.worldVersion) reasons.push(`回滚后 worldVersion 不匹配：target=${rollback.worldVersion}, live=${live.worldVersion}。`);
  const rollbackTime = Date.parse(rollback.capturedAt);
  const liveTime = Date.parse(live.capturedAt);
  const completionTime = Date.parse(completion.completedAt);
  if (![rollbackTime, liveTime, completionTime].every(Number.isFinite) || liveTime < rollbackTime || completionTime < rollbackTime || liveTime < completionTime) {
    reasons.push('快照/回滚完成时间顺序无效或无法确认。');
  }
  for (const [label, input] of [['回滚', rollback.input], ['实时', live.input]] as const) {
    if (!Array.isArray(input.characters) || !Array.isArray(input.countries) || !Array.isArray(input.relationshipEdges)) {
      reasons.push(`${label}快照缺少 Character、World/Faction 或 Relationship 完整域。`);
    }
  }
  if (reasons.length) return createIncompleteIdentityDriftComparison(rollback.transactionId, reasons);

  let rollbackAudit: IdentityDriftAuditResult;
  let liveAudit: IdentityDriftAuditResult;
  let domainResults: IdentityDriftComparisonResult['domains'];
  try {
    rollbackAudit = inspectIdentityDrift(rollback.input);
    liveAudit = inspectIdentityDrift(live.input);
    domainResults = {
      characters: stableJson(characterProjection(rollback.input.characters!)) === stableJson(characterProjection(live.input.characters!)) ? 'MATCH' : 'DIFFERENT',
      factions: stableJson(factionProjection(rollback.input.countries!)) === stableJson(factionProjection(live.input.countries!)) ? 'MATCH' : 'DIFFERENT',
      locations: stableJson(locationProjection(rollback.input.countries!)) === stableJson(locationProjection(live.input.countries!)) ? 'MATCH' : 'DIFFERENT',
      relationships: stableJson(relationshipProjection(rollback.input.relationshipEdges!)) === stableJson(relationshipProjection(live.input.relationshipEdges!)) ? 'MATCH' : 'DIFFERENT',
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return createIncompleteIdentityDriftComparison(rollback.transactionId, [`快照结构无法安全审计：${message}`]);
  }
  const status: IdentityComparisonStatus = Object.values(domainResults).every(value => value === 'MATCH') ? 'MATCH' : 'DIFFERENT';
  const result: IdentityDriftComparisonResult = {
    status,
    transactionId: rollback.transactionId,
    domains: domainResults,
    reasons: status === 'MATCH' ? ['Character、Faction、Location、Relationship 四个身份相关域均与回滚基线一致。'] : ['检测到回滚基线与稳定实时状态存在差异；本报告不推断原因，也不执行修复。'],
    rollbackAudit,
    liveAudit,
    report: '',
  };
  result.report = JSON.stringify(result, null, 2);
  return result;
}
