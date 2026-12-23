import { validateGoalContract, type GoalContract, type GoalVerdict } from './goalContract';
import { validateEventTask, type EventTask } from './eventTask';
import { validateTransitionSpecification, type TransitionSpecification } from './transitionSpecification';

/**
 * V20.65 generic Game-LCSE runtime contracts.
 * These contracts deliberately know nothing about React, Zustand, AI providers,
 * a particular business domain, or the LCSE Middleware's database schema.
 */
export const GAME_LCSE_RUNTIME_SCHEMA_VERSION = 1 as const;
export type LcseRiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type LcseEvidenceSourceKind =
  | 'AUTHORITATIVE_STORE'
  | 'AUTHORITATIVE_READBACK'
  | 'DOMAIN_EVENT'
  | 'TRANSACTION_RECEIPT'
  | 'RULE_EVALUATOR'
  | 'PLAYER_INPUT'
  | 'NPC_REPORT'
  | 'AI_PROPOSAL'
  | 'EXTERNAL_REFERENCE';
export type LcseEvidenceTrust = 'AUTHORITATIVE' | 'DETERMINISTIC_DERIVED' | 'UNVERIFIED' | 'SYNTHETIC_TEST_ONLY';
export type LcseRuleLayer = 0 | 1 | 2 | 3 | 4 | 5;

export interface CanonicalStructureRef {
  structureId: string;
  structureType: string;
  schemaVersion: number;
  lifecycleStatus: string;
  /** null means this structure has no independent version source. */
  entityVersion: number | null;
  /** WORLD is a shared optimistic boundary, not a fabricated entity version. */
  versionScope: 'ENTITY' | 'WORLD' | 'NONE';
  owner: string;
}

export interface CanonicalStructureEntry extends CanonicalStructureRef {
  /** Only domain-approved, JSON-safe fields needed by this operation are included. */
  payload: Record<string, unknown>;
  sourceRef: string;
}

export interface CanonicalStructureSnapshot {
  schemaVersion: typeof GAME_LCSE_RUNTIME_SCHEMA_VERSION;
  snapshotId: string;
  canonicalizerId: string;
  canonicalizerVersion: string;
  capturedAt: number;
  worldTime: number;
  worldVersion: number;
  structures: readonly CanonicalStructureEntry[];
  completeness: 'CLOSED_FOR_OPERATION_SCOPE' | 'PARTIAL' | 'OPEN_WORLD';
  missingStructureRefs: readonly string[];
  limitations: readonly string[];
}

export interface LcseRuleEvaluation {
  ruleId: string;
  predicateRefId: string;
  layer: LcseRuleLayer;
  ruleRef: string;
  description: string;
  expectedVerdict: 'TRUE' | 'FALSE';
  observedVerdict: GoalVerdict;
  evidenceRefs: readonly string[];
  deterministic: true;
}

export interface RuleProtocol {
  schemaVersion: typeof GAME_LCSE_RUNTIME_SCHEMA_VERSION;
  protocolId: string;
  protocolVersion: string;
  goalId: string;
  goalVersion: number;
  eventId: string;
  transitionId: string;
  snapshotId: string;
  rules: readonly LcseRuleEvaluation[];
  overallVerdict: GoalVerdict;
  unresolvedRuleIds: readonly string[];
  conflictRuleIds: readonly string[];
}

export interface LcseEvidenceNode {
  evidenceId: string;
  predicateRefId: string;
  sourceKind: LcseEvidenceSourceKind;
  sourceRef: string;
  sourceVersion: string;
  scope: string;
  observedAt: number;
  expiresAt?: number;
  owner: string;
  trust: LcseEvidenceTrust;
  verdict: GoalVerdict;
  /** AI and user assertions are always non-authoritative until resolved elsewhere. */
  resolvesPredicate: boolean;
}

export interface EvidenceGraph {
  schemaVersion: typeof GAME_LCSE_RUNTIME_SCHEMA_VERSION;
  graphId: string;
  goalId: string;
  goalVersion: number;
  eventId: string;
  snapshotId: string;
  nodes: readonly LcseEvidenceNode[];
  edges: readonly { evidenceId: string; predicateRefId: string }[];
  closureVerdict: GoalVerdict;
  unresolvedPredicateRefs: readonly string[];
  conflictingPredicateRefs: readonly string[];
}

export interface GameSiroperation {
  operationId: string;
  operationType: string;
  executorKey: string;
  actorId: string;
  targetRefs: readonly string[];
  input: Record<string, unknown>;
  preconditionRefs: readonly string[];
  invariantRefs: readonly string[];
  postconditionRefs: readonly string[];
  idempotencyKey: string;
  riskLevel: LcseRiskLevel;
}

