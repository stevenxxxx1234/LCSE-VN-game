/**
 * V20.61.2 pure, caller-supplied snapshot analysis for relationship migration.
 *
 * This is deliberately a dry-run planner only. It never reads or writes Zustand,
 * storage, commands, transactions, or the DomainEventJournal. It reuses the
 * current pure projection and save-preflight normalizers so its findings remain
 * tied to the shipped compatibility semantics rather than a parallel rule set.
 */
import { normalizeAffinityRecords } from './affinityRules';
import { buildRelationshipPairProjections, type RelationshipProjectionInput } from './relationshipProjection';
import { normalizeRelationEdges, type NormalizedRelationEdge } from './persistentGraphPreflight';

export type RelationshipDryRunAction =
  | 'CREATE_FROM_CHARACTER_PROJECTION'
  | 'KEEP_MATCHED_EDGE'
  | 'KEEP_EDGE_WITH_PARTIAL_CHARACTER_PROJECTION'
  | 'KEEP_EDGE_PENDING_REVIEW'
  | 'PRUNE_ORPHAN_EDGE_CANDIDATE'
  | 'MANUAL_REVIEW'
  | 'REJECT_INVALID_EDGE'
  | 'REJECT_DUPLICATE_EDGE_PAIR';

export type RelationshipDryRunSeverity = 'INFO' | 'WARNING' | 'BLOCKING';
export type RelationshipSnapshotCoverageClaim = 'COMPLETE' | 'PARTIAL' | 'UNVERIFIED';

export interface RelationshipDryRunDiagnostic {
  code: string;
  severity: RelationshipDryRunSeverity;
  message: string;
  pairKey?: string;
  sourcePath?: string;
}

export interface RelationshipDryRunPairDecision {
  pairKey: string;
  a: string;
  b: string;
  action: RelationshipDryRunAction;
  reasons: readonly string[];
  projection?: {
    aToB?: number;
    bToA?: number;
    tags: readonly string[];
    met: true;
  };
  existingEdge?: {
    sourceKeys: readonly string[];
    id: string;
    aToB: number;
    bToA: number;
    tags: readonly string[];
    met: boolean;
    sources: readonly string[];
  };
}

export interface RelationshipDryRunEdgeDecision {
  sourceKey: string;
  action: 'NORMALIZE_CANDIDATE' | 'MANUAL_REVIEW' | 'PRUNE_ORPHAN_EDGE_CANDIDATE' | 'REJECT_INVALID_EDGE' | 'REJECT_DUPLICATE_EDGE_PAIR';
  pairKey?: string;
  message?: string;
  normalizedEdge?: {
    id: string;
    a: string;
    b: string;
    aToB: number;
    bToA: number;
    tags: readonly string[];
    met: boolean;
    sources: readonly string[];
  };
}

export interface RelationshipMigrationDryRunReport {
  version: '20.61.2';
  kind: 'SYNTHETIC_OR_CALLER_SNAPSHOT_READ_ONLY_DRY_RUN';
  sourceSemantics: {
    characterProjection: 'buildRelationshipPairProjections';
    affinityNormalization: 'normalizeAffinityRecords';
    edgeNormalization: 'normalizeRelationEdges';
    presentCharacterSet: 'ALL_SUPPLIED_CHARACTER_ENTITIES_INCLUDING_DECEASED';
  };
  guarantees: {
    readsStores: false;
    writesStores: false;
    persists: false;
    dispatchesCommands: false;
    emitsEvents: false;
    appliesMigration: false;
    mintsIds: false;
  };
  input: {
    characterCount: number;
    usableCharacterCount: number;
    characterSnapshotValid: boolean;
    characterSnapshotCoverage: RelationshipSnapshotCoverageClaim;
    edgeCount: number;
    edgeSnapshotValid: boolean;
    edgeSnapshotCoverage: RelationshipSnapshotCoverageClaim;
    absenceInferenceAllowed: boolean;
  };
  summary: {
    pairDecisionCount: number;
    edgeDecisionCount: number;
    createCandidates: number;
    keepMatched: number;
    keepPartial: number;
    keepPendingReview: number;
    orphanPruneCandidates: number;
    manualReview: number;
    rejectedInvalidEdges: number;
    rejectedDuplicatePairs: number;
    blockingDiagnostics: number;
  };
  pairDecisions: readonly RelationshipDryRunPairDecision[];
  edgeDecisions: readonly RelationshipDryRunEdgeDecision[];
  diagnostics: readonly RelationshipDryRunDiagnostic[];
  limitations: readonly string[];
}

