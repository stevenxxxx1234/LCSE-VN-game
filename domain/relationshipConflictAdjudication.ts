/**
 * V20.61.5 relationship conflict review.
 *
 * This module captures and compares caller-supplied, synthetic or externally
 * verified snapshots only. It is deliberately disconnected from production
 * Stores, Services, commands, persistence and migration execution.
 */

export type RelationshipEvidenceAlignment = 'AGREES' | 'CONFLICT' | 'UNKNOWN' | 'NOT_COMPARABLE';
export type RelationshipDirectionField = 'aToB' | 'bToA';

export interface RelationshipConflictCharacterSnapshot {
  name: string;
  affinities?: readonly { targetName: string; affinityValue: number }[];
  relationships?: readonly { with: string; type: string }[];
}

export interface RelationshipConflictEdgeSnapshot {
  id?: string;
  a: string;
  b: string;
  aToB?: number | null;
  bToA?: number | null;
  tags?: readonly string[];
  met?: boolean;
  sources?: readonly string[];
}

export interface RelationshipConflictSnapshot {
  edge: RelationshipConflictEdgeSnapshot | null;
  characters: readonly RelationshipConflictCharacterSnapshot[];
}

export interface DirectedAffinityComparison {
  sourceName: string;
  targetName: string;
  edgeField: RelationshipDirectionField | null;
  alignment: RelationshipEvidenceAlignment;
  edgeValuePresent: boolean;
  edgeValue: number | null;
  characterRowCount: number;
  characterValue: number | null;
  reason: string;
}

export interface RelationshipTagComparison {
  alignment: RelationshipEvidenceAlignment;
  edgeTagsPresent: boolean;
  edgeTags: readonly string[];
  characterRowsPresent: boolean;
  characterRawValues: readonly string[];
  emptyDraftRowCount: number;
  reason: string;
}

export interface RelationshipSemanticSeparation {
  alignment: 'NOT_COMPARABLE';
  leftField: string;
  rightField: string;
  reason: string;
  leftValue: unknown;
  rightValue: unknown;
}

export interface RelationshipConflictReviewReport {
  version: '20.61.5';
  kind: 'READ_ONLY_RELATIONSHIP_FIELD_CONFLICT_REVIEW';
  fixtureScope: 'CALLER_SUPPLIED_SNAPSHOT_ONLY';
  status: 'DRAFT_ONLY';
  sourceSnapshotFingerprint: string;
  fingerprintAlgorithm: 'FNV1A32_UTF16_CODE_UNITS_NON_CRYPTOGRAPHIC';
  endpointPair: { a: string | null; b: string | null };
  directedAffinityComparisons: readonly DirectedAffinityComparison[];
  tagComparison: RelationshipTagComparison;
  semanticSeparations: readonly RelationshipSemanticSeparation[];
  limitations: readonly string[];
  guarantees: {
    readsProductionStores: false;
    writesProductionStores: false;
    persistsNothing: true;
    emitsNoCommandsOrEvents: true;
    mintsNoRelationIds: true;
    resolvesNoConflictsAutomatically: true;
    authorizesNoMigration: true;
    claimsNoRealSaveCompatibility: true;
  };
}

export interface SyntheticMigrationProofInput {
  executionAttempted: boolean;
  rollbackAttempted?: boolean;
  readback: 'NOT_OBSERVED' | 'MATCH_TARGET' | 'MATCH_SOURCE' | 'MISMATCH';
}

export type SyntheticMigrationProofDisposition =
  | 'NOT_EXECUTED'
  | 'OUTCOME_UNKNOWN'
  | 'APPLIED_CANDIDATE_NOT_COMMITTED'
  | 'SOURCE_STATE_STILL_OBSERVED'
  | 'READBACK_MISMATCH'
  | 'ROLLBACK_STATE_READBACK_MATCHES_SOURCE'
  | 'ROLLBACK_UNVERIFIED';

const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
};

const own = (value: object, key: string): boolean => Object.prototype.hasOwnProperty.call(value, key);

function stableJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'undefined';
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(',')}}`;
}

/** Non-cryptographic deterministic fingerprint for fixture change detection, not authenticity. */
export function fingerprintRelationshipConflictSnapshot(snapshot: RelationshipConflictSnapshot): string {
  const input = stableJson(snapshot);
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `fnv1a32-utf16:${hash.toString(16).padStart(8, '0')}`;
}

const findCharacters = (characters: readonly RelationshipConflictCharacterSnapshot[], name: string) =>
  characters.filter(character => character.name === name);

const findCharacter = (characters: readonly RelationshipConflictCharacterSnapshot[], name: string) => {
  const matches = findCharacters(characters, name);
  return matches.length === 1 ? matches[0] : undefined;
};

function compareDirectedAffinity(
  edge: RelationshipConflictEdgeSnapshot | null,
  characters: readonly RelationshipConflictCharacterSnapshot[],
  sourceName: string,
  targetName: string,
): DirectedAffinityComparison {
  if (!edge || !((edge.a === sourceName && edge.b === targetName) || (edge.b === sourceName && edge.a === targetName))) {
    return {
      sourceName, targetName, edgeField: null, alignment: 'UNKNOWN',
      edgeValuePresent: false, edgeValue: null, characterRowCount: 0,
      characterValue: null, reason: 'Edge 不存在或端点与本次精确名称配对不一致；不推断端点映射。',
    };
  }
  const edgeField: RelationshipDirectionField = edge.a === sourceName ? 'aToB' : 'bToA';
  const edgeValuePresent = own(edge, edgeField) && typeof edge[edgeField] === 'number' && Number.isFinite(edge[edgeField] as number);
  const edgeValue = edgeValuePresent ? edge[edgeField] as number : null;
  const sourceMatches = findCharacters(characters, sourceName);
  const targetMatches = findCharacters(characters, targetName);
  if (sourceMatches.length !== 1 || targetMatches.length !== 1) {
    const ambiguous = sourceMatches.length > 1 || targetMatches.length > 1;
    return {
      sourceName, targetName, edgeField, alignment: 'UNKNOWN', edgeValuePresent,
      edgeValue, characterRowCount: 0, characterValue: null,
      reason: ambiguous
        ? '至少一个端点存在同名 Character 快照候选，无法唯一锚定 P_id；不选取首条或末条。'
        : '至少一个关系端点未出现在 Character 快照中；无法闭合 P_id 映射，不从名称值推断实体。',
    };
  }
  const character = sourceMatches[0];
  if (!Array.isArray(character.affinities)) {
    return {
      sourceName, targetName, edgeField, alignment: 'UNKNOWN', edgeValuePresent,
      edgeValue, characterRowCount: 0, characterValue: null,
      reason: '来源角色的 affinities 数组未提供；字段缺失不等于零。',
    };
  }
  const matchingRows = character.affinities.filter(row => row?.targetName === targetName);
  if (matchingRows.length === 0) {
    return {
      sourceName, targetName, edgeField, alignment: 'UNKNOWN', edgeValuePresent,
      edgeValue, characterRowCount: 0, characterValue: null,
      reason: '角色侧未观察到该方向记录；不能由反向值、默认值或 edge 值补成事实。',
    };
  }
  if (matchingRows.length !== 1) {
    return {
      sourceName, targetName, edgeField, alignment: 'CONFLICT', edgeValuePresent,
      edgeValue, characterRowCount: matchingRows.length, characterValue: null,
      reason: '角色侧该方向存在重复记录；保留全部记录并要求人工解释，不使用首条/末条覆盖。',
    };
  }
  const value = matchingRows[0].affinityValue;
  if (typeof value !== 'number' || !Number.isFinite(value) || !edgeValuePresent) {
    return {
      sourceName, targetName, edgeField, alignment: 'UNKNOWN', edgeValuePresent,
      edgeValue, characterRowCount: 1, characterValue: Number.isFinite(value) ? value : null,
      reason: '至少一侧缺少可验证的有限数值；缺失不转换为零，也不推断对称值。',
    };
  }
  return {
    sourceName, targetName, edgeField,
    alignment: value === edgeValue ? 'AGREES' : 'CONFLICT',
    edgeValuePresent, edgeValue, characterRowCount: 1, characterValue: value,
    reason: value === edgeValue
      ? '本方向两种表示的原始数值相同；该比较不授予迁移权威。'
      : '本方向两种表示数值不同；保留双值并阻止自动裁决。',
  };
}

function compareRawTagValues(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const compareExact = (x: string, y: string) => x < y ? -1 : x > y ? 1 : 0;
  const a = [...left].sort(compareExact);
  const b = [...right].sort(compareExact);
  return a.every((value, index) => value === b[index]);
}

function compareRelationshipTags(
  edge: RelationshipConflictEdgeSnapshot | null,
  characters: readonly RelationshipConflictCharacterSnapshot[],
  aName: string | null,
  bName: string | null,
): RelationshipTagComparison {
  const edgeTagsPresent = !!edge && Array.isArray(edge.tags);
  const edgeTags = edgeTagsPresent ? [...edge!.tags!] : [];
  const a = aName ? findCharacter(characters, aName) : undefined;
  const b = bName ? findCharacter(characters, bName) : undefined;
  const aMatches = aName ? findCharacters(characters, aName) : [];
  const bMatches = bName ? findCharacters(characters, bName) : [];
  const characterRowsPresent = aMatches.length === 1 && bMatches.length === 1
    && Array.isArray(a?.relationships) && Array.isArray(b?.relationships);
  if (!characterRowsPresent) {
    return {
      alignment: 'UNKNOWN', edgeTagsPresent, edgeTags,
      characterRowsPresent: false, characterRawValues: [], emptyDraftRowCount: 0,
      reason: aMatches.length > 1 || bMatches.length > 1
        ? '端点存在同名 Character 候选，P_id 无法唯一锚定；不选择任意候选。'
        : '至少一名角色的 relationships 快照未提供；不能把缺失数组视为空数组。',
    };
  }
  const matchingRows = [
    ...(a!.relationships || []).filter(row => row?.with === bName),
    ...(b!.relationships || []).filter(row => row?.with === aName),
  ];
  const emptyDraftRowCount = matchingRows.filter(row => typeof row?.type !== 'string' || row.type.trim().length === 0).length;
  const characterRawValues = matchingRows
    .filter(row => typeof row?.type === 'string' && row.type.trim().length > 0)
    .map(row => row.type);
  if (!edgeTagsPresent) {
    return {
      alignment: 'UNKNOWN', edgeTagsPresent, edgeTags,
      characterRowsPresent: true, characterRawValues, emptyDraftRowCount,
      reason: 'Edge tags 未提供；不按空数组处理。',
    };
  }
  if (emptyDraftRowCount > 0) {
    return {
      alignment: 'UNKNOWN', edgeTagsPresent, edgeTags,
      characterRowsPresent: true, characterRawValues, emptyDraftRowCount,
      reason: '发现空白关系编辑行（type 为空/空白）；此类行是草稿输入，不是已确认关系标签，不能自动提升。',
    };
  }
  return {
    alignment: compareRawTagValues(edgeTags, characterRawValues) ? 'AGREES' : 'CONFLICT',
    edgeTagsPresent, edgeTags,
    characterRowsPresent: true, characterRawValues, emptyDraftRowCount,
    reason: compareRawTagValues(edgeTags, characterRawValues)
      ? '两侧标签的原始字符串多重集相同；未改写顺序以外的内容、大小写、空白或重复计数。'
      : '两侧标签原始字符串多重集不同；不执行并集、交集、别名归一或 last-row-wins。',
  };
}

export function buildRelationshipConflictReview(
  snapshot: RelationshipConflictSnapshot,
): RelationshipConflictReviewReport {
  const edge = snapshot?.edge || null;
  const characters = Array.isArray(snapshot?.characters) ? snapshot.characters : [];
  const namesValid = !!edge && typeof edge.a === 'string' && !!edge.a
    && typeof edge.b === 'string' && !!edge.b && edge.a !== edge.b;
  const aName = namesValid ? edge!.a : null;
  const bName = namesValid ? edge!.b : null;
  const edgeSourcesPresent = !!edge && Array.isArray(edge.sources);
  const aMatches = aName ? findCharacters(characters, aName) : [];
  const bMatches = bName ? findCharacters(characters, bName) : [];
  const aCharacter = aMatches.length === 1 ? aMatches[0] : undefined;
  const bCharacter = bMatches.length === 1 ? bMatches[0] : undefined;
  const relationshipRowsPresence = {
    a: !!aCharacter && Array.isArray(aCharacter.relationships),
    b: !!bCharacter && Array.isArray(bCharacter.relationships),
    aCandidateCount: aMatches.length,
    bCandidateCount: bMatches.length,
    aRows: aCharacter?.relationships?.length ?? null,
    bRows: bCharacter?.relationships?.length ?? null,
  };
  const report: RelationshipConflictReviewReport = {
    version: '20.61.5',
    kind: 'READ_ONLY_RELATIONSHIP_FIELD_CONFLICT_REVIEW',
    fixtureScope: 'CALLER_SUPPLIED_SNAPSHOT_ONLY',
    status: 'DRAFT_ONLY',
    sourceSnapshotFingerprint: fingerprintRelationshipConflictSnapshot(snapshot),
    fingerprintAlgorithm: 'FNV1A32_UTF16_CODE_UNITS_NON_CRYPTOGRAPHIC',
    endpointPair: { a: aName, b: bName },
    directedAffinityComparisons: namesValid
      ? [
          compareDirectedAffinity(edge, characters, edge!.a, edge!.b),
          compareDirectedAffinity(edge, characters, edge!.b, edge!.a),
        ]
      : [],
    tagComparison: compareRelationshipTags(edge, characters, aName, bName),
    semanticSeparations: [
      {
        alignment: 'NOT_COMPARABLE',
        leftField: 'RelationEdge.met', rightField: 'Character.affinities / Character.relationships row presence',
        reason: 'met 表示初遇/相识状态；角色侧行存在性可能用于兼容、空值或方向数据，两者语义不同，不能相互推导。',
        leftValue: edge && own(edge, 'met') ? edge.met : 'NOT_SUPPLIED',
        rightValue: relationshipRowsPresence,
      },
      {
        alignment: 'NOT_COMPARABLE',
        leftField: 'RelationEdge.sources', rightField: 'DomainEvent.sourceEventId / event provenance',
        reason: 'sources 是自由文本来源标签，不是 eventId 或因果链。即使标签为 meet / character-projection，也不能反推唯一事件。',
        leftValue: edgeSourcesPresent ? [...edge!.sources!] : 'NOT_SUPPLIED',
        rightValue: 'NO_EVENT_SNAPSHOT_BOUND_TO_THIS_REVIEW',
      },
    ],
    limitations: [
      '本模块只审查调用方提供的快照；不打开真实存档、不读取 Store、不查询实时事件日志。',
      '方向比较严格按 Edge.a / Edge.b 的端点方向映射；不会对两个方向求平均、互换补缺或假定对称。',
      '标签比较不归一化字符串，只在多重集比较时忽略数组顺序；重复数量、大小写、空白均保留。',
      'met 与角色行存在性、sources 与事件 provenance 是不同语义，不纳入投票或冲突覆盖算法。',
      'fingerprint 为非加密 FNV-1a-32，仅用于合成审计输入变更提示，不证明来源真实性或抗篡改。',
      '没有真实脱敏存档 fixture；本报告不能建立真实旧档兼容性。',
    ],
    guarantees: {
      readsProductionStores: false,
      writesProductionStores: false,
      persistsNothing: true,
      emitsNoCommandsOrEvents: true,
      mintsNoRelationIds: true,
      resolvesNoConflictsAutomatically: true,
      authorizesNoMigration: true,
      claimsNoRealSaveCompatibility: true,
    },
  };
  return deepFreeze(report);
}

/** Classifies synthetic proof observations only; it cannot execute or commit a migration. */
export function classifySyntheticMigrationProofEvidence(
  input: SyntheticMigrationProofInput,
): { disposition: SyntheticMigrationProofDisposition; commitClaimAllowed: false; executionPermitted: false } {
  let disposition: SyntheticMigrationProofDisposition;
  if (!input.executionAttempted) disposition = 'NOT_EXECUTED';
  else if (input.readback === 'NOT_OBSERVED') disposition = 'OUTCOME_UNKNOWN';
  else if (input.rollbackAttempted) {
    disposition = input.readback === 'MATCH_SOURCE'
      ? 'ROLLBACK_STATE_READBACK_MATCHES_SOURCE'
      : 'ROLLBACK_UNVERIFIED';
  } else if (input.readback === 'MATCH_TARGET') disposition = 'APPLIED_CANDIDATE_NOT_COMMITTED';
  else if (input.readback === 'MATCH_SOURCE') disposition = 'SOURCE_STATE_STILL_OBSERVED';
  else disposition = 'READBACK_MISMATCH';
  return Object.freeze({ disposition, commitClaimAllowed: false, executionPermitted: false });
}

export const RELATIONSHIP_CONFLICT_READER_INVENTORY = deepFreeze([
  {
    path: 'services/authoritativeRelationshipService.ts', symbol: 'getRelationTypes', role: 'CHARACTER_ROW_READER',
    detail: '读取 Character.relationships；不从 Edge.tags 回填返回值。',
  },
  {
    path: 'domain/relationshipBonusRules.ts', symbol: 'getMarriageExclusivityError', role: 'DUAL_SOURCE_RULE_READER',
    detail: '婚姻排他校验同时读取 Character.relationships 与 RelationEdge.tags；保护男性可多妻、女性限一夫的现有规则。',
  },
  {
    path: 'services/abilityService.ts', symbol: 'spouseOrPartner', role: 'EDGE_TAG_READER',
    detail: '技能传授准入读取 Edge.tags 中的配偶/伴侣类字符串，并读取有方向的 affinity。',
  },
  {
    path: 'domain/characterPolicyRules.ts', symbol: 'assertCharacterRelationshipProjectionAllowed', role: 'CHARACTER_ROW_POLICY_READER',
    detail: '主角专属投影策略按关系行目标判断；空 type 行仍会触发目标链接检测，不可擅自丢弃。',
  },
  {
    path: 'services/characterPolicyService.ts', symbol: 'setCharacterProtagonistExclusive', role: 'CHARACTER_ROW_WRITER_AND_EDGE_CLEANUP',
    detail: '启用主角专属时分别清理两端 Character 行及 Edge；属于受保护政策事务副作用。',
  },
  {
    path: 'components/CharacterScreen.tsx', symbol: '添加关系类型', role: 'DRAFT_EDITOR',
    detail: '界面允许先写入 type 为空的编辑行；它不是已确认标签，迁移不能自动提升。',
  },
  {
    path: 'services/templateApplier.ts', symbol: 'applyConfirmedTemplateInternal', role: 'TEMPLATE_INGRESS',
    detail: '主角 AI payload 可携带 relationships/affinities；NPC relationToProtagonist 先写角色侧关系再调用 syncRelationshipPair；外层为 world.initialize 复合事务。',
  },
  {
    path: 'services/characterLifecycle.ts', symbol: 'createCharacterFromTempForm', role: 'CHARACTER_INGRESS',
    detail: '生成角色 payload 传入 _internal_addOrUpdateCharacter；外层 character.create 摘要并不包含完整关系字段。',
  },
  {
    path: 'services/actionHandler.ts', symbol: 'startGame', role: 'WORLD_INITIALIZE_INGRESS',
    detail: '开局分支接收 initialProtagonist 关系上下文；无模板路径会把 protagonist.relationships 转成双方初始 affinity 行，再统一执行关系边投影。',
  },
  {
    path: 'services/actionHandler.ts', symbol: 'processSimulationAction', role: 'AI_GENERATED_NPC_INGRESS',
    detail: '世界模拟返回的 newNpcs 作为完整对象 sanitize 后 upsert；事件摘要不展开对象内关系字段。',
  },
  {
    path: 'services/actionHandler.ts', symbol: '_ensureCharacterExists', role: 'PLACEHOLDER_CHARACTER_INGRESS',
    detail: '剧情占位角色仅由姓名/性别/isFollowed 建立；该路径本身没有显式关系 payload，不据此推断有关系字段。',
  },
  {
    path: 'services/factionIdentityService.ts', symbol: 'forgeCharacter', role: 'FACTION_NPC_INGRESS',
    detail: '势力人物生成将 forgeCharacter 的结果扩展后传入角色 upsert；关系字段是否由 Provider 生成须看实际 payload，当前不能由命令摘要证明。',
  },
  {
    path: 'stores/useCharacterStore.ts', symbol: '_internal_addOrUpdateCharacter', role: 'OPAQUE_CHARACTER_PAYLOAD',
    detail: '生产写入接收完整 Character payload，但命令参数摘要仅记录 displayName；事件摘要不能证明关系字段具体值。',
  },
] as const);

export const RELATIONSHIP_CONFLICT_REVIEW_GUARANTEES = deepFreeze({
  version: '20.61.5',
  productionIntegration: 'NONE',
  conflictResolution: 'MANUAL_EVIDENCE_REQUIRED',
  realSaveFixture: 'NOT_SUPPLIED',
  relationIdPolicy: 'NOT_ESTABLISHED',
  saveSchemaChanged: false,
  relationEdgeShapeChanged: false,
  gameplayRulesChanged: false,
  commitAllowed: false,
});