export interface GameSIRProgram {
  schemaVersion: typeof GAME_LCSE_RUNTIME_SCHEMA_VERSION;
  sirVersion: '1.0';
  programId: string;
  goalId: string;
  goalVersion: number;
  eventId: string;
  eventVersion: number;
  transitionId: string;
  transitionVersion: number;
  sourceSnapshotId: string;
  sourceWorldVersion: number;
  operationType: string;
  riskLevel: LcseRiskLevel;
  executionMode: 'READ_ONLY' | 'ATOMIC' | 'SAGA';
  operations: readonly GameSiroperation[];
  dependencyEdges: readonly { fromOperationId: string; toOperationId: string }[];
  expectedPredicateRefs: readonly string[];
  requiredEvidenceIds: readonly string[];
}

export interface LcseAuthorizationRequest {
  principalId: string;
  activePrincipalId: string;
  principalKind: 'PLAYER' | 'NPC' | 'SYSTEM';
  actorId: string;
  operationType: string;
  targetStructureIds: readonly string[];
  goalId: string;
  goalVersion: number;
  eventId: string;
  transitionId: string;
  transitionVersion: number;
  sirProgramId: string;
  snapshotId: string;
  worldVersion: number;
  entityVersions: Readonly<Record<string, number>>;
  idempotencyKey: string;
  policyRef: string;
  policyVerdict: GoalVerdict;
  evidenceVerdict: GoalVerdict;
  snapshotFresh: boolean;
  riskLevel: LcseRiskLevel;
}

export interface LcseIndependentCheck {
  checkerRef: string;
  checkedAt: number;
  snapshotId: string;
  worldVersion: number;
  verdict: GoalVerdict;
  independentlyReRead: boolean;
  checkedPredicateRefs: readonly string[];
  evidenceRefs: readonly string[];
  limitations: readonly string[];
}

export interface LcseExecutionReceipt {
  receiptId: string;
  operationType: string;
  commandId: string;
  commandEventId: string;
  transactionId: string | null;
  status: 'COMMITTED' | 'ROLLED_BACK' | 'OUTCOME_UNKNOWN' | 'REJECTED';
  worldVersionBefore: number;
  worldVersionAfter: number;
  occurredAt: number;
  idempotentReplay: boolean;
  source: 'GAME_DOMAIN_EXECUTOR';
}

export interface LcseReadbackObservation {
  predicateRefId: string;
  verdict: GoalVerdict;
  evidenceId: string;
  sourceKind: 'AUTHORITATIVE_READBACK' | 'DOMAIN_EVENT' | 'TRANSACTION_RECEIPT';
  sourceRef: string;
  sourceVersion: string;
  scope: string;
  owner: string;
}

export interface LcseReadbackReport {
  reportId: string;
  operationType: string;
  goalId: string;
  goalVersion: number;
  eventId: string;
  snapshotId: string;
  receiptId: string;
  commandEventId: string;
  transactionId: string | null;
  readAt: number;
  worldVersion: number;
  observations: readonly LcseReadbackObservation[];
  verdict: GoalVerdict;
  unresolvedPredicateRefs: readonly string[];
  contradictoryPredicateRefs: readonly string[];
}

export interface LcsePreparedOperation {
  goalContract: GoalContract;
  eventTask: EventTask;
  transitionSpecification: TransitionSpecification;
  snapshot: CanonicalStructureSnapshot;
  ruleProtocol: RuleProtocol;
  evidenceGraph: EvidenceGraph;
  sirProgram: GameSIRProgram;
  authorization: LcseAuthorizationRequest;
}

export interface LcsePreparedValidationReport {
  valid: boolean;
  verdict: GoalVerdict;
  blockers: readonly string[];
  warnings: readonly string[];
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:_-]{0,191}$/;
const STRUCTURE_ID = /^[A-Za-z0-9][A-Za-z0-9._:_-]{0,255}$/;
const MAX_ROWS = 4096;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isPlainJsonValue(value: unknown, seen = new Set<object>(), depth = 0): boolean {
  if (depth > 32) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || seen.has(value as object)) return false;
  try {
    const prototype = Object.getPrototypeOf(value);
    if (Array.isArray(value)) {
      if (prototype !== Array.prototype || Reflect.ownKeys(value).length !== value.length + 1) return false;
      seen.add(value);
      for (let i = 0; i < value.length; i += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(i));
        if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')
          || !isPlainJsonValue(descriptor.value, seen, depth + 1)) { seen.delete(value); return false; }
      }
      seen.delete(value);
      return true;
    }
    if (prototype !== Object.prototype && prototype !== null) return false;
    const keys = Reflect.ownKeys(value as object);
    if (keys.some(key => typeof key !== 'string') || Object.keys(value).length !== keys.length) return false;
    seen.add(value as object);
    for (const key of keys as string[]) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')
        || !isPlainJsonValue(descriptor.value, seen, depth + 1)) { seen.delete(value as object); return false; }
    }
    seen.delete(value as object);
    return true;
  } catch { return false; }
}