interface SafeCharacter extends RelationshipProjectionInput {
  name: string;
}

interface ValidEdgeCandidate {
  sourceKey: string;
  pairKey: string;
  edge: NormalizedRelationEdge;
}

function isRecord(value: unknown): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function codeUnitCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Match the current RelationStore/preflight `Array.sort()` endpoint order. */
function canonicalEndpoints(a: string, b: string): [string, string] {
  const sorted = [a, b].sort();
  return [sorted[0], sorted[1]];
}

function pairKeyFor(a: string, b: string): string {
  const [left, right] = canonicalEndpoints(a, b);
  return JSON.stringify([left, right]);
}

function canonicalTagSet(values: readonly string[]): string[] {
  return [...new Set(values)].sort(codeUnitCompare);
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

function diagnostic(
  diagnostics: RelationshipDryRunDiagnostic[],
  code: string,
  severity: RelationshipDryRunSeverity,
  message: string,
  pairKey?: string,
  sourcePath?: string,
): void {
  diagnostics.push({ code, severity, message, ...(pairKey ? { pairKey } : {}), ...(sourcePath ? { sourcePath } : {}) });
}

function countAction<T extends { action: string }>(rows: readonly T[], action: string): number {
  return rows.filter(row => row.action === action).length;
}

/**
 * Analyze a supplied in-memory snapshot and return a deterministic dry-run.
 * The input must represent all currently present Character entities (including
 * deceased entities), not merely the list of living NPCs.
 */
export function buildRelationshipMigrationDryRun(input: {
  characters: unknown;
  relationEdges: unknown;
  /**
   * Completeness is an explicit caller assertion, not something that can be
   * inferred from a syntactically valid array/object. Without COMPLETE, absence
   * of an edge or Character is not evidence that it does not exist.
   */
  snapshotCoverage?: {
    characters?: RelationshipSnapshotCoverageClaim;
    relationEdges?: RelationshipSnapshotCoverageClaim;
  };
}): RelationshipMigrationDryRunReport {
  const diagnostics: RelationshipDryRunDiagnostic[] = [];
  const pairIssues = new Map<string, string[]>();
  const blockedCharacterNames = new Set<string>();
  const pairProjections = new Map<string, ReturnType<typeof buildRelationshipPairProjections>[number]>();
  const ambiguousProjectionPairs = new Set<string>();
  const pairEdges = new Map<string, ValidEdgeCandidate[]>();
  const edgeDecisions: RelationshipDryRunEdgeDecision[] = [];

  const addPairIssue = (key: string, reason: string) => {
    const reasons = pairIssues.get(key) || [];
    if (!reasons.includes(reason)) reasons.push(reason);
    pairIssues.set(key, reasons);
  };

  let characterSnapshotValid = Array.isArray(input?.characters);
  if (!characterSnapshotValid) {
    diagnostic(diagnostics, 'CHARACTER_SNAPSHOT_INVALID', 'BLOCKING', 'characters 必须是调用方提供的完整 Character 实体数组。');
  }
  const rawCharacters = Array.isArray(input?.characters) ? input.characters : [];
  const isCoverageClaim = (value: unknown): value is RelationshipSnapshotCoverageClaim =>
    value === 'COMPLETE' || value === 'PARTIAL' || value === 'UNVERIFIED';
  const suppliedCoverage = isRecord(input?.snapshotCoverage) ? input.snapshotCoverage : {};
  const characterSnapshotCoverage = isCoverageClaim(suppliedCoverage.characters)
    ? suppliedCoverage.characters : 'UNVERIFIED';
  const edgeSnapshotCoverage = isCoverageClaim(suppliedCoverage.relationEdges)
    ? suppliedCoverage.relationEdges : 'UNVERIFIED';
  if (input?.snapshotCoverage !== undefined && !isRecord(input.snapshotCoverage)) {
    diagnostic(diagnostics, 'SNAPSHOT_COVERAGE_CLAIM_INVALID', 'BLOCKING', 'snapshotCoverage 必须是显式的完整性声明对象。');
  }
  if (suppliedCoverage.characters !== undefined && !isCoverageClaim(suppliedCoverage.characters)) {
    diagnostic(diagnostics, 'CHARACTER_SNAPSHOT_COVERAGE_CLAIM_INVALID', 'BLOCKING', 'characters 完整性声明只能是 COMPLETE、PARTIAL 或 UNVERIFIED。');
  }
  if (suppliedCoverage.relationEdges !== undefined && !isCoverageClaim(suppliedCoverage.relationEdges)) {
    diagnostic(diagnostics, 'EDGE_SNAPSHOT_COVERAGE_CLAIM_INVALID', 'BLOCKING', 'relationEdges 完整性声明只能是 COMPLETE、PARTIAL 或 UNVERIFIED。');
  }
  let characterSnapshotComplete = false;
  const nameCounts = new Map<string, number>();
  for (const raw of rawCharacters) {
    if (isRecord(raw) && typeof raw.name === 'string' && raw.name.trim()) {
      nameCounts.set(raw.name, (nameCounts.get(raw.name) || 0) + 1);
    }
  }
  for (const [name, count] of nameCounts) {
    if (count > 1) {
      characterSnapshotValid = false;
      blockedCharacterNames.add(name);
      diagnostic(diagnostics, 'DUPLICATE_CHARACTER_DISPLAY_NAME', 'BLOCKING', `角色显示名称“${name}”出现 ${count} 次，当前名称键无法唯一锚定关系端点。`);
    }
  }

  const presentNames = new Set<string>(nameCounts.keys());
  const safeCharacters: SafeCharacter[] = [];
  for (let index = 0; index < rawCharacters.length; index += 1) {
    const raw = rawCharacters[index];
    const sourcePath = `characters[${index}]`;
    if (!isRecord(raw) || typeof raw.name !== 'string' || !raw.name.trim()) {
      characterSnapshotValid = false;
      diagnostic(diagnostics, 'CHARACTER_ROW_INVALID', 'BLOCKING', '角色行缺少有效 name，不能用该行构建关系端点。', undefined, sourcePath);
      continue;
    }
    const name = raw.name;
    if (name.includes('::')) {
      characterSnapshotValid = false;
      blockedCharacterNames.add(name);
      diagnostic(diagnostics, 'CHARACTER_NAME_RESERVED_SEPARATOR', 'BLOCKING', `角色名“${name}”包含关系键保留分隔符 ::，当前存档关系键无法无歧义表示。`, undefined, sourcePath);
      continue;
    }
    if (blockedCharacterNames.has(name)) continue;
    if (name !== name.trim()) {
      characterSnapshotValid = false;
      blockedCharacterNames.add(name);
      diagnostic(diagnostics, 'CHARACTER_NAME_WHITESPACE', 'BLOCKING', `角色名“${name}”包含首尾空白；当前关系键按原始名称匹配，不会自动改名。`, undefined, sourcePath);
      continue;
    }

    const affinityRows = raw.affinities == null ? [] : raw.affinities;
    const safeAffinityRows: unknown[] = [];
    const affinityByTarget = new Map<string, number[]>();
    if (!Array.isArray(affinityRows)) {
      blockedCharacterNames.add(name);
      diagnostic(diagnostics, 'AFFINITY_COLLECTION_INVALID', 'BLOCKING', `角色“${name}”的 affinities 不是数组，无法判断其方向好感投影。`, undefined, `${sourcePath}.affinities`);
    } else {
      affinityRows.forEach((row: any, rowIndex: number) => {
        const rowPath = `${sourcePath}.affinities[${rowIndex}]`;
        const target = String(row?.targetName ?? '').trim();
        if (!target) {
          diagnostic(diagnostics, 'AFFINITY_TARGET_EMPTY', 'WARNING', '空 targetName 会被现有 affinity 规范化跳过。', undefined, rowPath);
          return;
        }
        if (target.includes('::')) {
          const key = pairKeyFor(name, target);
          addPairIssue(key, `好感目标“${target}”包含关系键保留分隔符 ::。`);
          diagnostic(diagnostics, 'AFFINITY_TARGET_RESERVED_SEPARATOR', 'BLOCKING', `好感目标“${target}”包含关系键保留分隔符 ::。`, key, rowPath);
          return;
        }
        if (target === name) {
          const key = pairKeyFor(name, target);
          addPairIssue(key, '自我好感引用不能形成关系边。');
          diagnostic(diagnostics, 'SELF_AFFINITY_REFERENCE', 'BLOCKING', `角色“${name}”引用自身好感。`, key, rowPath);
          return;
        }
        if (!presentNames.has(target)) {
          const key = pairKeyFor(name, target);
          addPairIssue(key, `好感目标“${target}”不在本次提供的 Character 实体集合中。`);
          diagnostic(diagnostics, 'DANGLING_AFFINITY_TARGET', 'WARNING', `好感目标“${target}”不在当前 Character 实体集合中；不自动删除角色侧记录。`, key, rowPath);
        }
        if (typeof row?.affinityValue !== 'number' || !Number.isFinite(row.affinityValue)) {
          const key = pairKeyFor(name, target);
          addPairIssue(key, `角色“${name}”对“${target}”的 affinityValue 无效。`);
          diagnostic(diagnostics, 'AFFINITY_VALUE_INVALID', 'BLOCKING', '现有 normalizeAffinityRecords 会拒绝非有限数值；不会用投影函数的跳过行为掩盖该错误。', key, rowPath);
          return;
        }
        const values = affinityByTarget.get(target) || [];
        values.push(row.affinityValue);
        affinityByTarget.set(target, values);
        safeAffinityRows.push(row);
      });
      for (const [target, values] of affinityByTarget) {
        if (values.length > 1) {
          const distinct = [...new Set(values)];
          const key = pairKeyFor(name, target);
          if (distinct.length > 1) {
            addPairIssue(key, `角色“${name}”对“${target}”存在相互冲突的重复 affinity 行。`);
            diagnostic(diagnostics, 'AFFINITY_DUPLICATE_VALUE_CONFLICT', 'BLOCKING', `重复 affinity 值为 ${values.join(', ')}；现有规范化是 last-row-wins，但 dry-run 不替用户选择。`, key, `${sourcePath}.affinities`);
          } else {
            diagnostic(diagnostics, 'AFFINITY_DUPLICATE_IDENTICAL_ROWS', 'WARNING', `角色“${name}”对“${target}”有相同值的重复 affinity 行；现有规范化会按目标折叠。`, key, `${sourcePath}.affinities`);
          }
        }
      }
    }

    const relationshipRows = raw.relationships == null ? [] : raw.relationships;
    const safeRelationshipRows: unknown[] = [];
    if (!Array.isArray(relationshipRows)) {
      blockedCharacterNames.add(name);
      diagnostic(diagnostics, 'RELATIONSHIP_COLLECTION_INVALID', 'BLOCKING', `角色“${name}”的 relationships 不是数组，不能判断角色侧关系类型。`, undefined, `${sourcePath}.relationships`);
    } else {
      relationshipRows.forEach((row: any, rowIndex: number) => {
        const rowPath = `${sourcePath}.relationships[${rowIndex}]`;
        const target = row?.with;
        const tag = typeof row?.type === 'string' ? row.type.trim() : '';
        if (typeof target !== 'string' || !target || !tag) {
          diagnostic(diagnostics, 'RELATIONSHIP_ROW_INCOMPLETE', 'WARNING', '缺少有效 with/type 的角色侧关系行不会投影为关系标签。', undefined, rowPath);
          return;
        }
        if (target.includes('::')) {
          const key = pairKeyFor(name, target);
          addPairIssue(key, `关系目标“${target}”包含关系键保留分隔符 ::。`);
          diagnostic(diagnostics, 'RELATIONSHIP_TARGET_RESERVED_SEPARATOR', 'BLOCKING', `关系目标“${target}”包含关系键保留分隔符 ::。`, key, rowPath);
          return;
        }
        if (target === name) {
          const key = pairKeyFor(name, target);
          addPairIssue(key, '自我关系标签不能形成关系边。');
          diagnostic(diagnostics, 'SELF_RELATIONSHIP_REFERENCE', 'BLOCKING', `角色“${name}”存在指向自身的关系标签。`, key, rowPath);
          return;
        }
        if (!presentNames.has(target)) {
          const key = pairKeyFor(name, target);
          addPairIssue(key, `关系目标“${target}”不在本次提供的 Character 实体集合中。`);
          diagnostic(diagnostics, 'DANGLING_RELATIONSHIP_TARGET', 'WARNING', `关系目标“${target}”不在当前 Character 实体集合中；不自动删除角色侧关系行。`, key, rowPath);
        }
        safeRelationshipRows.push(row);
      });
    }

    let normalizedAffinities: unknown[] = [];
    try {
      normalizedAffinities = normalizeAffinityRecords(safeAffinityRows);
    } catch (error) {
      blockedCharacterNames.add(name);
      diagnostic(diagnostics, 'AFFINITY_NORMALIZATION_REJECTED', 'BLOCKING', error instanceof Error ? error.message : String(error), undefined, `${sourcePath}.affinities`);
    }
    safeCharacters.push({
      name,
      affinities: normalizedAffinities as SafeCharacter['affinities'],
      relationships: safeRelationshipRows as SafeCharacter['relationships'],
    });
  }

  characterSnapshotComplete = characterSnapshotValid && characterSnapshotCoverage === 'COMPLETE';

  // A malformed collection makes every pair involving that Character uncertain.
  const projections = buildRelationshipPairProjections(safeCharacters);
  for (const projection of projections) {
    const key = pairKeyFor(projection.a, projection.b);
    if (pairProjections.has(key) || ambiguousProjectionPairs.has(key)) {
      pairProjections.delete(key);
      ambiguousProjectionPairs.add(key);
      addPairIssue(key, '多个角色侧投影经现有 localeCompare 排序后形成不同顺序，但落入同一存档 code-unit 端点键；不能安全选择其中一个方向映射。');
      diagnostic(
        diagnostics,
        'LOCALE_SORT_PROJECTION_KEY_COLLISION',
        'BLOCKING',
        '角色侧投影排序与 RelationStore code-unit 键排序对 Unicode 等价/排序相等端点产生键碰撞；保留为人工复核，不合并或规范化名称。',
        key,
      );
      continue;
    }
    pairProjections.set(key, projection);
  }
  for (const name of blockedCharacterNames) {
    for (const otherName of presentNames) {
      if (otherName !== name) addPairIssue(pairKeyFor(name, otherName), `角色“${name}”存在未解决的来源或身份歧义。`);
    }
  }

  const rawEdges = input?.relationEdges;
  const edgeSnapshotValid = isRecord(rawEdges);
  if (!edgeSnapshotValid) {
    diagnostic(diagnostics, 'EDGE_SNAPSHOT_INVALID', 'BLOCKING', 'relationEdges 必须是调用方提供的对象快照；不能将缺失快照推断为空关系图。');
  }
  let edgeSnapshotComplete = edgeSnapshotValid && edgeSnapshotCoverage === 'COMPLETE';
  if (characterSnapshotValid && !characterSnapshotComplete) {
    diagnostic(
      diagnostics,
      characterSnapshotCoverage === 'PARTIAL' ? 'CHARACTER_SNAPSHOT_PARTIAL' : 'CHARACTER_SNAPSHOT_COMPLETENESS_UNVERIFIED',
      'BLOCKING',
      characterSnapshotCoverage === 'PARTIAL'
        ? 'Character 快照被标记为 PARTIAL；不能根据未出现的角色或关系投影推断其不存在。'
        : 'Character 快照没有调用方 COMPLETE 声明；语法有效不等于实体集合完整。',
    );
  }
  if (edgeSnapshotValid && !edgeSnapshotComplete) {
    diagnostic(
      diagnostics,
      edgeSnapshotCoverage === 'PARTIAL' ? 'EDGE_SNAPSHOT_PARTIAL' : 'EDGE_SNAPSHOT_COMPLETENESS_UNVERIFIED',
      'BLOCKING',
      edgeSnapshotCoverage === 'PARTIAL'
        ? 'RelationEdge 快照被标记为 PARTIAL；不能根据未出现的边推断其不存在。'
        : 'RelationEdge 快照没有调用方 COMPLETE 声明；空对象或缺少条目不构成完整关系图证明。',
    );
  }
  const entries = edgeSnapshotValid ? Object.entries(rawEdges) : [];
  const validEdges: ValidEdgeCandidate[] = [];
  for (const [sourceKey, rawEdge] of entries) {
    try {
      const normalized = normalizeRelationEdges({ [sourceKey]: rawEdge }, `关系边 ${sourceKey}`);
      const edge = Object.values(normalized)[0];
      const key = pairKeyFor(edge.a, edge.b);
      validEdges.push({ sourceKey, pairKey: key, edge });
      edgeDecisions.push({
        sourceKey,
        pairKey: key,
        action: 'NORMALIZE_CANDIDATE',
        normalizedEdge: {
          id: edge.id, a: edge.a, b: edge.b, aToB: edge.aToB, bToA: edge.bToA,
          tags: [...edge.tags], met: edge.met, sources: [...edge.sources],
        },
      });
    } catch (error) {
      const raw = isRecord(rawEdge) ? rawEdge : {};
      const a = typeof raw.a === 'string' ? raw.a : '';
      const b = typeof raw.b === 'string' ? raw.b : '';
      const key = a && b && a !== b ? pairKeyFor(a, b) : undefined;
      edgeDecisions.push({ sourceKey, action: 'REJECT_INVALID_EDGE', ...(key ? { pairKey: key } : {}), message: error instanceof Error ? error.message : String(error) });
      diagnostic(diagnostics, 'EDGE_NORMALIZATION_REJECTED', 'BLOCKING', error instanceof Error ? error.message : String(error), key, `relationEdges[${JSON.stringify(sourceKey)}]`);
      if (key) addPairIssue(key, '现存边未通过当前保存预检规范化，不能安全覆盖或创建同一对端点。');
    }
  }

  for (const candidate of validEdges) {
    const rows = pairEdges.get(candidate.pairKey) || [];
    rows.push(candidate);
    pairEdges.set(candidate.pairKey, rows);
  }
  for (const [key, rows] of pairEdges) {
    if (rows.length > 1) {
      addPairIssue(key, '多条存档边规范化后指向同一端点对；当前 preflight 会拒绝重复关系边。');
      for (const row of rows) {
        const decision = edgeDecisions.find(item => item.sourceKey === row.sourceKey);
        if (decision) decision.action = 'REJECT_DUPLICATE_EDGE_PAIR';
      }
      diagnostic(diagnostics, 'DUPLICATE_CANONICAL_EDGE_PAIR', 'BLOCKING', `关系端点对 ${key} 有 ${rows.length} 条原始边，规范化后会重复。`, key);
    }
  }

  if (edgeDecisions.some(item => item.action === 'REJECT_INVALID_EDGE')) {
    edgeSnapshotComplete = false;
    diagnostic(
      diagnostics,
      'EDGE_SNAPSHOT_CONTAINS_INVALID_ROWS',
      'BLOCKING',
      '至少一条关系边无法识别或规范化；在修复该输入快照前，不对其他未出现端点对生成创建候选。',
    );
  }

  const allPairKeys = new Set<string>([...pairProjections.keys(), ...pairEdges.keys(), ...pairIssues.keys()]);
  const pairDecisions: RelationshipDryRunPairDecision[] = [];
  for (const key of [...allPairKeys].sort(codeUnitCompare)) {
    const projection = pairProjections.get(key);
    const edges = pairEdges.get(key) || [];
    const reasons = [...(pairIssues.get(key) || [])];
    const existingCandidate = edges.length === 1 ? edges[0] : undefined;
    const edge = existingCandidate?.edge;
    const pairNames = projection
      ? canonicalEndpoints(projection.a, projection.b)
      : edge ? [edge.a, edge.b] as [string, string]
      : JSON.parse(key) as [string, string];
    let action: RelationshipDryRunAction;

    if (edges.length > 1) {
      action = 'REJECT_DUPLICATE_EDGE_PAIR';
    } else if (!edgeSnapshotValid) {
      action = 'MANUAL_REVIEW';
      reasons.push('关系边快照无效或缺失，不能判定该对是否已有边。');
    } else if (!characterSnapshotValid) {
      action = 'MANUAL_REVIEW';
      reasons.push('Character 快照存在无法识别的行，不能安全判断边是否孤立或角色侧投影是否完整。');
    } else if (reasons.length > 0) {
      action = 'MANUAL_REVIEW';
    } else if (edge && (!presentNames.has(edge.a) || !presentNames.has(edge.b))) {
      if (!characterSnapshotComplete || !edgeSnapshotComplete) {
        action = 'MANUAL_REVIEW';
        reasons.push('边端点未出现在完整、可规范化的双侧快照中；任一快照未达到 COMPLETE 均不能生成孤立裁剪候选。');
      } else {
        action = 'PRUNE_ORPHAN_EDGE_CANDIDATE';
      }
    } else if (edge && projection) {
      const projectionAtoB = projection.a === edge.a ? projection.aToB : projection.bToA;
      const projectionBtoA = projection.a === edge.a ? projection.bToA : projection.aToB;
      const projectedTags = canonicalTagSet(projection.tags);
      const edgeTags = canonicalTagSet(edge.tags);
      const mismatches: string[] = [];
      if (JSON.stringify(projectedTags) !== JSON.stringify(edgeTags)) mismatches.push('Character.relationships 投影标签与 RelationEdge.tags 不一致；若将历史全量 Character projection 直接作用于现存 Edge，角色侧标签数组会覆盖边标签；当前生产 full bootstrap 只在 RelationStore.reset 后用于新世界初始化，运行时 affinity delta 不覆盖已有 Edge.tags。');
      if (projectionAtoB !== undefined && projectionAtoB !== edge.aToB) mismatches.push(`角色侧 ${edge.a}→${edge.b} 好感 ${projectionAtoB} 与边值 ${edge.aToB} 不一致。`);
      if (projectionBtoA !== undefined && projectionBtoA !== edge.bToA) mismatches.push(`角色侧 ${edge.b}→${edge.a} 好感 ${projectionBtoA} 与边值 ${edge.bToA} 不一致。`);
      if (edge.met !== projection.met) mismatches.push('RelationEdge.met 与角色侧相识投影不一致；若将历史 full projection 作用于已有 Edge，角色侧有效链接会投影为 met=true；当前生产全量 bootstrap 仅在 world.initialize reset 后执行，运行时 affinity delta 保留已有 Edge.met。');
      if (mismatches.length) {
        action = 'MANUAL_REVIEW';
        reasons.push(...mismatches);
      } else if (projectionAtoB === undefined || projectionBtoA === undefined) {
        action = 'KEEP_EDGE_WITH_PARTIAL_CHARACTER_PROJECTION';
        reasons.push('至少一个方向没有角色侧 affinity 行；运行时 affinity delta 不更新未变化/缺失的方向，dry-run 保留其现值；新 Edge bootstrap 只为当前投影中已定义的方向写值。');
      } else {
        action = 'KEEP_MATCHED_EDGE';
        reasons.push('角色侧投影与规范化关系边在当前可观察字段上匹配。');
      }
    } else if (edge && !projection) {
      if (!characterSnapshotComplete) {
        action = 'MANUAL_REVIEW';
        reasons.push('当前 Character 快照未声明 COMPLETE；不能断言该边在完整角色侧没有对应投影。');
      } else {
        action = 'KEEP_EDGE_PENDING_REVIEW';
        reasons.push('两个端点都存在，但完整角色快照中没有对应投影；当前运行时 affinity delta 不会仅因缺少 Character 投影而删除既有 Edge，仍需人工审查其来源。');
      }
    } else if (!edge && projection) {
      if (!characterSnapshotComplete || !edgeSnapshotComplete) {
        action = 'MANUAL_REVIEW';
        reasons.push('当前双侧快照未同时达到 COMPLETE；不能断言该端点对不存在现有边或据此生成创建候选。');
      } else {
        action = 'CREATE_FROM_CHARACTER_PROJECTION';
        reasons.push('完整边快照中不存在该端点对；角色侧投影可作为 world.initialize bootstrap 或运行时 changed-affinity 缺 Edge bootstrap 的候选，但不在本函数中执行。');
      }
    } else {
      action = 'MANUAL_REVIEW';
      reasons.push('未能从输入快照建立安全的边或角色侧投影。');
    }

    const normalizedProjection = projection ? (() => {
      const [a, b] = pairNames as [string, string];
      return {
        aToB: projection.a === a ? projection.aToB : projection.bToA,
        bToA: projection.a === a ? projection.bToA : projection.aToB,
        tags: [...canonicalTagSet(projection.tags)],
        met: true as const,
      };
    })() : undefined;
    pairDecisions.push({
      pairKey: key,
      a: pairNames[0],
      b: pairNames[1],
      action,
      reasons,
      ...(normalizedProjection ? { projection: normalizedProjection } : {}),
      ...(edge ? { existingEdge: {
        sourceKeys: edges.map(candidate => candidate.sourceKey).sort(codeUnitCompare),
        id: edge.id, aToB: edge.aToB, bToA: edge.bToA,
        tags: [...edge.tags], met: edge.met, sources: [...edge.sources],
      } } : {}),
    });
  }

  for (const candidate of validEdges) {
    const pairRows = pairEdges.get(candidate.pairKey) || [];
    if (pairRows.length > 1) continue;
    const decision = pairDecisions.find(row => row.pairKey === candidate.pairKey);
    if (decision?.action === 'PRUNE_ORPHAN_EDGE_CANDIDATE') {
      const edgeDecision = edgeDecisions.find(row => row.sourceKey === candidate.sourceKey);
      if (edgeDecision) edgeDecision.action = 'PRUNE_ORPHAN_EDGE_CANDIDATE';
    }
  }

  diagnostics.sort((a, b) => codeUnitCompare(a.code, b.code)
    || codeUnitCompare(a.pairKey || '', b.pairKey || '')
    || codeUnitCompare(a.sourcePath || '', b.sourcePath || ''));
  edgeDecisions.sort((a, b) => codeUnitCompare(a.sourceKey, b.sourceKey));
  pairDecisions.sort((a, b) => codeUnitCompare(a.pairKey, b.pairKey));

  const summary = {
    pairDecisionCount: pairDecisions.length,
    edgeDecisionCount: edgeDecisions.length,
    createCandidates: countAction(pairDecisions, 'CREATE_FROM_CHARACTER_PROJECTION'),
    keepMatched: countAction(pairDecisions, 'KEEP_MATCHED_EDGE'),
    keepPartial: countAction(pairDecisions, 'KEEP_EDGE_WITH_PARTIAL_CHARACTER_PROJECTION'),
    keepPendingReview: countAction(pairDecisions, 'KEEP_EDGE_PENDING_REVIEW'),
    orphanPruneCandidates: countAction(pairDecisions, 'PRUNE_ORPHAN_EDGE_CANDIDATE'),
    manualReview: countAction(pairDecisions, 'MANUAL_REVIEW'),
    rejectedInvalidEdges: countAction(edgeDecisions, 'REJECT_INVALID_EDGE'),
    rejectedDuplicatePairs: countAction(pairDecisions, 'REJECT_DUPLICATE_EDGE_PAIR'),
    blockingDiagnostics: diagnostics.filter(item => item.severity === 'BLOCKING').length,
  };

  return deepFreeze({
    version: '20.61.2',
    kind: 'SYNTHETIC_OR_CALLER_SNAPSHOT_READ_ONLY_DRY_RUN',
    sourceSemantics: {
      characterProjection: 'buildRelationshipPairProjections',
      affinityNormalization: 'normalizeAffinityRecords',
      edgeNormalization: 'normalizeRelationEdges',
      presentCharacterSet: 'ALL_SUPPLIED_CHARACTER_ENTITIES_INCLUDING_DECEASED',
    },
    guarantees: {
      readsStores: false, writesStores: false, persists: false,
      dispatchesCommands: false, emitsEvents: false, appliesMigration: false, mintsIds: false,
    },
    input: {
      characterCount: rawCharacters.length,
      usableCharacterCount: safeCharacters.length,
      characterSnapshotValid,
      characterSnapshotCoverage,
      edgeCount: entries.length,
      edgeSnapshotValid,
      edgeSnapshotCoverage,
      absenceInferenceAllowed: characterSnapshotComplete && edgeSnapshotComplete,
    },
    summary,
    pairDecisions,
    edgeDecisions,
    diagnostics,
    limitations: [
      '本次输入必须由调用方提供；该模块不会读取真实 Store、浏览器存档或 DomainEventJournal。',
      '只有调用方显式将 Character 与 RelationEdge 快照都标记为 COMPLETE，才会生成创建/孤立裁剪候选；该声明仍是调用方保证，不是本模块独立证明。',
      'PARTIAL 或 UNVERIFIED 快照中未出现的角色/边/投影一律不能被推断为不存在；含无法规范化边行的边快照也禁止产生创建候选。',
      '当前仓库未包含真实旧游戏存档 fixture；测试使用明确标记的 synthetic fixture，不宣称真实旧档迁移兼容已验证。',
      'Character 端点仍按显示名称解析；重复名称、缺失实体、改名后历史端点、Unicode locale-sort/code-unit key collision 和分隔符碰撞不能自动解决。',
      'RelationEdge.sources 是短标签，不是 sourceEventId、提交证明或完整历史来源。',
      '任何差异、重复冲突或缺少一侧投影的情况都不能据此判定哪一侧拥有最终权威；本报告不自动覆盖。',
      'PRUNE_ORPHAN_EDGE_CANDIDATE 仅描述当前同步函数的候选行为；本 dry-run 不实际删除边或角色侧悬空记录。',
    ],
  });
}
