import { MAX_PROGRESSION_TIER, MIN_PROGRESSION_TIER } from '../../domain/numericRulePack';
import type { Profession, Skill } from '../../types';
import type { FactionJobOpening } from '../v215ModelExtensions';
import type { GoalVerdict, GoalResultObservation } from '../goalContract';
import { verifyGoalResult } from '../goalContract';
import type { TransitionPredicate, TransitionPredicateGroup } from '../transitionSpecification';
import type {
  LcseExecutionReceipt,
  LcseIndependentCheck,
  LcsePreparedOperation,
  LcseReadbackReport,
} from '../lcseRuntime';
import { canonicalizeLcseJson, fingerprintLcseJson } from '../lcseRuntime';
import { validateProfessionRoleSkill, validateFactionJobOpening, calculateOneMonthPayrollCommitment } from '../professionRules';
import { assertWorldTextAllowed } from '../worldContentPolicy';
import { validateCommittedReadback } from './readback';
import type { LcseContractSet, LcseOperationRequest } from './adapter';


export const PROFESSION_HIRE_SHADOW_CAPTURE_VERSION = '1.0.0';
export const PROFESSION_HIRE_PURE_EVALUATOR_VERSION = '1.0.0';

export interface HireInput {
  contractId: string;
  characterId: string;
  factionId: string;
  skillId: string;
  positionName: string;
  description: string;
  annualSalary: number;
  tier: number;
  jobOpeningId: string;
  requiredSkillCategory: string;
  requiredSkillSubCategory: string;
  schedule?: unknown;
}

type ProfessionPayrollProjection = Pick<Profession, 'id' | 'annualSalary'> & {
  employerFactionId?: string;
  contractStatus?: Profession['contractStatus'];
};
type ProfessionSkillShadowProjection = Pick<Skill, 'id' | 'tier' | 'type'> & {
  category?: string;
  subCategory?: string;
};
type FrozenPayrollCharacter = { characterId: string; professions: ProfessionPayrollProjection[] };

export interface ProfessionHireFrozenSource {
  schemaVersion: 1;
  worldVersion: number;
  worldTime: number;
  currentProtagonistCharacterId: string | null;
  characterMatchCount: number;
  factionMatchCount: number;
  openingMatchCount: number;
  skillMatchCount: number;
  character: {
    characterId: string;
    lifeStatus: string | null;
    entityVersion: number;
    cultivationTier: number | null;
    professions: ProfessionPayrollProjection[];
    skillIds: string[];
  };
  skill: ProfessionSkillShadowProjection;
  faction: { id: string; tier: number; employerBalance: number; memberCharacterIds: string[]; enrollmentCharacterIds: string[] };
  opening: FactionJobOpening;
  payrollCharacters: FrozenPayrollCharacter[];
}

export interface ProfessionHireAdapterShadowCapture {
  kind: 'PROFESSION_HIRE_ADAPTER_SHADOW_CAPTURE';
  captureVersion: typeof PROFESSION_HIRE_SHADOW_CAPTURE_VERSION;
  adapterVersion: string;
  capturedAt: number;
  request: LcseOperationRequest;
  source: ProfessionHireFrozenSource;
  sourceFingerprint: string;
  contracts: LcseContractSet;
  prepared: LcsePreparedOperation;
  adapterIndependentCheck: LcseIndependentCheck;
  captureFingerprint: string;
  executionInvocations: 0;
  mutationInvocations: 0;
}

export interface ProfessionHirePredicateObservation {
  predicateId: string;
  group: TransitionPredicateGroup;
  expectedVerdict: 'TRUE' | 'FALSE';
  observedVerdict: GoalVerdict;
  satisfactionVerdict: GoalVerdict;
  status: 'EVALUATED' | 'DEFERRED_UNTIL_COMMIT_READBACK' | 'UNRESOLVED';
  sourceRefs: readonly string[];
  basis: string;
  polarity?: 'FORBIDDEN_OUTCOME_PRESENT';
}

export interface ProfessionHireShadowEvaluation {
  evaluatorVersion: typeof PROFESSION_HIRE_PURE_EVALUATOR_VERSION;
  sourceFingerprint: string;
  preCommitVerdict: GoalVerdict;
  fullTransitionVerdict: GoalVerdict;
  predicateObservations: readonly ProfessionHirePredicateObservation[];
  transitionCoverage: {
    totalDeclared: number;
    evaluated: number;
    deferredUntilCommitReadback: number;
    unmapped: readonly string[];
    complete: boolean;
  };
  evidenceGraphCheck: {
    status: 'PASS' | 'BLOCKED';
    verdict: GoalVerdict;
    unresolvedPredicateRefs: readonly string[];
    conflictingPredicateRefs: readonly string[];
    issues: readonly string[];
  };
  differential: {
    status: 'MATCH' | 'DIVERGED' | 'INCOMPLETE';
    compared: number;
    matched: number;
    divergences: readonly { predicateRefId: string; adapterVerdict: GoalVerdict; pureVerdict: GoalVerdict }[];
    unmappedRuleRefs: readonly string[];
  };
  readbackRequirements: readonly {
    readbackId: string;
    predicateRefId: string;
    stage: 'PRE_COMMIT' | 'POST_COMMIT';
    status: 'NOT_PERFORMED';
    reason: string;
  }[];
  blockers: readonly string[];
  writePromotionAllowed: false;
}

export interface ProfessionHireReadbackArtifact {
  /** Caller-declared origin label only; it is NOT authenticated provenance. */
  origin: 'EXISTING_RUNTIME_CAPTURE';
  artifactRef: string;
  receipt: LcseExecutionReceipt;
  report: LcseReadbackReport;
}