function isId(value: unknown): value is string { return typeof value === 'string' && ID.test(value); }
function isStructureId(value: unknown): value is string { return typeof value === 'string' && STRUCTURE_ID.test(value); }
function isVersion(value: unknown): value is number { return Number.isSafeInteger(value) && Number(value) >= 0; }
function uniqueStrings(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= MAX_ROWS && value.every(isId) && new Set(value).size === value.length;
}
function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  const set = new Set(allowed);
  return Object.keys(value).every(key => set.has(key));
}
function expectedPredicateRefs(goal: GoalContract): Set<string> {
  return new Set([
    ...goal.conditions.preconditions.map(row => row.id),
    ...goal.conditions.environmentRequirements.map(row => row.id),
    ...goal.conditions.forbiddenOutcomes.map(row => row.id),
    ...goal.result.expectedFacts.map(row => row.id),
    goal.result.successPredicate.id,
    goal.result.failurePredicate.id,
    ...(goal.result.partialSuccessPredicate ? [goal.result.partialSuccessPredicate.id] : []),
  ]);
}

export function validateCanonicalStructureSnapshot(value: unknown): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!isPlainJsonValue(value) || !isRecord(value) || !hasOnlyKeys(value, [
    'schemaVersion', 'snapshotId', 'canonicalizerId', 'canonicalizerVersion', 'capturedAt', 'worldTime',
    'worldVersion', 'structures', 'completeness', 'missingStructureRefs', 'limitations',
  ])) return { valid: false, issues: ['SNAPSHOT_NOT_PLAIN_JSON_OR_UNKNOWN_FIELDS'] };
  if (value.schemaVersion !== GAME_LCSE_RUNTIME_SCHEMA_VERSION || !isId(value.snapshotId)
    || !isId(value.canonicalizerId) || typeof value.canonicalizerVersion !== 'string' || !value.canonicalizerVersion.trim()
    || !Number.isFinite(value.capturedAt) || Number(value.capturedAt) < 0
    || !Number.isFinite(value.worldTime) || Number(value.worldTime) < 0 || !isVersion(value.worldVersion)) issues.push('SNAPSHOT_HEADER_INVALID');
  if (!['CLOSED_FOR_OPERATION_SCOPE', 'PARTIAL', 'OPEN_WORLD'].includes(String(value.completeness))) issues.push('SNAPSHOT_COMPLETENESS_INVALID');
  if (!Array.isArray(value.structures) || value.structures.length === 0 || value.structures.length > MAX_ROWS) issues.push('SNAPSHOT_STRUCTURES_INVALID');
  const refs = new Set<string>();
  for (const row of (Array.isArray(value.structures) ? value.structures : [])) {
    if (!isRecord(row) || !hasOnlyKeys(row, ['structureId', 'structureType', 'schemaVersion', 'lifecycleStatus', 'entityVersion', 'versionScope', 'owner', 'payload', 'sourceRef'])
      || !isStructureId(row.structureId) || !isId(row.structureType) || !isVersion(row.schemaVersion)
      || !isId(row.lifecycleStatus) || !(row.entityVersion === null || isVersion(row.entityVersion))
      || !['ENTITY', 'WORLD', 'NONE'].includes(String(row.versionScope)) || !isId(row.owner)
      || !isRecord(row.payload) || !isId(row.sourceRef)) {
      issues.push('SNAPSHOT_STRUCTURE_ENTRY_INVALID'); continue;
    }
    if (refs.has(row.structureId)) issues.push(`SNAPSHOT_DUPLICATE_STRUCTURE:${row.structureId}`);
    refs.add(row.structureId);
    if (row.versionScope === 'ENTITY' && row.entityVersion === null) issues.push(`SNAPSHOT_ENTITY_VERSION_MISSING:${row.structureId}`);
    if (row.versionScope === 'WORLD' && row.entityVersion !== null) issues.push(`SNAPSHOT_WORLD_VERSION_MUST_NOT_FAKE_ENTITY_VERSION:${row.structureId}`);
    if (row.versionScope === 'NONE' && row.entityVersion !== null) issues.push(`SNAPSHOT_UNVERSIONED_ENTITY_MUST_USE_NULL:${row.structureId}`);
    if (!isPlainJsonValue(row.payload)) issues.push(`SNAPSHOT_PAYLOAD_NOT_JSON:${row.structureId}`);
  }
  if (!uniqueStrings(value.missingStructureRefs) || !Array.isArray(value.limitations)
    || value.limitations.some(row => typeof row !== 'string' || !row.trim() || row.length > 512)) issues.push('SNAPSHOT_COMPLETENESS_DETAILS_INVALID');
  if (value.completeness === 'CLOSED_FOR_OPERATION_SCOPE' && Array.isArray(value.missingStructureRefs) && value.missingStructureRefs.length > 0) issues.push('CLOSED_SNAPSHOT_HAS_MISSING_REFERENCES');
  return { valid: issues.length === 0, issues };
}

export function validateRuleProtocol(value: unknown): { valid: boolean; verdict: GoalVerdict; issues: string[] } {
  const issues: string[] = [];
  if (!isPlainJsonValue(value) || !isRecord(value) || !hasOnlyKeys(value, [
    'schemaVersion', 'protocolId', 'protocolVersion', 'goalId', 'goalVersion', 'eventId', 'transitionId', 'snapshotId',
    'rules', 'overallVerdict', 'unresolvedRuleIds', 'conflictRuleIds',
  ])) return { valid: false, verdict: 'UNKNOWN', issues: ['RULE_PROTOCOL_NOT_PLAIN_JSON_OR_UNKNOWN_FIELDS'] };
  if (value.schemaVersion !== GAME_LCSE_RUNTIME_SCHEMA_VERSION || !isId(value.protocolId)
    || typeof value.protocolVersion !== 'string' || !value.protocolVersion.trim()
    || !isId(value.goalId) || !isVersion(value.goalVersion) || !isId(value.eventId)
    || !isId(value.transitionId) || !isId(value.snapshotId)) issues.push('RULE_PROTOCOL_HEADER_INVALID');
  if (!Array.isArray(value.rules) || value.rules.length === 0 || value.rules.length > MAX_ROWS) issues.push('RULE_PROTOCOL_RULES_INVALID');
  const seen = new Set<string>();
  const unresolved: string[] = [];
  const conflicts: string[] = [];
  const falseChecks: string[] = [];
  for (const rule of (Array.isArray(value.rules) ? value.rules : [])) {
    if (!isRecord(rule) || !hasOnlyKeys(rule, ['ruleId', 'predicateRefId', 'layer', 'ruleRef', 'description', 'expectedVerdict', 'observedVerdict', 'evidenceRefs', 'deterministic'])
      || !isId(rule.ruleId) || !isId(rule.predicateRefId) || !Number.isInteger(rule.layer) || Number(rule.layer) < 0 || Number(rule.layer) > 5
      || !isId(rule.ruleRef) || typeof rule.description !== 'string' || !rule.description.trim()
      || !['TRUE', 'FALSE'].includes(String(rule.expectedVerdict))
      || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(String(rule.observedVerdict))
      || !uniqueStrings(rule.evidenceRefs) || rule.deterministic !== true) {
      issues.push('RULE_PROTOCOL_RULE_INVALID'); continue;
    }
    if (seen.has(rule.ruleId)) issues.push(`RULE_PROTOCOL_DUPLICATE_RULE:${rule.ruleId}`);
    seen.add(rule.ruleId);
    if (rule.observedVerdict === 'CONFLICT') conflicts.push(rule.ruleId);
    else if (rule.observedVerdict === 'UNKNOWN') unresolved.push(rule.ruleId);
    else if (rule.observedVerdict !== rule.expectedVerdict) falseChecks.push(rule.ruleId);
    if (rule.observedVerdict === rule.expectedVerdict && rule.evidenceRefs.length === 0) {
      issues.push(`RULE_PROTOCOL_MATCHING_VERDICT_WITHOUT_EVIDENCE:${rule.ruleId}`);
    }
  }
  const computed: GoalVerdict = conflicts.length ? 'CONFLICT' : unresolved.length ? 'UNKNOWN' : falseChecks.length ? 'FALSE' : 'TRUE';
  if (!['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(String(value.overallVerdict))) issues.push('RULE_PROTOCOL_VERDICT_INVALID');
  if (value.overallVerdict !== computed) issues.push('RULE_PROTOCOL_VERDICT_MISMATCH');
  if (!uniqueStrings(value.unresolvedRuleIds) || !uniqueStrings(value.conflictRuleIds)) issues.push('RULE_PROTOCOL_DIAGNOSTIC_IDS_INVALID');
  else {
    if ([...(value.unresolvedRuleIds as string[])].sort().join('|') !== [...unresolved, ...falseChecks].sort().join('|')) issues.push('RULE_PROTOCOL_UNRESOLVED_DIAGNOSTICS_MISMATCH');
    if ([...(value.conflictRuleIds as string[])].sort().join('|') !== conflicts.sort().join('|')) issues.push('RULE_PROTOCOL_CONFLICT_DIAGNOSTICS_MISMATCH');
  }
  return { valid: issues.length === 0, verdict: issues.length ? 'UNKNOWN' : computed, issues };
}

export function validateEvidenceGraph(value: unknown, protocol: RuleProtocol): { valid: boolean; verdict: GoalVerdict; issues: string[] } {
  const issues: string[] = [];
  if (!protocol || !isPlainJsonValue(protocol)) return { valid: false, verdict: 'UNKNOWN', issues: ['EVIDENCE_PROTOCOL_REQUIRED'] };
  if (!isPlainJsonValue(value) || !isRecord(value) || !hasOnlyKeys(value, [
    'schemaVersion', 'graphId', 'goalId', 'goalVersion', 'eventId', 'snapshotId', 'nodes', 'edges',
    'closureVerdict', 'unresolvedPredicateRefs', 'conflictingPredicateRefs',
  ])) return { valid: false, verdict: 'UNKNOWN', issues: ['EVIDENCE_GRAPH_NOT_PLAIN_JSON_OR_UNKNOWN_FIELDS'] };
  if (value.schemaVersion !== GAME_LCSE_RUNTIME_SCHEMA_VERSION || !isId(value.graphId) || !isId(value.goalId)
    || !isVersion(value.goalVersion) || !isId(value.eventId) || !isId(value.snapshotId)) issues.push('EVIDENCE_GRAPH_HEADER_INVALID');
  if (!Array.isArray(value.nodes) || value.nodes.length > MAX_ROWS || !Array.isArray(value.edges) || value.edges.length > MAX_ROWS * 4) {
    issues.push('EVIDENCE_GRAPH_COLLECTION_INVALID');
  }
  const nodeMap = new Map<string, Record<string, unknown>>();
  for (const node of (Array.isArray(value.nodes) ? value.nodes : [])) {
    if (!isRecord(node) || !hasOnlyKeys(node, ['evidenceId', 'predicateRefId', 'sourceKind', 'sourceRef', 'sourceVersion', 'scope', 'observedAt', 'expiresAt', 'owner', 'trust', 'verdict', 'resolvesPredicate'])
      || !isId(node.evidenceId) || !isId(node.predicateRefId)
      || !['AUTHORITATIVE_STORE', 'AUTHORITATIVE_READBACK', 'DOMAIN_EVENT', 'TRANSACTION_RECEIPT', 'RULE_EVALUATOR', 'PLAYER_INPUT', 'NPC_REPORT', 'AI_PROPOSAL', 'EXTERNAL_REFERENCE'].includes(String(node.sourceKind))
      || !isId(node.sourceRef) || typeof node.sourceVersion !== 'string' || !node.sourceVersion.trim()
      || typeof node.scope !== 'string' || !node.scope.trim() || !Number.isFinite(node.observedAt) || Number(node.observedAt) < 0
      || (node.expiresAt !== undefined && (!Number.isFinite(node.expiresAt) || Number(node.expiresAt) < Number(node.observedAt)))
      || !isId(node.owner) || !['AUTHORITATIVE', 'DETERMINISTIC_DERIVED', 'UNVERIFIED', 'SYNTHETIC_TEST_ONLY'].includes(String(node.trust))
      || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(String(node.verdict)) || typeof node.resolvesPredicate !== 'boolean') {
      issues.push('EVIDENCE_NODE_INVALID'); continue;
    }
    if (nodeMap.has(node.evidenceId)) issues.push(`EVIDENCE_DUPLICATE_ID:${node.evidenceId}`);
    if (node.resolvesPredicate && (node.trust === 'UNVERIFIED' || node.trust === 'SYNTHETIC_TEST_ONLY'
      || node.sourceKind === 'AI_PROPOSAL' || node.sourceKind === 'NPC_REPORT' || node.sourceKind === 'PLAYER_INPUT')) {
      issues.push(`UNTRUSTED_EVIDENCE_CANNOT_RESOLVE:${node.evidenceId}`);
    }
    nodeMap.set(node.evidenceId, node);
  }
  const edges = new Set<string>();
  for (const edge of (Array.isArray(value.edges) ? value.edges : [])) {
    if (!isRecord(edge) || !hasOnlyKeys(edge, ['evidenceId', 'predicateRefId']) || !isId(edge.evidenceId) || !isId(edge.predicateRefId)) {
      issues.push('EVIDENCE_EDGE_INVALID'); continue;
    }
    const key = `${edge.evidenceId}::${edge.predicateRefId}`;
    if (edges.has(key)) issues.push(`EVIDENCE_DUPLICATE_EDGE:${key}`);
    edges.add(key);
    const node = nodeMap.get(edge.evidenceId);
    if (!node || node.predicateRefId !== edge.predicateRefId) issues.push(`EVIDENCE_EDGE_DANGLING_OR_MISMATCHED:${key}`);
  }
  for (const node of nodeMap.values()) if (!edges.has(`${node.evidenceId}::${node.predicateRefId}`)) issues.push(`EVIDENCE_NODE_WITHOUT_EDGE:${node.evidenceId}`);
  const predicateRefs = new Set((protocol?.rules || []).map(rule => rule.predicateRefId));
  for (const node of nodeMap.values()) if (protocol && !predicateRefs.has(String(node.predicateRefId))) issues.push(`EVIDENCE_FOR_UNDECLARED_PREDICATE:${node.evidenceId}`);
  const unresolved = new Set<string>();
  const conflicting = new Set<string>();
  const falseChecks = new Set<string>();
  for (const rule of protocol.rules || []) {
    const nodes = [...nodeMap.values()].filter(node => node.predicateRefId === rule.predicateRefId && node.resolvesPredicate
      && (node.trust === 'AUTHORITATIVE' || node.trust === 'DETERMINISTIC_DERIVED'));
    const observed = new Set(nodes.map(node => node.verdict).filter(verdict => verdict !== 'UNKNOWN'));
    if (observed.has('CONFLICT') || (observed.has('TRUE') && observed.has('FALSE'))) {
      conflicting.add(rule.predicateRefId);
    } else if (!observed.size) {
      unresolved.add(rule.predicateRefId);
    } else if (![...observed].every(verdict => verdict === rule.expectedVerdict)) {
      falseChecks.add(rule.predicateRefId);
    }
  }
  const closureVerdict: GoalVerdict = conflicting.size ? 'CONFLICT' : unresolved.size ? 'UNKNOWN' : falseChecks.size ? 'FALSE' : 'TRUE';
  if (closureVerdict !== protocol.overallVerdict) issues.push('EVIDENCE_RULE_PROTOCOL_VERDICT_DISAGREEMENT');
  if (value.closureVerdict !== closureVerdict) issues.push('EVIDENCE_CLOSURE_VERDICT_MISMATCH');
  if (!uniqueStrings(value.unresolvedPredicateRefs) || !uniqueStrings(value.conflictingPredicateRefs)) issues.push('EVIDENCE_DIAGNOSTIC_IDS_INVALID');
  else {
    const expectedUnresolved = [...unresolved, ...falseChecks].sort();
    const expectedConflicting = [...conflicting].sort();
    if ([...(value.unresolvedPredicateRefs as string[])].sort().join('|') !== expectedUnresolved.join('|')
      || [...(value.conflictingPredicateRefs as string[])].sort().join('|') !== expectedConflicting.join('|')) issues.push('EVIDENCE_DIAGNOSTICS_MISMATCH');
  }
  return { valid: issues.length === 0, verdict: issues.length ? 'UNKNOWN' : closureVerdict, issues };
}

export function validateGameSIRProgram(value: unknown, prepared?: Partial<LcsePreparedOperation>): { valid: boolean; issues: string[]; topologicalOrder: string[] } {
  const issues: string[] = [];
  if (!isPlainJsonValue(value) || !isRecord(value) || !hasOnlyKeys(value, [
    'schemaVersion', 'sirVersion', 'programId', 'goalId', 'goalVersion', 'eventId', 'eventVersion', 'transitionId',
    'transitionVersion', 'sourceSnapshotId', 'sourceWorldVersion', 'operationType', 'riskLevel', 'executionMode',
    'operations', 'dependencyEdges', 'expectedPredicateRefs', 'requiredEvidenceIds',
  ])) return { valid: false, issues: ['SIR_NOT_PLAIN_JSON_OR_UNKNOWN_FIELDS'], topologicalOrder: [] };
  if (value.schemaVersion !== GAME_LCSE_RUNTIME_SCHEMA_VERSION || value.sirVersion !== '1.0' || !isId(value.programId)
    || !isId(value.goalId) || !isVersion(value.goalVersion) || !isId(value.eventId) || !isVersion(value.eventVersion)
    || !isId(value.transitionId) || !isVersion(value.transitionVersion) || !isId(value.sourceSnapshotId)
    || !isVersion(value.sourceWorldVersion) || !isId(value.operationType)
    || !['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(String(value.riskLevel))
    || !['READ_ONLY', 'ATOMIC', 'SAGA'].includes(String(value.executionMode))) issues.push('SIR_HEADER_INVALID');
  if (!Array.isArray(value.operations) || value.operations.length === 0 || value.operations.length > MAX_ROWS
    || !Array.isArray(value.dependencyEdges) || value.dependencyEdges.length > MAX_ROWS * 4) issues.push('SIR_COLLECTIONS_INVALID');
  const nodeMap = new Map<string, Record<string, unknown>>();
  for (const operation of (Array.isArray(value.operations) ? value.operations : [])) {
    if (!isRecord(operation) || !hasOnlyKeys(operation, ['operationId', 'operationType', 'executorKey', 'actorId', 'targetRefs', 'input', 'preconditionRefs', 'invariantRefs', 'postconditionRefs', 'idempotencyKey', 'riskLevel'])
      || !isId(operation.operationId) || !isId(operation.operationType) || !isId(operation.executorKey) || !isId(operation.actorId)
      || !uniqueStrings(operation.targetRefs) || !isRecord(operation.input) || !isPlainJsonValue(operation.input)
      || !uniqueStrings(operation.preconditionRefs) || !uniqueStrings(operation.invariantRefs) || !uniqueStrings(operation.postconditionRefs)
      || !isId(operation.idempotencyKey) || !['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(String(operation.riskLevel))) {
      issues.push('SIR_OPERATION_INVALID'); continue;
    }
    if (nodeMap.has(operation.operationId)) issues.push(`SIR_DUPLICATE_OPERATION:${operation.operationId}`);
    nodeMap.set(operation.operationId, operation);
  }
  const adjacency = new Map([...nodeMap.keys()].map(key => [key, [] as string[]]));
  const indegree = new Map([...nodeMap.keys()].map(key => [key, 0]));
  const edgeSet = new Set<string>();
  for (const edge of (Array.isArray(value.dependencyEdges) ? value.dependencyEdges : [])) {
    if (!isRecord(edge) || !hasOnlyKeys(edge, ['fromOperationId', 'toOperationId']) || !isId(edge.fromOperationId) || !isId(edge.toOperationId)) {
      issues.push('SIR_DEPENDENCY_EDGE_INVALID'); continue;
    }
    const key = `${edge.fromOperationId}::${edge.toOperationId}`;
    if (edgeSet.has(key)) issues.push(`SIR_DUPLICATE_EDGE:${key}`);
    edgeSet.add(key);
    if (edge.fromOperationId === edge.toOperationId || !adjacency.has(edge.fromOperationId) || !adjacency.has(edge.toOperationId)) {
      issues.push(`SIR_DANGLING_OR_SELF_EDGE:${key}`); continue;
    }
    adjacency.get(edge.fromOperationId)!.push(edge.toOperationId);
    indegree.set(edge.toOperationId, (indegree.get(edge.toOperationId) || 0) + 1);
  }
  const queue = [...indegree.entries()].filter(([, degree]) => degree === 0).map(([id]) => id).sort();
  const order: string[] = [];
  while (queue.length) {
    const node = queue.shift()!; order.push(node);
    for (const target of adjacency.get(node) || []) {
      const degree = (indegree.get(target) || 0) - 1; indegree.set(target, degree);
      if (degree === 0) { queue.push(target); queue.sort(); }
    }
  }
  if (order.length !== nodeMap.size) issues.push('SIR_DEPENDENCY_CYCLE');
  if (!uniqueStrings(value.expectedPredicateRefs) || !uniqueStrings(value.requiredEvidenceIds)) issues.push('SIR_PREDICATE_OR_EVIDENCE_REFS_INVALID');
  const required = new Set<string>(value.expectedPredicateRefs as string[] || []);
  const operations = [...nodeMap.values()];
  for (const operation of operations) {
    for (const ref of [...(operation.preconditionRefs as string[]), ...(operation.invariantRefs as string[]), ...(operation.postconditionRefs as string[])]) {
      if (!required.has(ref)) issues.push(`SIR_OPERATION_PREDICATE_NOT_DECLARED:${ref}`);
    }
    for (const target of operation.targetRefs as string[]) {
      if (prepared?.snapshot && !prepared.snapshot.structures.some(row => row.structureId === target)) issues.push(`SIR_TARGET_NOT_IN_SNAPSHOT:${target}`);
    }
  }
  if (prepared) {
    if (value.goalId !== prepared.goalContract?.goalId || value.goalVersion !== prepared.goalContract?.goalVersion
      || value.eventId !== prepared.eventTask?.eventId || value.eventVersion !== prepared.eventTask?.eventVersion
      || value.transitionId !== prepared.transitionSpecification?.transitionId || value.transitionVersion !== prepared.transitionSpecification?.transitionVersion
      || value.sourceSnapshotId !== prepared.snapshot?.snapshotId || value.sourceWorldVersion !== prepared.snapshot?.worldVersion
      || value.operationType !== prepared.transitionSpecification?.operationType) issues.push('SIR_PREPARED_BINDING_MISMATCH');
  }
  return { valid: issues.length === 0, issues, topologicalOrder: order };
}

export function validatePreparedLcseOperation(value: unknown): LcsePreparedValidationReport {
  const blockers: string[] = [];
  const warnings: string[] = [];
  if (!isPlainJsonValue(value) || !isRecord(value) || !hasOnlyKeys(value, [
    'goalContract', 'eventTask', 'transitionSpecification', 'snapshot', 'ruleProtocol', 'evidenceGraph', 'sirProgram', 'authorization',
  ])) return { valid: false, verdict: 'UNKNOWN', blockers: ['PREPARED_OPERATION_NOT_PLAIN_JSON_OR_UNKNOWN_FIELDS'], warnings };
  const prepared = value as unknown as LcsePreparedOperation;
  if (!isRecord(prepared.goalContract) || !isRecord(prepared.eventTask) || !isRecord(prepared.transitionSpecification)
    || !isRecord(prepared.snapshot) || !isRecord(prepared.ruleProtocol) || !isRecord(prepared.evidenceGraph)
    || !isRecord(prepared.sirProgram) || !isRecord(prepared.authorization)) {
    return { valid: false, verdict: 'UNKNOWN', blockers: ['PREPARED_OPERATION_COMPONENT_MISSING_OR_NULL'], warnings };
  }
  const goal = validateGoalContract(prepared.goalContract);
  if (goal.verdict !== 'TRUE' || prepared.goalContract.status !== 'validated') blockers.push('GOAL_CONTRACT_NOT_VALIDATED');
  const task = validateEventTask(prepared.eventTask, { goalContract: prepared.goalContract });
  if (!task.valid) blockers.push(...task.issues.map(issue => `EVENT_TASK:${issue.code}`));
  const transition = validateTransitionSpecification(prepared.transitionSpecification, { goalContract: prepared.goalContract, eventTask: prepared.eventTask });
  if (!transition.valid) blockers.push(...transition.blockers.map(row => `TRANSITION:${row}`));
  const snapshot = validateCanonicalStructureSnapshot(prepared.snapshot);
  if (!snapshot.valid) blockers.push(...snapshot.issues);
  const protocol = validateRuleProtocol(prepared.ruleProtocol);
  if (!protocol.valid || protocol.verdict !== 'TRUE') blockers.push(...protocol.issues, `RULE_PROTOCOL_VERDICT:${protocol.verdict}`);
  const graph = validateEvidenceGraph(prepared.evidenceGraph, prepared.ruleProtocol);
  if (!graph.valid || graph.verdict !== 'TRUE') blockers.push(...graph.issues, `EVIDENCE_CLOSURE:${graph.verdict}`);
  const sir = validateGameSIRProgram(prepared.sirProgram, prepared);
  if (!sir.valid) blockers.push(...sir.issues);
  if (prepared.snapshot.completeness !== 'CLOSED_FOR_OPERATION_SCOPE') blockers.push('SNAPSHOT_NOT_CLOSED_FOR_OPERATION_SCOPE');
  if (prepared.ruleProtocol.goalId !== prepared.goalContract.goalId || prepared.ruleProtocol.goalVersion !== prepared.goalContract.goalVersion
    || prepared.ruleProtocol.eventId !== prepared.eventTask.eventId || prepared.ruleProtocol.transitionId !== prepared.transitionSpecification.transitionId
    || prepared.ruleProtocol.snapshotId !== prepared.snapshot.snapshotId) blockers.push('RULE_PROTOCOL_BINDING_MISMATCH');
  if (prepared.evidenceGraph.goalId !== prepared.goalContract.goalId || prepared.evidenceGraph.goalVersion !== prepared.goalContract.goalVersion
    || prepared.evidenceGraph.eventId !== prepared.eventTask.eventId || prepared.evidenceGraph.snapshotId !== prepared.snapshot.snapshotId) blockers.push('EVIDENCE_GRAPH_BINDING_MISMATCH');
  const auth = prepared.authorization;
  if (auth.operationType !== prepared.transitionSpecification.operationType || auth.goalId !== prepared.goalContract.goalId
    || auth.goalVersion !== prepared.goalContract.goalVersion || auth.eventId !== prepared.eventTask.eventId
    || auth.transitionId !== prepared.transitionSpecification.transitionId || auth.transitionVersion !== prepared.transitionSpecification.transitionVersion
    || auth.snapshotId !== prepared.snapshot.snapshotId || auth.worldVersion !== prepared.snapshot.worldVersion
    || auth.sirProgramId !== prepared.sirProgram.programId || auth.policyVerdict !== 'TRUE' || auth.evidenceVerdict !== 'TRUE'
    || auth.snapshotFresh !== true || !['PLAYER', 'NPC', 'SYSTEM'].includes(auth.principalKind)
    || (auth.principalKind === 'PLAYER' && auth.principalId !== auth.activePrincipalId)) blockers.push('AUTHORIZATION_BINDING_OR_POLICY_MISMATCH');
  const targetIds = [...prepared.goalContract.intent.targetRefs.map(row => row.id)].sort();
  if ([...auth.targetStructureIds].sort().join('|') !== targetIds.join('|')) blockers.push('AUTHORIZATION_TARGET_SET_MISMATCH');
  const snapshotById = new Map(prepared.snapshot.structures.map(row => [row.structureId, row]));
  for (const targetId of targetIds) if (!snapshotById.has(targetId)) blockers.push(`AUTHORIZATION_TARGET_NOT_IN_SNAPSHOT:${targetId}`);
  for (const [structureId, version] of Object.entries(auth.entityVersions)) {
    const entry = snapshotById.get(structureId);
    if (!entry || entry.versionScope !== 'ENTITY' || entry.entityVersion !== version) blockers.push(`AUTHORIZATION_ENTITY_VERSION_MISMATCH:${structureId}`);
  }
  if (prepared.sirProgram.operations.some(operation => operation.actorId !== auth.actorId)) blockers.push('SIR_ACTOR_AUTHORIZATION_MISMATCH');
  const verdict: GoalVerdict = blockers.length ? 'UNKNOWN' : 'TRUE';
  return { valid: blockers.length === 0, verdict, blockers, warnings };
}

export function canonicalizeLcseJson(value: unknown): string {
  if (!isPlainJsonValue(value)) throw new TypeError('LCSE canonicalization requires plain JSON');
  const canonical = (input: any): string => input === null || typeof input !== 'object' ? JSON.stringify(input) as string
    : Array.isArray(input) ? `[${input.map(canonical).join(',')}]`
    : `{${Object.keys(input).sort().map(key => `${JSON.stringify(key)}:${canonical(input[key])}`).join(',')}}`;
  return canonical(value);
}

export function fingerprintLcseJson(value: unknown): string {
  const text = canonicalizeLcseJson(value);
  // Non-cryptographic index/checkpoint fingerprint only; compare canonical payloads for idempotency.
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193); }
  return `fnv1a32:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}