export interface ProfessionHireReadbackVerification {
  status: 'NOT_PERFORMED' | 'REJECTED' | 'UNRESOLVED';
  committedReadback: ReturnType<typeof validateCommittedReadback> | null;
  goalResult: ReturnType<typeof verifyGoalResult> | null;
  blockers: readonly string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseProfessionHireShadowInput(value: unknown): HireInput {
  if (!isRecord(value)) throw new Error('LCSE_HIRE_INPUT_INVALID');
  const allowed = ['contractId', 'characterId', 'factionId', 'skillId', 'positionName', 'description', 'annualSalary', 'tier', 'jobOpeningId', 'requiredSkillCategory', 'requiredSkillSubCategory', 'schedule'];
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new Error('LCSE_HIRE_INPUT_UNKNOWN_FIELD');
  const textFields = ['contractId', 'characterId', 'factionId', 'skillId', 'positionName', 'description', 'jobOpeningId', 'requiredSkillCategory', 'requiredSkillSubCategory'] as const;
  for (const key of textFields) if (typeof value[key] !== 'string' || !(value[key] as string).trim()) throw new Error(`LCSE_HIRE_INPUT_FIELD_INVALID:${key}`);
  if (!Number.isSafeInteger(value.annualSalary) || Number(value.annualSalary) < 0) throw new Error('LCSE_HIRE_INPUT_ANNUAL_SALARY_INVALID');
  if (!Number.isInteger(value.tier) || Number(value.tier) < MIN_PROGRESSION_TIER || Number(value.tier) > MAX_PROGRESSION_TIER) throw new Error('LCSE_HIRE_INPUT_TIER_INVALID');
  return {
    contractId: String(value.contractId), characterId: String(value.characterId), factionId: String(value.factionId), skillId: String(value.skillId),
    positionName: String(value.positionName), description: String(value.description), annualSalary: Number(value.annualSalary), tier: Number(value.tier),
    jobOpeningId: String(value.jobOpeningId), requiredSkillCategory: String(value.requiredSkillCategory), requiredSkillSubCategory: String(value.requiredSkillSubCategory),
    ...(value.schedule !== undefined ? { schedule: structuredClone(value.schedule) } : {}),
  };
}


function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

function cloneJson<T>(value: T): T { return structuredClone(value); }

function sameCanonicalJson(left: unknown, right: unknown): boolean {
  try { return canonicalizeLcseJson(left) === canonicalizeLcseJson(right); }
  catch { return false; }
}

function sameStringMultiset(left: readonly unknown[], right: readonly unknown[]): boolean {
  if (left.length !== right.length || left.some(value => typeof value !== 'string') || right.some(value => typeof value !== 'string')) return false;
  const a = [...left as readonly string[]].sort();
  const b = [...right as readonly string[]].sort();
  return a.every((value, index) => value === b[index]);
}

export interface ProfessionHireShadowAdapterPort {
  readonly adapterVersion: string;
  createContracts(request: LcseOperationRequest): Promise<LcseContractSet> | LcseContractSet;
  prepare(request: LcseOperationRequest, contracts: LcseContractSet): Promise<LcsePreparedOperation>;
  independentCheck(prepared: LcsePreparedOperation, request: LcseOperationRequest): Promise<LcseIndependentCheck>;
}


export type ProfessionHireFrozenSourceProvider = (request: LcseOperationRequest) => ProfessionHireFrozenSource;

function snapshotMatchesFrozenSource(prepared: LcsePreparedOperation, source: ProfessionHireFrozenSource, request: LcseOperationRequest): boolean {
  const input = parseProfessionHireShadowInput(request.input);
  const find = (id: string) => prepared.snapshot.structures.filter(row => row.structureId === id);
  const character = find(input.characterId);
  const skill = find(input.skillId);
  const faction = find(input.factionId);
  const opening = find(input.jobOpeningId);
  const principal = find(`principal:${request.principalId}`);
  if ([character, skill, faction, opening, principal].some(rows => rows.length !== 1)) return false;
  if (prepared.snapshot.completeness !== 'CLOSED_FOR_OPERATION_SCOPE') return false;
  const cp = character[0].payload;
  const sp = skill[0].payload;
  const fp = faction[0].payload;
  const op = opening[0].payload;
  const pp = principal[0].payload;
  const expectedLife = source.character.lifeStatus ?? 'unknown';
  const skillFields = source.skill as unknown as Record<string, unknown>;
  if (character[0].entityVersion !== source.character.entityVersion || skill[0].entityVersion !== source.character.entityVersion
    || faction[0].entityVersion !== null || faction[0].versionScope !== 'WORLD'
    || opening[0].entityVersion !== null || opening[0].versionScope !== 'WORLD'
    || principal[0].versionScope !== 'NONE') return false;
  if (cp.characterId !== input.characterId || cp.lifeStatus !== expectedLife) return false;
  if (!Array.isArray(cp.professionIds) || !sameStringMultiset(cp.professionIds, source.character.professions.map(row => row.id))) return false;
  if (!Array.isArray(cp.skillIds) || !sameStringMultiset(cp.skillIds, source.character.skillIds) || !cp.skillIds.includes(input.skillId)) return false;
  if (sp.skillId !== input.skillId || sp.category !== (skillFields.category ?? null) || sp.subCategory !== (skillFields.subCategory ?? null)
    || sp.tier !== source.skill.tier || sp.type !== source.skill.type) return false;
  if (fp.factionId !== input.factionId || fp.tier !== source.faction.tier || fp.currency !== source.faction.employerBalance) return false;
  if (!Array.isArray(fp.memberCharacterIds) || !sameStringMultiset(fp.memberCharacterIds, source.faction.memberCharacterIds)) return false;
  if (!Array.isArray(fp.enrollmentCharacterIds) || !sameStringMultiset(fp.enrollmentCharacterIds, source.faction.enrollmentCharacterIds)) return false;
  return sameCanonicalJson(op, source.opening)
    && pp.principalId === request.principalId && pp.activePrincipalId === request.activePrincipalId
    && pp.principalKind === request.principalKind && pp.actorId === request.actorId
    && pp.currentProtagonistCharacterId === source.currentProtagonistCharacterId;
}

/**
 * Executes only the injected adapter's createContracts/prepare/independentCheck methods.
 * The port intentionally has no execute/readback/recover methods. The source provider
 * brackets the capture to detect store drift. Production supplies the actual registered
 * professionHire adapter and a store-backed read-only projection.
 */
export async function captureProfessionHireAdapterShadow(
  request: LcseOperationRequest,
  adapter: ProfessionHireShadowAdapterPort,
  captureSource: ProfessionHireFrozenSourceProvider,
): Promise<ProfessionHireAdapterShadowCapture> {
  const requestCopy = cloneJson(request);
  if (requestCopy.operationType !== 'profession.hire') throw new Error('PROFESSION_HIRE_SHADOW_OPERATION_MISMATCH');
  const sourceBefore = captureSource(requestCopy);
  const assertSourceStable = (current: ProfessionHireFrozenSource, stage: string) => {
    // Compare canonical payloads directly; the compact FNV fingerprint is never used as proof of equality.
    if (!sameCanonicalJson(sourceBefore, current)) throw new Error(`PROFESSION_HIRE_SHADOW_SOURCE_CHANGED_DURING_${stage}`);
  };
  const contracts = await adapter.createContracts(requestCopy);
  assertSourceStable(captureSource(requestCopy), 'CONTRACT_CAPTURE');
  const prepared = await adapter.prepare(requestCopy, contracts);
  assertSourceStable(captureSource(requestCopy), 'PREPARE');
  const independentCheck = await adapter.independentCheck(prepared, requestCopy);
  assertSourceStable(captureSource(requestCopy), 'INDEPENDENT_CHECK');
  const sourceFingerprint = fingerprintLcseJson(sourceBefore);
  const characterSnapshot = prepared.snapshot.structures.find(row => row.structureId === sourceBefore.character.characterId);
  if (!sameCanonicalJson(contracts.goalContract, prepared.goalContract)
    || !sameCanonicalJson(contracts.eventTask, prepared.eventTask)
    || !sameCanonicalJson(contracts.transitionSpecification, prepared.transitionSpecification)
    || prepared.snapshot.worldVersion !== sourceBefore.worldVersion
    || prepared.snapshot.worldTime !== sourceBefore.worldTime
    || characterSnapshot?.entityVersion !== sourceBefore.character.entityVersion
    || prepared.snapshot.snapshotId !== independentCheck.snapshotId
    || prepared.snapshot.worldVersion !== independentCheck.worldVersion
    || prepared.ruleProtocol.snapshotId !== prepared.snapshot.snapshotId
    || prepared.evidenceGraph.snapshotId !== prepared.snapshot.snapshotId
    || prepared.sirProgram.sourceSnapshotId !== prepared.snapshot.snapshotId
    || prepared.sirProgram.sourceWorldVersion !== prepared.snapshot.worldVersion
    || prepared.authorization.snapshotId !== prepared.snapshot.snapshotId
    || prepared.authorization.worldVersion !== prepared.snapshot.worldVersion
    || prepared.authorization.operationType !== 'profession.hire'
    || !snapshotMatchesFrozenSource(prepared, sourceBefore, requestCopy)) {
    throw new Error('PROFESSION_HIRE_SHADOW_PREPARED_SNAPSHOT_BINDING_MISMATCH');
  }
  const capturedAt = Date.now();
  const base = {
    kind: 'PROFESSION_HIRE_ADAPTER_SHADOW_CAPTURE' as const,
    captureVersion: PROFESSION_HIRE_SHADOW_CAPTURE_VERSION as typeof PROFESSION_HIRE_SHADOW_CAPTURE_VERSION,
    adapterVersion: adapter.adapterVersion,
    capturedAt,
    request: requestCopy,
    source: sourceBefore,
    sourceFingerprint,
    contracts: cloneJson(contracts),
    prepared: cloneJson(prepared),
    adapterIndependentCheck: cloneJson(independentCheck),
    executionInvocations: 0 as const,
    mutationInvocations: 0 as const,
  };
  return deepFreeze({ ...base, captureFingerprint: fingerprintLcseJson(base) });
}

function scheduleVerdict(schedule: unknown): { verdict: GoalVerdict; basis: string } {
  if (schedule === undefined || schedule === null) return { verdict: 'TRUE', basis: '未配置排班，沿用既有服务的可选排班语义。' };
  if (!isRecord(schedule) || !Array.isArray(schedule.blocks) || schedule.blocks.length > 64) return { verdict: 'FALSE', basis: '排班结构无效或超过 64 个时段。' };
  try {
    for (const block of schedule.blocks) {
      if (!isRecord(block) || !Array.isArray(block.daysOfWeek) || block.daysOfWeek.length < 1 || block.daysOfWeek.length > 7
        || block.daysOfWeek.some(day => !Number.isInteger(day) || Number(day) < 0 || Number(day) > 6)
        || new Set(block.daysOfWeek).size !== block.daysOfWeek.length
        || !Number.isInteger(block.startHour) || Number(block.startHour) < 0 || Number(block.startHour) > 23
        || !Number.isInteger(block.endHour) || Number(block.endHour) < 0 || Number(block.endHour) > 24
        || block.startHour === block.endHour) return { verdict: 'FALSE', basis: '排班时段的星期、重复日期或起止小时不合法。' };
      assertWorldTextAllowed(String(block.activity || '工作'), '岗位排班活动');
    }
    return { verdict: 'TRUE', basis: '纯规则复核：排班结构、星期、起止小时和活动文本均符合现有校验。' };
  } catch {
    return { verdict: 'FALSE', basis: '排班活动文本未通过现有世界文本规则。' };
  }
}

function invert(verdict: GoalVerdict): GoalVerdict {
  if (verdict === 'TRUE') return 'FALSE';
  if (verdict === 'FALSE') return 'TRUE';
  return verdict;
}

function satisfies(observed: GoalVerdict, expected: 'TRUE' | 'FALSE'): GoalVerdict {
  if (observed === 'UNKNOWN' || observed === 'CONFLICT') return observed;
  return observed === expected ? 'TRUE' : 'FALSE';
}

function aggregate(verdicts: readonly GoalVerdict[]): GoalVerdict {
  if (verdicts.includes('CONFLICT')) return 'CONFLICT';
  if (verdicts.includes('FALSE')) return 'FALSE';
  if (verdicts.includes('UNKNOWN')) return 'UNKNOWN';
  return 'TRUE';
}


function independentlyCheckProfessionHireEvidenceGraph(prepared: LcsePreparedOperation): ProfessionHireShadowEvaluation['evidenceGraphCheck'] {
  const graph = prepared.evidenceGraph;
  const issues: string[] = [];
  const unresolved = new Set<string>();
  const conflicting = new Set<string>();
  const failed = new Set<string>();
  if (graph.goalId !== prepared.goalContract.goalId || graph.goalVersion !== prepared.goalContract.goalVersion
    || graph.eventId !== prepared.eventTask.eventId || graph.snapshotId !== prepared.snapshot.snapshotId) {
    issues.push('EVIDENCE_GRAPH_CONTRACT_OR_SNAPSHOT_BINDING_MISMATCH');
  }
  const nodeIds = graph.nodes.map(row => row.evidenceId);
  if (new Set(nodeIds).size !== nodeIds.length) issues.push('EVIDENCE_GRAPH_DUPLICATE_NODE_ID');
  for (const node of graph.nodes) {
    if (!node.evidenceId.trim() || !node.predicateRefId.trim() || !node.sourceRef.trim() || !node.sourceVersion.trim() || !node.scope.trim()
      || !Number.isSafeInteger(node.observedAt) || node.observedAt < 0 || !node.owner.trim()) {
      issues.push(`EVIDENCE_GRAPH_NODE_METADATA_INVALID:${node.evidenceId || 'UNKNOWN'}`);
    }
    if (node.trust === 'AUTHORITATIVE' && !['AUTHORITATIVE_STORE', 'AUTHORITATIVE_READBACK'].includes(node.sourceKind)) {
      issues.push(`EVIDENCE_GRAPH_AUTHORITATIVE_TRUST_SOURCE_MISMATCH:${node.evidenceId}`);
    }
    if (node.trust === 'DETERMINISTIC_DERIVED' && node.sourceKind !== 'RULE_EVALUATOR') {
      issues.push(`EVIDENCE_GRAPH_DERIVED_TRUST_SOURCE_MISMATCH:${node.evidenceId}`);
    }
  }
  const expectedEdges = graph.nodes.map(row => `${row.evidenceId}\u0000${row.predicateRefId}`).sort();
  const actualEdges = graph.edges.map(row => `${row.evidenceId}\u0000${row.predicateRefId}`).sort();
  if (expectedEdges.length !== actualEdges.length || expectedEdges.some((edge, index) => edge !== actualEdges[index])) {
    issues.push('EVIDENCE_GRAPH_EDGE_NODE_CROSSWALK_MISMATCH');
  }
  for (const rule of prepared.ruleProtocol.rules) {
    const trusted = graph.nodes.filter(row => row.predicateRefId === rule.predicateRefId && row.resolvesPredicate
      && (row.trust === 'AUTHORITATIVE' || row.trust === 'DETERMINISTIC_DERIVED'));
    const values = new Set(trusted.map(row => row.verdict).filter(verdict => verdict !== 'UNKNOWN'));
    if (values.has('CONFLICT') || (values.has('TRUE') && values.has('FALSE'))) conflicting.add(rule.predicateRefId);
    else if (values.size === 0) unresolved.add(rule.predicateRefId);
    else if ([...values].some(verdict => verdict !== rule.expectedVerdict)) failed.add(rule.predicateRefId);
  }
  const computedUnresolved = [...new Set([...unresolved, ...failed])].sort();
  const computedConflicts = [...conflicting].sort();
  const verdict: GoalVerdict = conflicting.size ? 'CONFLICT' : unresolved.size ? 'UNKNOWN' : failed.size ? 'FALSE' : 'TRUE';
  if (graph.closureVerdict !== verdict) issues.push('EVIDENCE_GRAPH_CLOSURE_VERDICT_MISMATCH');
  if (!sameCanonicalJson([...graph.unresolvedPredicateRefs].sort(), computedUnresolved)) issues.push('EVIDENCE_GRAPH_UNRESOLVED_SET_MISMATCH');
  if (!sameCanonicalJson([...graph.conflictingPredicateRefs].sort(), computedConflicts)) issues.push('EVIDENCE_GRAPH_CONFLICT_SET_MISMATCH');
  const finalVerdict: GoalVerdict = issues.length ? (verdict === 'CONFLICT' ? 'CONFLICT' : 'UNKNOWN') : verdict;
  return {
    status: issues.length || finalVerdict !== 'TRUE' ? 'BLOCKED' : 'PASS',
    verdict: finalVerdict,
    unresolvedPredicateRefs: computedUnresolved,
    conflictingPredicateRefs: computedConflicts,
    issues,
  };
}

function observation(row: TransitionPredicate, observed: GoalVerdict, status: ProfessionHirePredicateObservation['status'], sourceRefs: string[], basis: string): ProfessionHirePredicateObservation {
  return {
    predicateId: row.predicateId,
    group: row.group,
    expectedVerdict: row.expectedVerdict,
    observedVerdict: observed,
    satisfactionVerdict: satisfies(observed, row.expectedVerdict),
    status,
    sourceRefs,
    basis,
    ...(row.group === 'FORBIDDEN_OUTCOME' ? { polarity: 'FORBIDDEN_OUTCOME_PRESENT' as const } : {}),
  };
}

/**
 * Pure read-only evaluation from the frozen store projection and prepared contracts.
 * The source logic intentionally reuses the authoritative pure profession validators;
 * schedule validation is mirrored here and differentially tested against the service.
 */
function evaluateProfessionHireShadowUnchecked(capture: ProfessionHireAdapterShadowCapture): ProfessionHireShadowEvaluation {
  const { source, prepared, request } = capture;
  const input = parseProfessionHireShadowInput(request.input);
  const blockers: string[] = [];
  if (capture.kind !== 'PROFESSION_HIRE_ADAPTER_SHADOW_CAPTURE' || capture.executionInvocations !== 0 || capture.mutationInvocations !== 0) blockers.push('SHADOW_CAPTURE_KIND_OR_SIDE_EFFECT_COUNTER_INVALID');
  if (capture.sourceFingerprint !== fingerprintLcseJson(source)) blockers.push('SHADOW_SOURCE_FINGERPRINT_MISMATCH');
  const { captureFingerprint, ...captureBody } = capture;
  if (captureFingerprint !== fingerprintLcseJson(captureBody)) blockers.push('SHADOW_CAPTURE_FINGERPRINT_MISMATCH');
  const evidenceGraphCheck = independentlyCheckProfessionHireEvidenceGraph(prepared);
  if (evidenceGraphCheck.status !== 'PASS') blockers.push(`EVIDENCE_GRAPH_RECHECK_BLOCKED:${evidenceGraphCheck.verdict}:${evidenceGraphCheck.issues.join('|')}`);
  if (!capture.adapterIndependentCheck.independentlyReRead || capture.adapterIndependentCheck.verdict !== 'TRUE') blockers.push(`ADAPTER_SECOND_READ_NOT_TRUE:${capture.adapterIndependentCheck.verdict}`);
  if (capture.adapterIndependentCheck.snapshotId !== prepared.snapshot.snapshotId || capture.adapterIndependentCheck.worldVersion !== prepared.snapshot.worldVersion) blockers.push('ADAPTER_SECOND_READ_SNAPSHOT_BINDING_MISMATCH');
  const requiredSecondReadRefs = [...new Set(prepared.ruleProtocol.rules.map(row => row.predicateRefId))].sort();
  const checkedSecondReadRefs = [...new Set(capture.adapterIndependentCheck.checkedPredicateRefs || [])].sort();
  if (requiredSecondReadRefs.length !== checkedSecondReadRefs.length || requiredSecondReadRefs.some((ref, index) => ref !== checkedSecondReadRefs[index])) blockers.push('ADAPTER_SECOND_READ_PREDICATE_COVERAGE_MISMATCH');
  const snapshotCharacter = prepared.snapshot.structures.find(row => row.structureId === input.characterId);
  if (prepared.snapshot.worldVersion !== source.worldVersion || snapshotCharacter?.entityVersion !== source.character.entityVersion) blockers.push('SHADOW_SNAPSHOT_VERSION_DRIFT');
  let payrollCommitment: number | null = null;
  try {
    payrollCommitment = calculateOneMonthPayrollCommitment(source.payrollCharacters as unknown as Parameters<typeof calculateOneMonthPayrollCommitment>[0], input.factionId, input.annualSalary);
  } catch {
    blockers.push('PAYROLL_COMMITMENT_RECALCULATION_FAILED');
  }
  const employeeContractExists = source.character.professions.some(row => row.id === input.contractId);
  const duplicateContractElsewhere = source.payrollCharacters.some(row => row.characterId !== input.characterId && row.professions.some(item => item.id === input.contractId));
  const skillCheck = validateProfessionRoleSkill({
    skill: source.skill as unknown as Parameters<typeof validateProfessionRoleSkill>[0]['skill'],
    minimumTier: input.tier,
    requiredCategory: input.requiredSkillCategory,
    requiredSubCategory: input.requiredSkillSubCategory,
    characterCultivationTier: source.character.cultivationTier ?? Number.NaN,
  });
  const skillVerdict: GoalVerdict = skillCheck.ok ? 'TRUE'
    : source.character.cultivationTier === null && skillCheck.reason === '该岗位能力需要修行支撑，角色修为不能低于能力等阶。' ? 'UNKNOWN' : 'FALSE';
  const openingErrors = validateFactionJobOpening(source.opening);
  const openingMatches = source.opening.title === input.positionName.trim()
    && source.opening.description === input.description.trim()
    && source.opening.annualSalary === input.annualSalary
    && source.opening.positionTier === input.tier
    && source.opening.requiredSkillCategory === input.requiredSkillCategory
    && source.opening.requiredSkillSubCategory === input.requiredSkillSubCategory;
  const openingCapacity = openingErrors.length === 0 && source.opening.active && source.opening.openingsRemaining > 0 && openingMatches;
  const payrollCovered: GoalVerdict = payrollCommitment === null || !Number.isSafeInteger(source.faction.employerBalance) ? 'UNKNOWN'
    : source.faction.employerBalance >= payrollCommitment ? 'TRUE' : 'FALSE';
  const actorCurrent = source.currentProtagonistCharacterId === request.actorId
    && request.actorId === input.characterId
    && request.principalKind === 'PLAYER'
    && request.principalId === request.activePrincipalId;
  const lifeStatusKnown = source.character.lifeStatus === 'alive' || source.character.lifeStatus === 'deceased';
  const employeeAlive: GoalVerdict = lifeStatusKnown ? (source.character.lifeStatus === 'deceased' ? 'FALSE' : 'TRUE') : 'UNKNOWN';
  const worldVersionValid: GoalVerdict = Number.isSafeInteger(source.worldVersion) && source.worldVersion >= 0 ? 'TRUE' : 'UNKNOWN';
  const entityVersionValid: GoalVerdict = Number.isSafeInteger(source.character.entityVersion) && source.character.entityVersion >= 0 ? 'TRUE' : 'UNKNOWN';
  const identityRefs = new Set(prepared.snapshot.structures.map(row => row.structureId));
  const schedule = scheduleVerdict(input.schedule);
  const primitive: Record<string, { verdict: GoalVerdict; basis: string; refs: string[] }> = {
    'hire.employee.exists': { verdict: source.characterMatchCount === 1 ? 'TRUE' : 'FALSE', basis: '冻结的 CharacterId 唯一解析结果。', refs: [`character-store:${input.characterId}`] },
    'hire.employee.alive': { verdict: employeeAlive, basis: lifeStatusKnown ? `冻结 lifeStatus=${source.character.lifeStatus}。` : 'lifeStatus 缺失或不受识别；不将缺失状态推断为存活。', refs: [`character-store:${input.characterId}:lifeStatus`] },
    'hire.contract.id.available': { verdict: !employeeContractExists && !duplicateContractElsewhere ? 'TRUE' : 'FALSE', basis: '冻结的员工合同列表与全角色合同 ID 扫描。', refs: [`character-store:${input.characterId}:professions`, 'character-store:all:professionIds'] },
    'hire.skill.qualified': { verdict: skillVerdict, basis: skillCheck.ok ? 'validateProfessionRoleSkill 纯规则计算通过。' : skillVerdict === 'UNKNOWN' ? '该技能类别需要修为支撑，但冻结快照未提供可确认的修为等级；保持 UNKNOWN。' : skillCheck.reason || 'validateProfessionRoleSkill 纯规则计算未通过。', refs: [`character-store:${input.characterId}:skills:${input.skillId}`] },
    'hire.faction.exists': { verdict: source.factionMatchCount === 1 ? 'TRUE' : 'FALSE', basis: '冻结世界图中的 factionId 唯一解析结果。', refs: [`world-store:faction:${input.factionId}`] },
    'hire.faction.tier.supports.position': { verdict: source.faction.tier >= input.tier ? 'TRUE' : 'FALSE', basis: `冻结 faction tier=${source.faction.tier} 与岗位 tier=${input.tier} 比较。`, refs: [`world-store:faction:${input.factionId}:tier`] },
    'hire.opening.matches.contract': { verdict: openingCapacity ? 'TRUE' : 'FALSE', basis: openingErrors.length ? `招聘岗位结构验证失败：${openingErrors.join('|')}` : '冻结岗位状态、名额及合同参数逐项比较。', refs: [`world-store:job-opening:${input.jobOpeningId}`] },
    'hire.employer.one-month-payroll.covered': { verdict: payrollCovered, basis: payrollCommitment === null ? '冻结工资数据无效，现有纯规则无法重算；保留 UNKNOWN。' : `按现有逐合同向上取整规则重算一个月承诺 ${payrollCommitment}，与冻结余额 ${source.faction.employerBalance} 比较；不扣款、不预留。`, refs: [`world-store:faction:${input.factionId}:currency`, 'profession-rules:calculateOneMonthPayrollCommitment'] },
    'hire.world.version.current': { verdict: worldVersionValid, basis: `冻结 worldVersion=${source.worldVersion}。`, refs: ['game-store:worldVersion'] },
    'hire.character.entity-version.current': { verdict: entityVersionValid, basis: `冻结 entityVersion=${source.character.entityVersion}。`, refs: [`character-store:${input.characterId}:entityVersion`] },
    'hire.employee.deceased-at-commit': { verdict: invert(employeeAlive), basis: '显式反向判定 deceased；未知 lifeStatus 保持 UNKNOWN。', refs: [`character-store:${input.characterId}:lifeStatus`] },
    'hire.opening.overbooked': { verdict: invert(openingCapacity ? 'TRUE' : (source.opening && Number.isSafeInteger(source.opening.openingsRemaining) ? 'FALSE' : 'UNKNOWN')), basis: '按当前 Adapter 的 openingCapacity 语义复核；其判定包含岗位无效、关闭、参数不匹配或无剩余名额，并非仅检查名额为负。', refs: [`world-store:job-opening:${input.jobOpeningId}`] },
    'hire.payroll.underfunded': { verdict: invert(payrollCovered), basis: '显式比较雇主资金与完整一个月工资承诺；非安全整数余额不被推断为已证明不足。', refs: [`world-store:faction:${input.factionId}:currency`, 'profession-rules:calculateOneMonthPayrollCommitment'] },
    'hire.actor.current-principal': { verdict: actorCurrent ? 'TRUE' : 'FALSE', basis: '冻结主角身份、actorId、principalKind 与活动 principal 一致性检查。', refs: ['character-store:protagonistId', 'lcse-request:principal'] },
  };
  const identity: Record<string, { verdict: GoalVerdict; basis: string; refs: string[] }> = {
    'hire.pid.character': { verdict: identityRefs.has(input.characterId) ? 'TRUE' : 'FALSE', basis: 'Canonical snapshot 中存在同一 characterId。', refs: [`snapshot:${prepared.snapshot.snapshotId}:${input.characterId}`] },
    'hire.pid.faction': { verdict: identityRefs.has(input.factionId) ? 'TRUE' : 'FALSE', basis: 'Canonical snapshot 中存在同一 factionId。', refs: [`snapshot:${prepared.snapshot.snapshotId}:${input.factionId}`] },
    'hire.pid.opening': { verdict: identityRefs.has(input.jobOpeningId) ? 'TRUE' : 'FALSE', basis: 'Canonical snapshot 中存在同一 jobOpeningId。', refs: [`snapshot:${prepared.snapshot.snapshotId}:${input.jobOpeningId}`] },
    'hire.pid.skill': { verdict: identityRefs.has(input.skillId) ? 'TRUE' : 'FALSE', basis: 'Canonical snapshot 中存在同一 skillId。', refs: [`snapshot:${prepared.snapshot.snapshotId}:${input.skillId}`] },
    'hire.pid.contract': { verdict: input.contractId.trim() && prepared.goalContract.goalId === `goal:${input.contractId}` && prepared.eventTask.eventId === `event:profession.hire:${input.contractId}` && prepared.eventTask.goalId === prepared.goalContract.goalId ? 'TRUE' : 'FALSE', basis: '同时校验请求 contractId、Goal 身份锚与 Event 身份锚；合同 ID 可用性另由 P_EXEC 规则检查。', refs: [`request:contractId:${input.contractId}`, `goal:goal:${input.contractId}`, `event:event:profession.hire:${input.contractId}`] },
  };
  const rows: ProfessionHirePredicateObservation[] = [];
  const addMapped = (list: readonly TransitionPredicate[], map: Record<string, { verdict: GoalVerdict; basis: string; refs: string[] }>, fallbackPrefix: string) => {
    for (const pred of list) {
      const key = pred.sourcePredicateRefId || pred.predicateId;
      const mapped = map[key] || map[pred.predicateId]
        || (pred.predicateId === 'hire.pexec.schedule.valid' ? { ...schedule, refs: ['request:schedule'] } : undefined);
      if (!mapped) {
        rows.push(observation(pred, 'UNKNOWN', 'UNRESOLVED', [], `${fallbackPrefix} 未找到独立 evaluator 映射。`));
        blockers.push(`UNMAPPED_TRANSITION_PREDICATE:${pred.predicateId}`);
      } else {
        rows.push(observation(pred, mapped.verdict, 'EVALUATED', mapped.refs, mapped.basis));
      }
    }
  };
  addMapped(prepared.transitionSpecification.preconditions, primitive, '前置条件');
  addMapped(prepared.transitionSpecification.identityInvariants, identity, '身份不变量');
  addMapped(prepared.transitionSpecification.executionConstraints, primitive, '执行约束');
  addMapped(prepared.transitionSpecification.forbiddenOutcomes, primitive, '禁止结果');
  for (const pred of prepared.transitionSpecification.taskConstraints) {
    rows.push(observation(pred, 'UNKNOWN', 'DEFERRED_UNTIL_COMMIT_READBACK', [], 'P_TASK 必须由真实提交后的权威回读验证；Shadow 预备阶段不能伪造结果。'));
  }
  for (const pred of prepared.transitionSpecification.postconditions) {
    rows.push(observation(pred, 'UNKNOWN', 'DEFERRED_UNTIL_COMMIT_READBACK', [], '后置条件尚无本轮真实提交后的 Readback 工件。'));
  }
  const expectedPredicates = [
    ...prepared.transitionSpecification.preconditions,
    ...prepared.transitionSpecification.identityInvariants,
    ...prepared.transitionSpecification.executionConstraints,
    ...prepared.transitionSpecification.forbiddenOutcomes,
    ...prepared.transitionSpecification.taskConstraints,
    ...prepared.transitionSpecification.postconditions,
  ];
  const observationIds = new Set(rows.map(row => row.predicateId));
  const unmapped = expectedPredicates.filter(row => !observationIds.has(row.predicateId)).map(row => row.predicateId);
  if (unmapped.length) blockers.push(...unmapped.map(id => `TRANSITION_PREDICATE_NOT_ACCOUNTED:${id}`));
  const preCommitVerdict = aggregate([...rows.filter(row => row.status === 'EVALUATED').map(row => row.satisfactionVerdict), evidenceGraphCheck.verdict]);
  const ruleObservations = new Map<string, GoalVerdict>();
  for (const row of rows) ruleObservations.set(row.predicateId, row.observedVerdict);
  for (const [ref, item] of Object.entries(primitive)) ruleObservations.set(ref, item.verdict);
  for (const [ref, item] of Object.entries(identity)) ruleObservations.set(ref, item.verdict);
  const divergences: Array<{ predicateRefId: string; adapterVerdict: GoalVerdict; pureVerdict: GoalVerdict }> = [];
  const unmappedRuleRefs: string[] = [];
  let compared = 0;
  for (const rule of prepared.ruleProtocol.rules) {
    const pureVerdict = ruleObservations.get(rule.predicateRefId);
    if (pureVerdict === undefined) { unmappedRuleRefs.push(rule.predicateRefId); continue; }
    compared += 1;
    if (pureVerdict === rule.observedVerdict) continue;
    divergences.push({ predicateRefId: rule.predicateRefId, adapterVerdict: rule.observedVerdict, pureVerdict });
  }
  const deferred = rows.filter(row => row.status === 'DEFERRED_UNTIL_COMMIT_READBACK').length;
  if (unmappedRuleRefs.length) blockers.push(...unmappedRuleRefs.map(ref => `ADAPTER_RULE_NOT_RECOMPUTED:${ref}`));
  if (divergences.length) blockers.push(...divergences.map(row => `ADAPTER_PURE_DIFFERENTIAL_DIVERGENCE:${row.predicateRefId}`));
  if (prepared.transitionSpecification.authorizationAssessment.status !== 'IMPLEMENTED') blockers.push('PROFESSION_HIRE_AUTHORIZATION_NOT_ESTABLISHED');
  if (deferred) blockers.push('POST_COMMIT_TASK_AND_READBACK_REQUIREMENTS_DEFERRED');
  const readbackRequirements = prepared.transitionSpecification.readbackRequirements.map(row => ({
    readbackId: row.readbackId,
    predicateRefId: row.predicateRefId,
    stage: row.stage,
    status: 'NOT_PERFORMED' as const,
    reason: 'Shadow capture does not execute the hire operation and therefore cannot produce a real stage or post-commit readback.',
  }));
  return {
    evaluatorVersion: PROFESSION_HIRE_PURE_EVALUATOR_VERSION,
    sourceFingerprint: capture.sourceFingerprint,
    preCommitVerdict,
    fullTransitionVerdict: aggregate([...rows.map(row => row.satisfactionVerdict), evidenceGraphCheck.verdict]),
    predicateObservations: rows,
    evidenceGraphCheck,
    transitionCoverage: {
      totalDeclared: expectedPredicates.length,
      evaluated: rows.filter(row => row.status === 'EVALUATED').length,
      deferredUntilCommitReadback: deferred,
      unmapped,
      complete: unmapped.length === 0 && rows.length === expectedPredicates.length,
    },
    differential: {
      status: divergences.length ? 'DIVERGED' : unmappedRuleRefs.length ? 'INCOMPLETE' : 'MATCH',
      compared,
      matched: compared - divergences.length,
      divergences,
      unmappedRuleRefs,
    },
    readbackRequirements,
    blockers: [...new Set(blockers)],
    writePromotionAllowed: false,
  };
}

/** Public fail-closed evaluator; malformed or tampered frozen captures never escape as thrown errors. */
export function evaluateProfessionHireShadow(capture: ProfessionHireAdapterShadowCapture): ProfessionHireShadowEvaluation {
  try { return evaluateProfessionHireShadowUnchecked(capture); }
  catch {
    return {
      evaluatorVersion: PROFESSION_HIRE_PURE_EVALUATOR_VERSION,
      sourceFingerprint: '',
      preCommitVerdict: 'UNKNOWN',
      fullTransitionVerdict: 'UNKNOWN',
      predicateObservations: [],
      evidenceGraphCheck: {
        status: 'BLOCKED', verdict: 'UNKNOWN', unresolvedPredicateRefs: [], conflictingPredicateRefs: [],
        issues: ['MALFORMED_CAPTURE_OR_EVALUATOR_INPUT'],
      },
      differential: { status: 'INCOMPLETE', compared: 0, matched: 0, divergences: [], unmappedRuleRefs: [] },
      transitionCoverage: { totalDeclared: 0, evaluated: 0, deferredUntilCommitReadback: 0, unmapped: [], complete: false },
      readbackRequirements: [],
      blockers: ['SHADOW_CAPTURE_MALFORMED_OR_EVALUATION_FAILED'],
      writePromotionAllowed: false,
    };
  }
}

/** Fixed-order integration: adapter capture -> pure evaluator -> differential report. */
export async function runProfessionHireShadow(request: LcseOperationRequest, adapter: ProfessionHireShadowAdapterPort, captureSource: ProfessionHireFrozenSourceProvider): Promise<{ capture: ProfessionHireAdapterShadowCapture; evaluation: ProfessionHireShadowEvaluation }> {
  const capture = await captureProfessionHireAdapterShadow(request, adapter, captureSource);
  return { capture, evaluation: evaluateProfessionHireShadow(capture) };
}

/**
 * Validates only a caller-supplied, pre-existing production receipt/readback artifact.
 * No receipt, report or world state is generated here. Missing artifacts remain NOT_PERFORMED.
 */
export function verifyProfessionHireReadbackArtifact(
  capture: ProfessionHireAdapterShadowCapture,
  artifact?: ProfessionHireReadbackArtifact | null,
): ProfessionHireReadbackVerification {
  if (!artifact) return { status: 'NOT_PERFORMED', committedReadback: null, goalResult: null, blockers: ['REAL_COMMITTED_READBACK_ARTIFACT_NOT_SUPPLIED'] };
  if (artifact.origin !== 'EXISTING_RUNTIME_CAPTURE' || typeof artifact.artifactRef !== 'string' || !artifact.artifactRef.trim()) {
    return { status: 'REJECTED', committedReadback: null, goalResult: null, blockers: ['READBACK_ARTIFACT_PROVENANCE_NOT_ACCEPTED'] };
  }
  if (!artifact.receipt || artifact.receipt.source !== 'GAME_DOMAIN_EXECUTOR'
    || artifact.receipt.operationType !== 'profession.hire'
    || artifact.receipt.status !== 'COMMITTED') {
    return { status: 'REJECTED', committedReadback: null, goalResult: null, blockers: ['READBACK_RECEIPT_NOT_A_COMMITTED_PROFESSION_HIRE_RUNTIME_RECEIPT'] };
  }
  let committedReadback: ReturnType<typeof validateCommittedReadback>;
  let goalResult: ReturnType<typeof verifyGoalResult>;
  try {
    committedReadback = validateCommittedReadback(artifact.report, capture.prepared.goalContract, artifact.receipt);
    const observations: GoalResultObservation[] = (artifact.report?.observations || []).map(row => ({
    predicateRefId: row.predicateRefId,
    verdict: row.verdict,
    source: row.sourceKind === 'AUTHORITATIVE_READBACK' ? 'authoritative_readback'
      : row.sourceKind === 'DOMAIN_EVENT' ? 'domain_event' : 'transaction_receipt',
    evidenceRef: row.evidenceId,
  }));
    goalResult = verifyGoalResult(capture.prepared.goalContract, observations);
  } catch {
    return { status: 'REJECTED', committedReadback: null, goalResult: null, blockers: ['READBACK_ARTIFACT_STRUCTURE_INVALID'] };
  }
  const blockers = [
    ...committedReadback.blockers,
    ...(goalResult.verdict === 'TRUE' ? [] : [`GOAL_RESULT_NOT_VERIFIED:${goalResult.verdict}:${goalResult.classification}`]),
  ];
  if (!committedReadback.valid || goalResult.verdict !== 'TRUE') {
    return { status: goalResult.verdict === 'UNKNOWN' || goalResult.verdict === 'CONFLICT' ? 'UNRESOLVED' : 'REJECTED', committedReadback, goalResult, blockers };
  }
  // A self-declared origin string is not a trusted persisted-ledger lookup or authenticated attestation.
  // Until a trusted runtime artifact resolver is wired, valid-shaped caller input cannot be promoted to VERIFIED.
  return {
    status: 'UNRESOLVED', committedReadback, goalResult,
    blockers: ['READBACK_ARTIFACT_PERSISTED_PROVENANCE_NOT_VERIFIED'],
  };
}
