import { allWorldFactions } from '../../domain/worldTerritory';
import { MAX_PROGRESSION_TIER, MIN_PROGRESSION_TIER } from '../../domain/numericRulePack';
import '../v214ModelExtensions';
import '../v215ModelExtensions';
import '../v427ModelExtensions';
import type { FactionPositionRoleKind, FactionPositionTier } from '../factionPositionRules';
import { validateFactionPositionPolicy } from '../factionPositionRules';
import type { Character, Country, Faction, Profession, Skill } from '../../types';
import type { FactionJobOpening } from '../v215ModelExtensions';
import { createProfessionHireEventTaskDraft } from '../eventTaskExamples';
import { createProfessionHireTransitionSpecification } from '../transitionSpecificationExamples';
import { type GoalConditionEvidence, type GoalResultObservation, type GoalVerdict } from '../goalContract';
import { markGoalContractStructurallyValidated } from '../eventTask';
import { validateProfessionRoleSkill, validateFactionJobOpening, calculateOneMonthPayrollCommitment } from '../professionRules';
import { validateProfessionSchedule, hireCharacterToFaction } from '../../services/professionalService';
import { useCharacterStore } from '../../stores/useCharacterStore';
import { useGameStore } from '../../stores/useGameStore';
import { useWorldStore } from '../../stores/useWorldStore';
import { getDomainEventJournalSnapshot, flushDomainEventJournal } from '../../services/domainEventJournal';
import { buildCanonicalStructureSnapshot } from './structureSnapshot';
import { buildRuleProtocol } from './ruleProtocol';
import { buildEvidenceGraph } from './evidenceGraph';
import { compileGameSIRProgram } from './sirCompiler';
import { buildIndependentCheck } from './independentChecker';
import { validateCommittedReadback } from './readback';
import type { LcseDomainAdapter, LcseOperationRequest } from './adapter';
import type { LcsePermit } from './permitGate';
import type { LcseAuthorizationRequest, LcseExecutionReceipt, LcseIndependentCheck, LcsePreparedOperation, LcseReadbackReport, LcseEvidenceNode, LcseRiskLevel } from '../lcseRuntime';
import type { GoalContract } from '../goalContract';
import type { EventTask } from '../eventTask';
import type { TransitionSpecification } from '../transitionSpecification';
import type { LcseOperationRun } from './persistence';
import { fingerprintLcseJson } from '../lcseRuntime';
import { PROFESSION_HIRE_ADAPTER_VERSION } from './professionHireAdapterVersion';

export const PROFESSION_HIRE_OPERATION = 'profession.hire';
const ADAPTER_VERSION = PROFESSION_HIRE_ADAPTER_VERSION;
const RISK_LEVEL: LcseRiskLevel = 'MEDIUM';

type HireInput = {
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
  organizationPositionRoleKind?: FactionPositionRoleKind;
  organizationPositionTier?: FactionPositionTier;
  schedule?: unknown;
};

interface HireState {
  character: Character;
  skill: Skill;
  faction: Faction;
  opening: FactionJobOpening;
  worldVersion: number;
  worldTime: number;
  payrollCommitment: number;
  employerBalance: number;
  schedule: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseHireInput(value: unknown): HireInput {
  if (!isRecord(value)) throw new Error('LCSE_HIRE_INPUT_INVALID');
  const allowed = ['contractId', 'characterId', 'factionId', 'skillId', 'positionName', 'description', 'annualSalary', 'tier', 'jobOpeningId', 'requiredSkillCategory', 'requiredSkillSubCategory', 'organizationPositionRoleKind', 'organizationPositionTier', 'schedule'];
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new Error('LCSE_HIRE_INPUT_UNKNOWN_FIELD');
  const textFields = ['contractId', 'characterId', 'factionId', 'skillId', 'positionName', 'description', 'jobOpeningId', 'requiredSkillCategory', 'requiredSkillSubCategory'] as const;
  for (const key of textFields) if (typeof value[key] !== 'string' || !(value[key] as string).trim()) throw new Error(`LCSE_HIRE_INPUT_FIELD_INVALID:${key}`);
  if (!Number.isSafeInteger(value.annualSalary) || Number(value.annualSalary) < 0) throw new Error('LCSE_HIRE_INPUT_ANNUAL_SALARY_INVALID');
  if (!Number.isInteger(value.tier) || Number(value.tier) < MIN_PROGRESSION_TIER || Number(value.tier) > MAX_PROGRESSION_TIER) throw new Error('LCSE_HIRE_INPUT_TIER_INVALID');
  if (value.organizationPositionRoleKind !== undefined
    && !['leader', 'owner', 'controller', 'manager', 'supervisor', 'executive', 'custom'].includes(String(value.organizationPositionRoleKind))) {
    throw new Error('LCSE_HIRE_INPUT_ORGANIZATION_POSITION_ROLE_KIND_INVALID');
  }
  if (value.organizationPositionTier !== undefined
    && (!Number.isInteger(value.organizationPositionTier) || Number(value.organizationPositionTier) < 1 || Number(value.organizationPositionTier) > 5)) {
    throw new Error('LCSE_HIRE_INPUT_ORGANIZATION_POSITION_TIER_INVALID');
  }
  if ((value.organizationPositionRoleKind === undefined) !== (value.organizationPositionTier === undefined)) {
    throw new Error('LCSE_HIRE_INPUT_ORGANIZATION_POSITION_GRADE_INCOMPLETE');
  }
  return {
    contractId: String(value.contractId), characterId: String(value.characterId), factionId: String(value.factionId), skillId: String(value.skillId),
    positionName: String(value.positionName), description: String(value.description), annualSalary: Number(value.annualSalary), tier: Number(value.tier),
    jobOpeningId: String(value.jobOpeningId), requiredSkillCategory: String(value.requiredSkillCategory), requiredSkillSubCategory: String(value.requiredSkillSubCategory),
    ...(value.organizationPositionRoleKind !== undefined ? { organizationPositionRoleKind: String(value.organizationPositionRoleKind) as FactionPositionRoleKind } : {}),
    ...(value.organizationPositionTier !== undefined ? { organizationPositionTier: Number(value.organizationPositionTier) as FactionPositionTier } : {}),
    ...(value.schedule !== undefined ? { schedule: structuredClone(value.schedule) } : {}),
  };
}

function locateFaction(countries: readonly Country[], factionId: string): Faction[] {
  return allWorldFactions(countries).filter(row => row.id === factionId);
}

function uniqueCharacter(characterId: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === characterId);
  if (matches.length !== 1) throw new Error(matches.length ? 'LCSE_HIRE_CHARACTER_ID_AMBIGUOUS' : 'LCSE_HIRE_CHARACTER_NOT_FOUND');
  return matches[0];
}

function captureHireState(request: LcseOperationRequest): HireState {
  const input = parseHireInput(request.input);
  const character = uniqueCharacter(input.characterId);
  const skillMatches = character.skills.filter(row => row.id === input.skillId);
  if (skillMatches.length !== 1) throw new Error(skillMatches.length ? 'LCSE_HIRE_SKILL_ID_AMBIGUOUS' : 'LCSE_HIRE_SKILL_NOT_FOUND');
  const skill = skillMatches[0];
  const factionMatches = locateFaction(useWorldStore.getState().countries || [], input.factionId);
  if (factionMatches.length !== 1) throw new Error(factionMatches.length ? 'LCSE_HIRE_FACTION_ID_AMBIGUOUS' : 'LCSE_HIRE_FACTION_NOT_FOUND');
  const faction = factionMatches[0];
  const openingMatches = (faction.jobOpenings || []).filter(row => row.id === input.jobOpeningId);
  if (openingMatches.length !== 1) throw new Error(openingMatches.length ? 'LCSE_HIRE_OPENING_ID_AMBIGUOUS' : 'LCSE_HIRE_OPENING_NOT_FOUND');
  const opening = openingMatches[0];
  const schedule = validateProfessionSchedule(input.schedule);
  const world = useGameStore.getState();
  const allCharacters = useCharacterStore.getState().getAllCharacters();
  return {
    character, skill, faction, opening,
    worldVersion: world.worldVersion || 0,
    worldTime: world.gameTimeInHours || 0,
    payrollCommitment: calculateOneMonthPayrollCommitment(allCharacters, input.factionId, input.annualSalary),
    employerBalance: faction.assets?.currency ?? 0,
    schedule,
  };
}

function hireRuleResults(input: HireInput, state: HireState): Array<{ ref: string; expected: 'TRUE' | 'FALSE'; observed: GoalVerdict; description: string; layer: 0 | 1 | 2 | 3 | 4 | 5 }> {
  const allCharacters = useCharacterStore.getState().getAllCharacters();
  const employeeContractExists = state.character.professions.some(row => row.id === input.contractId);
  const duplicateContractElsewhere = allCharacters.some(row => row.characterId !== input.characterId && row.professions.some(item => item.id === input.contractId));
  const skillCheck = validateProfessionRoleSkill({ skill: state.skill as any, minimumTier: input.tier,
    requiredCategory: input.requiredSkillCategory, requiredSubCategory: input.requiredSkillSubCategory,
    characterCultivationTier: state.character.combatStats.cultivationLevel.tier });
  const openingErrors = validateFactionJobOpening(state.opening);
  const openingMatches = state.opening.title === input.positionName.trim() && state.opening.description === input.description.trim()
    && state.opening.annualSalary === input.annualSalary && state.opening.positionTier === input.tier
    && state.opening.requiredSkillCategory === input.requiredSkillCategory
    && state.opening.requiredSkillSubCategory === input.requiredSkillSubCategory;
  const positionPolicyErrors = state.faction.positionPolicy?.enabled
    ? validateFactionPositionPolicy(state.faction.positionPolicy) : [];
  const positionPolicyEnabled = !!state.faction.positionPolicy?.enabled;
  const positionGradeMatches = positionPolicyEnabled
    ? positionPolicyErrors.length === 0
      && !!input.organizationPositionRoleKind
      && input.organizationPositionTier !== undefined
      && state.opening.organizationPositionRoleKind === input.organizationPositionRoleKind
      && state.opening.organizationPositionTier === input.organizationPositionTier
      && input.organizationPositionTier >= state.faction.positionPolicy!.initialTierByRoleKind[input.organizationPositionRoleKind]
    : input.organizationPositionRoleKind === undefined && input.organizationPositionTier === undefined;
  const alive = (state.character as any).lifeStatus !== 'deceased';
  const factionTier = state.faction.tier >= input.tier;
  const openingCapacity = openingErrors.length === 0 && state.opening.active && state.opening.openingsRemaining > 0 && openingMatches;
  const payrollCovered = Number.isSafeInteger(state.employerBalance) && state.employerBalance >= state.payrollCommitment;
  const protagonist = useCharacterStore.getState().getProtagonist();
  const actorIsCurrentProtagonist = !!protagonist && protagonist.characterId === requestPrincipalActor(input.characterId);
  const worldVersionValid = Number.isSafeInteger(state.worldVersion) && state.worldVersion >= 0;
  const entityVersionValid = Number.isSafeInteger(state.character.entityVersion ?? 0) && Number(state.character.entityVersion ?? 0) >= 0;
  return [
    { ref: 'hire.employee.exists', expected: 'TRUE', observed: 'TRUE', description: '稳定 characterId 唯一定位角色。', layer: 3 },
    { ref: 'hire.employee.alive', expected: 'TRUE', observed: alive ? 'TRUE' : 'FALSE', description: '员工未处于 deceased 状态。', layer: 2 },
    { ref: 'hire.contract.id.available', expected: 'TRUE', observed: (!employeeContractExists && !duplicateContractElsewhere) ? 'TRUE' : 'FALSE', description: '合同 ID 未被当前角色或其他角色占用。', layer: 3 },
    { ref: 'hire.skill.qualified', expected: 'TRUE', observed: skillCheck.ok ? 'TRUE' : 'FALSE', description: '技能类别、方向、技能等级与修为满足职业规则。', layer: 2 },
    { ref: 'hire.faction.exists', expected: 'TRUE', observed: 'TRUE', description: '组织 ID 唯一解析。', layer: 2 },
    { ref: 'hire.faction.tier.supports.position', expected: 'TRUE', observed: factionTier ? 'TRUE' : 'FALSE', description: '组织等阶支持岗位等阶。', layer: 2 },
    { ref: 'hire.opening.matches.contract', expected: 'TRUE', observed: openingCapacity ? 'TRUE' : 'FALSE', description: '招聘岗位有效、可用且与合同参数一致。', layer: 2 },
    { ref: 'hire.position.grade.valid', expected: 'TRUE', observed: positionGradeMatches ? 'TRUE' : 'FALSE', description: '组织启用 C 层五阶策略时，招聘合同必须与公开岗位类别/等级一致且不低于起始等级；旧组织不推断等级。', layer: 2 },
    { ref: 'hire.employer.one-month-payroll.covered', expected: 'TRUE', observed: payrollCovered ? 'TRUE' : 'FALSE', description: '组织资金覆盖当前及新增合同一个月工资承诺；不扣款、不预留。', layer: 2 },
    { ref: 'hire.world.version.current', expected: 'TRUE', observed: worldVersionValid ? 'TRUE' : 'UNKNOWN', description: '捕获当前有效 worldVersion。', layer: 4 },
    { ref: 'hire.character.entity-version.current', expected: 'TRUE', observed: entityVersionValid ? 'TRUE' : 'UNKNOWN', description: '角色实体版本有效。', layer: 3 },
    { ref: 'hire.employee.deceased-at-commit', expected: 'FALSE', observed: alive ? 'FALSE' : 'TRUE', description: '禁止已故角色入职。', layer: 0 },
    { ref: 'hire.opening.overbooked', expected: 'FALSE', observed: openingCapacity ? 'FALSE' : 'TRUE', description: '禁止招聘岗位名额无效或不足。', layer: 0 },
    { ref: 'hire.payroll.underfunded', expected: 'FALSE', observed: payrollCovered ? 'FALSE' : 'TRUE', description: '禁止组织资金无法覆盖一个月工资承诺。', layer: 0 },
    { ref: 'hire.actor.current-principal', expected: 'TRUE', observed: actorIsCurrentProtagonist ? 'TRUE' : 'FALSE', description: '该入口仅允许当前玩家主角代表自己申请岗位。', layer: 0 },
  ];
}

// Internal helper used only by the rule evaluator above to keep actor policy tied to the submitted target.
function requestPrincipalActor(characterId: string): string { return characterId; }

function makeRuntimeComponents(request: LcseOperationRequest, goalContract: GoalContract, eventTask: EventTask,
  transitionSpecification: TransitionSpecification, state: HireState, snapshotId: string) {
  const input = parseHireInput(request.input);
  const snapshot = buildCanonicalStructureSnapshot({
    snapshotId, capturedAt: Date.now(), worldTime: state.worldTime, worldVersion: state.worldVersion,
    canonicalizerId: 'game-lcse.canonical-structure-snapshot', canonicalizerVersion: '1.0.0', completeness: 'CLOSED_FOR_OPERATION_SCOPE',
    limitations: ['快照只对 profession.hire 本次操作的 character/faction/job-opening/ability 范围闭合，不声明整个世界闭合。',
      'Faction 与 JobOpening 通过 worldVersion 版本边界保护；它们没有独立 entityVersion。'],
    structures: [
      { structureId: input.characterId, structureType: 'character', schemaVersion: 1, lifecycleStatus: (state.character as any).lifeStatus === 'deceased' ? 'deceased' : 'active',
        entityVersion: state.character.entityVersion ?? 0, versionScope: 'ENTITY', owner: 'game', sourceRef: `character-store:${input.characterId}`,
        payload: { characterId: input.characterId, lifeStatus: (state.character as any).lifeStatus ?? 'unknown', professionIds: state.character.professions.map(row => row.id), skillIds: state.character.skills.map(row => row.id) } },
      { structureId: `principal:${request.principalId}`, structureType: 'player-principal', schemaVersion: 1, lifecycleStatus: 'active', entityVersion: null,
        versionScope: 'NONE', owner: 'game', sourceRef: `player-session:${request.principalId}`,
        payload: { principalId: request.principalId, activePrincipalId: request.activePrincipalId, principalKind: request.principalKind,
          actorId: request.actorId, currentProtagonistCharacterId: useCharacterStore.getState().getProtagonist()?.characterId ?? null } },
      { structureId: input.skillId, structureType: 'ability', schemaVersion: 1, lifecycleStatus: 'active', entityVersion: state.character.entityVersion ?? 0,
        versionScope: 'ENTITY', owner: 'game', sourceRef: `character-store:${input.characterId}:skills`,
        payload: { skillId: state.skill.id, category: (state.skill as any).category ?? null, subCategory: (state.skill as any).subCategory ?? null,
          tier: state.skill.tier, type: state.skill.type } },
      { structureId: input.factionId, structureType: 'faction', schemaVersion: 1, lifecycleStatus: 'active', entityVersion: null,
        versionScope: 'WORLD', owner: 'game', sourceRef: `world-store:faction:${input.factionId}`,
        payload: {
          factionId: state.faction.id,
          tier: state.faction.tier,
          currency: state.employerBalance,
          // Preserve every independent relation in the pre-state snapshot. Hiring
          // changes only the job opening; membership and student enrollment are
          // separate domain operations under PRE-07.
          members: [...(state.faction.members || [])],
          memberCharacterIds: [...(state.faction.memberCharacterIds || [])],
          enrollments: structuredClone(state.faction.enrollments || []),
          enrollmentCharacterIds: (state.faction.enrollments || []).map(row => row.characterId),
          positionPolicy: state.faction.positionPolicy ? structuredClone(state.faction.positionPolicy) : null,
        } },
      { structureId: input.jobOpeningId, structureType: 'job-opening', schemaVersion: 1, lifecycleStatus: state.opening.active ? 'active' : 'inactive', entityVersion: null,
        versionScope: 'WORLD', owner: 'game', sourceRef: `world-store:job-opening:${input.factionId}:${input.jobOpeningId}`,
        payload: { ...state.opening } },
    ],
  });

  const evaluated = hireRuleResults(input, state);
  const rules: Array<{ ruleId: string; predicateRefId: string; layer: 0 | 1 | 2 | 3 | 4 | 5; ruleRef: string; description: string; expectedVerdict: 'TRUE' | 'FALSE'; observedVerdict: GoalVerdict; evidenceRefs: string[] }> = [];
  for (const row of evaluated) rules.push({ ruleId: `hire.rule.${row.ref}`, predicateRefId: row.ref, layer: row.layer,
    ruleRef: 'domain.lcse.professionHireAdapter.hireRuleResults', description: row.description,
    expectedVerdict: row.expected, observedVerdict: row.observed, evidenceRefs: [`hire.evidence.${row.ref}`] });
  for (const row of transitionSpecification.identityInvariants) {
    const observed: GoalVerdict = row.predicateId === 'hire.pid.character' ? (snapshot.structures.filter(s => s.structureId === input.characterId).length === 1 ? 'TRUE' : 'FALSE')
      : row.predicateId === 'hire.pid.faction' ? (snapshot.structures.filter(s => s.structureId === input.factionId).length === 1 ? 'TRUE' : 'FALSE')
      : row.predicateId === 'hire.pid.opening' ? (snapshot.structures.filter(s => s.structureId === input.jobOpeningId).length === 1 ? 'TRUE' : 'FALSE')
      : row.predicateId === 'hire.pid.skill' ? (snapshot.structures.filter(s => s.structureId === input.skillId).length === 1 ? 'TRUE' : 'FALSE')
      : 'TRUE';
    rules.push({ ruleId: `hire.rule.${row.predicateId}`, predicateRefId: row.predicateId, layer: 3, ruleRef: 'domain.lcse.professionHireAdapter.P_id', description: row.description,
      expectedVerdict: 'TRUE', observedVerdict: observed, evidenceRefs: [`hire.evidence.${row.predicateId}`] });
  }
  for (const row of transitionSpecification.executionConstraints) {
    const linked = evaluated.find(item => item.ref === row.sourcePredicateRefId);
    // captureHireState() has already run the authoritative validateProfessionSchedule:
    // undefined is intentionally allowed, while any supplied invalid schedule throws
    // before contract preparation. Therefore the optional schedule P_EXEC predicate
    // is TRUE here only after that domain validation boundary has succeeded.
    const observed: GoalVerdict = row.predicateId === 'hire.pexec.schedule.valid'
      ? 'TRUE' : (linked?.observed ?? 'UNKNOWN');
    rules.push({ ruleId: `hire.rule.${row.predicateId}`, predicateRefId: row.predicateId, layer: 2, ruleRef: row.evaluatorRef.replace(/[^A-Za-z0-9._:-]/g, '.'),
      description: row.description, expectedVerdict: row.expectedVerdict, observedVerdict: observed,
      evidenceRefs: [`hire.evidence.${row.predicateId}`] });
  }
  for (const row of transitionSpecification.forbiddenOutcomes) {
    const linked = evaluated.find(item => item.ref === row.sourcePredicateRefId);
    const observed: GoalVerdict = linked?.observed ?? 'UNKNOWN';
    rules.push({ ruleId: `hire.rule.${row.predicateId}`, predicateRefId: row.predicateId, layer: 0, ruleRef: row.evaluatorRef.replace(/[^A-Za-z0-9._:-]/g, '.'),
      description: row.description, expectedVerdict: 'FALSE', observedVerdict: observed,
      evidenceRefs: [`hire.evidence.${row.predicateId}`] });
  }
  const uniqueRules = rules.filter((row, index) => rules.findIndex(other => other.ruleId === row.ruleId) === index);
  const ruleProtocol = buildRuleProtocol({ protocolId: `rule-protocol:${eventTask.eventId}`, protocolVersion: '1.0.0',
    goalId: goalContract.goalId, goalVersion: goalContract.goalVersion, eventId: eventTask.eventId,
    transitionId: transitionSpecification.transitionId, snapshotId: snapshot.snapshotId, rules: uniqueRules });
  const nodes: LcseEvidenceNode[] = ruleProtocol.rules.map((rule, index) => ({
    evidenceId: `hire.evidence.${rule.predicateRefId}`,
    predicateRefId: rule.predicateRefId,
    sourceKind: rule.predicateRefId.startsWith('hire.pid.') ? 'AUTHORITATIVE_STORE' : 'RULE_EVALUATOR',
    sourceRef: rule.predicateRefId.startsWith('hire.pid.') ? `snapshot:${snapshot.snapshotId}` : 'profession-hire-rule-engine:v1',
    sourceVersion: `world:${state.worldVersion};character:${state.character.entityVersion ?? 0}`,
    scope: `profession.hire:${input.contractId}:${rule.predicateRefId}`,
    observedAt: Date.now(), owner: 'game', trust: rule.predicateRefId.startsWith('hire.pid.') ? 'AUTHORITATIVE' : 'DETERMINISTIC_DERIVED',
    verdict: rule.observedVerdict, resolvesPredicate: true,
  }));
  const evidenceGraph = buildEvidenceGraph({ graphId: `evidence-graph:${eventTask.eventId}`, goalId: goalContract.goalId,
    goalVersion: goalContract.goalVersion, eventId: eventTask.eventId, snapshotId: snapshot.snapshotId, nodes }, ruleProtocol);
  const sirProgram = compileGameSIRProgram({ programId: `game-sir:${eventTask.eventId}`, actorId: request.actorId,
    idempotencyKey: request.idempotencyKey, riskLevel: RISK_LEVEL, goalContract, eventTask,
    transitionSpecification, snapshot, ruleProtocol, evidenceGraph });
  const entityVersions: Record<string, number> = { [input.characterId]: state.character.entityVersion ?? 0, [input.skillId]: state.character.entityVersion ?? 0 };
  const authorization: LcseAuthorizationRequest = {
    principalId: request.principalId, activePrincipalId: request.activePrincipalId, principalKind: request.principalKind,
    actorId: request.actorId, operationType: request.operationType,
    targetStructureIds: [...new Set(goalContract.intent.targetRefs.map(row => row.id))].sort(),
    goalId: goalContract.goalId, goalVersion: goalContract.goalVersion, eventId: eventTask.eventId,
    transitionId: transitionSpecification.transitionId, transitionVersion: transitionSpecification.transitionVersion,
    sirProgramId: sirProgram.programId, snapshotId: snapshot.snapshotId, worldVersion: snapshot.worldVersion,
    entityVersions, idempotencyKey: request.idempotencyKey, policyRef: 'game.policy.active-player-self-profession-hire.v1',
    policyVerdict: evaluated.find(row => row.ref === 'hire.actor.current-principal')?.observed ?? 'UNKNOWN',
    evidenceVerdict: evidenceGraph.closureVerdict, snapshotFresh: true, riskLevel: RISK_LEVEL,
  };
  return { snapshot, ruleProtocol, evidenceGraph, sirProgram, authorization };
}

function resultObservation(report: LcseReadbackReport): GoalResultObservation[] {
  return report.observations.map(row => ({ predicateRefId: row.predicateRefId, verdict: row.verdict,
    source: 'authoritative_readback', evidenceRef: row.evidenceId }));
}

function findEvent(contractId: string) {
  const commandId = `profession-hire:${contractId}`;
  return getDomainEventJournalSnapshot().filter(event => event.commandId === commandId && event.commandType === 'profession.hire').sort((a, b) => (b.journalSequence || 0) - (a.journalSequence || 0))[0];
}

function receiptFromEvent(event: ReturnType<typeof findEvent>, statusOverride?: LcseExecutionReceipt['status']): LcseExecutionReceipt | null {
  if (!event) return null;
  const status = statusOverride || (event.status === 'committed' ? 'COMMITTED' : event.status === 'rolled_back' ? 'ROLLED_BACK' : 'OUTCOME_UNKNOWN');
  return { receiptId: `receipt:${event.eventId}`, operationType: PROFESSION_HIRE_OPERATION, commandId: event.commandId,
    commandEventId: event.eventId, transactionId: event.transactionId, status,
    worldVersionBefore: event.worldVersionBefore, worldVersionAfter: event.worldVersionAfter,
    occurredAt: event.occurredAt, idempotentReplay: false, source: 'GAME_DOMAIN_EXECUTOR' };
}

async function readbackFor(input: HireInput, prepared: LcsePreparedOperation, receipt: LcseExecutionReceipt): Promise<LcseReadbackReport> {
  const characters = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === input.characterId);
  const factions = locateFaction(useWorldStore.getState().countries || [], input.factionId);
  const character = characters.length === 1 ? characters[0] : undefined;
  const faction = factions.length === 1 ? factions[0] : undefined;
  const professionRows = character?.professions.filter(row => row.id === input.contractId) || [];
  const profession = professionRows.length === 1 ? professionRows[0] as Profession : undefined;
  const openingRows = (faction?.jobOpenings || []).filter(row => row.id === input.jobOpeningId);
  const opening = openingRows.length === 1 ? openingRows[0] : undefined;
  const beforeFaction = prepared.snapshot.structures.find(row => row.structureId === input.factionId)?.payload as any;
  const beforeOpening = prepared.snapshot.structures.find(row => row.structureId === input.jobOpeningId)?.payload as any;
  const expectedOpeningsRemaining = Number(beforeOpening?.openingsRemaining) - 1;
  const membershipUnchanged = !!faction && !!beforeFaction
    && JSON.stringify(faction.memberCharacterIds || []) === JSON.stringify(beforeFaction.memberCharacterIds || [])
    && JSON.stringify(faction.members || []) === JSON.stringify(beforeFaction.members || []);
  const enrollmentUnchanged = !!faction && !!beforeFaction
    && JSON.stringify(faction.enrollments || []) === JSON.stringify(beforeFaction.enrollments || []);
  const factStates: Array<{ id: string; okay: boolean; ambiguous: boolean; sourceRef: string; version: string }> = [
    { id: 'hire.result.profession-active', okay: !!profession && profession.contractStatus === 'active'
        && profession.employerFactionId === input.factionId && profession.jobOpeningId === input.jobOpeningId
        && profession.linkedSkillId === input.skillId
        && profession.linkedSkillCategory === input.requiredSkillCategory
        && profession.linkedSkillSubCategory === input.requiredSkillSubCategory
        && profession.name === input.positionName.trim()
        && profession.description === input.description.trim() && profession.annualSalary === input.annualSalary && profession.tier === input.tier
        && profession.organizationPositionRoleKind === input.organizationPositionRoleKind
        && profession.organizationPositionTier === input.organizationPositionTier
        && (input.organizationPositionTier === undefined
          ? profession.organizationPositionPolicyVersion === undefined
          : profession.organizationPositionPolicyVersion === 1),
      ambiguous: professionRows.length > 1 || characters.length !== 1, sourceRef: `character-store:${input.characterId}`, version: `entity:${character?.entityVersion ?? 'unknown'}` },
    { id: 'hire.result.membership-unchanged', okay: membershipUnchanged,
      ambiguous: !faction || factions.length !== 1 || !beforeFaction,
      sourceRef: `world-store:faction:${input.factionId}:membership`, version: `world:${useGameStore.getState().worldVersion || 0}` },
    { id: 'hire.result.enrollment-unchanged', okay: enrollmentUnchanged,
      ambiguous: !faction || factions.length !== 1 || !beforeFaction,
      sourceRef: `world-store:faction:${input.factionId}:enrollments`, version: `world:${useGameStore.getState().worldVersion || 0}` },
    { id: 'hire.result.opening-capacity-decremented', okay: !!opening && Number.isSafeInteger(expectedOpeningsRemaining)
        && opening.openingsRemaining === Math.max(0, expectedOpeningsRemaining)
        && opening.active === (expectedOpeningsRemaining > 0),
      ambiguous: !opening || openingRows.length !== 1 || !Number.isSafeInteger(beforeOpening?.openingsRemaining),
      sourceRef: `world-store:job-opening:${input.jobOpeningId}`, version: `world:${useGameStore.getState().worldVersion || 0}` },
  ];
  const observations = factStates.map((fact, index) => ({
    predicateRefId: fact.id, verdict: fact.ambiguous ? 'UNKNOWN' as const : fact.okay ? 'TRUE' as const : 'FALSE' as const,
    evidenceId: `hire.readback.${input.contractId}.${index + 1}`, sourceKind: 'AUTHORITATIVE_READBACK' as const,
    sourceRef: fact.sourceRef, sourceVersion: fact.version, scope: `profession.hire:${input.contractId}:${fact.id}`, owner: 'game',
  }));
  const verdict: GoalVerdict = observations.some(row => row.verdict === 'UNKNOWN') ? 'UNKNOWN'
    : observations.some(row => row.verdict === 'FALSE') ? 'FALSE' : 'TRUE';
  const worldVersion = useGameStore.getState().worldVersion || 0;
  return {
    reportId: `readback:${input.contractId}:${worldVersion}`, operationType: PROFESSION_HIRE_OPERATION,
    goalId: prepared.goalContract.goalId, goalVersion: prepared.goalContract.goalVersion,
    eventId: prepared.eventTask.eventId, snapshotId: prepared.snapshot.snapshotId,
    receiptId: receipt.receiptId, commandEventId: receipt.commandEventId, transactionId: receipt.transactionId,
    readAt: Date.now(), worldVersion, observations, verdict,
    unresolvedPredicateRefs: observations.filter(row => row.verdict === 'UNKNOWN').map(row => row.predicateRefId),
    contradictoryPredicateRefs: observations.filter(row => row.verdict === 'FALSE').map(row => row.predicateRefId),
  } as LcseReadbackReport;
}

export const professionHireLcseAdapter: LcseDomainAdapter = {
  domainId: 'profession', operationType: PROFESSION_HIRE_OPERATION, adapterVersion: ADAPTER_VERSION,
  getOperationScope(input, actorId) { const parsed = parseHireInput(input); return `${actorId}:${parsed.factionId}:${parsed.jobOpeningId}`; },
  supportedStructureTypes: ['character', 'faction', 'organization', 'job-opening', 'ability'], riskLevel: RISK_LEVEL,

  createContracts(request) {
    const input = parseHireInput(request.input);
    const protagonist = useCharacterStore.getState().getProtagonist();
    if (request.principalKind !== 'PLAYER' || request.principalId !== request.activePrincipalId
      || !protagonist?.characterId || protagonist.characterId !== request.actorId || request.actorId !== input.characterId) {
      throw new Error('LCSE_HIRE_PLAYER_MUST_ACT_FOR_CURRENT_PROTAGONIST');
    }
    const state = captureHireState(request);
    const taskDraft = createProfessionHireEventTaskDraft({
      goalId: `goal:${input.contractId}`, eventId: `event:profession.hire:${input.contractId}`, contractId: input.contractId,
      characterId: input.characterId, factionId: input.factionId, jobOpeningId: input.jobOpeningId, skillId: input.skillId,
      positionName: input.positionName, description: input.description, annualSalary: input.annualSalary, positionTier: input.tier,
      requiredSkillCategory: input.requiredSkillCategory, requiredSkillSubCategory: input.requiredSkillSubCategory,
      oneMonthPayrollCommitment: state.payrollCommitment, createdAtWorldTime: state.worldTime, actorRef: request.actorId,
    });
    const goalContract = markGoalContractStructurallyValidated(taskDraft.goalContract);
    const transitionSpecification = createProfessionHireTransitionSpecification(goalContract, taskDraft.task);
    return { goalContract, eventTask: taskDraft.task, eventTaskHistory: [taskDraft.initialTransition], eventTaskRegistry: [taskDraft.task], transitionSpecification };
  },

  async prepare(request, contracts) {
    const state = captureHireState(request);
    const snapshotId = `snapshot:profession.hire:${parseHireInput(request.input).contractId}:${state.worldVersion}:${state.character.entityVersion ?? 0}`;
    const parts = makeRuntimeComponents(request, contracts.goalContract, contracts.eventTask, contracts.transitionSpecification, state, snapshotId);
    const prepared: LcsePreparedOperation = { goalContract: contracts.goalContract, eventTask: contracts.eventTask,
      transitionSpecification: contracts.transitionSpecification, ...parts };
    return prepared;
  },

  async independentCheck(prepared, request) {
    const state = captureHireState(request);
    const input = parseHireInput(request.input);
    const fresh = makeRuntimeComponents(request, prepared.goalContract, prepared.eventTask, prepared.transitionSpecification,
      state, prepared.snapshot.snapshotId);
    return buildIndependentCheck(prepared, {
      snapshotId: fresh.snapshot.snapshotId, worldVersion: fresh.snapshot.worldVersion,
      structuresFingerprint: fingerprintLcseJson(fresh.snapshot.structures),
      ruleProtocol: fresh.ruleProtocol, evidenceGraph: fresh.evidenceGraph,
    });
  },

  async revalidateAfterMutation(prepared, request, minimumWorldVersion) {
    const state = captureHireState(request);
    const input = parseHireInput(request.input);
    const characterMatches = state.character.characterId === input.characterId;
    const factionMatches = state.faction.id === input.factionId;
    const openingMatches = state.opening.id === input.jobOpeningId;
    const worldVersion = state.worldVersion;
    const verdict: GoalVerdict = characterMatches && factionMatches && openingMatches && worldVersion >= minimumWorldVersion ? 'TRUE' : 'UNKNOWN';
    return { verdict, worldVersion, evidenceRefs: [`post-mutation-revalidation:${input.contractId}:${worldVersion}`], checkerRef: 'profession-hire-post-mutation-check.v1' };
  },

  async execute(prepared, _permit: LcsePermit, request) {
    const input = parseHireInput(request.input);
    const protagonist = useCharacterStore.getState().getProtagonist();
    if (!protagonist?.characterId || protagonist.characterId !== request.actorId || request.principalId !== request.activePrincipalId) {
      throw new Error('LCSE_HIRE_PRINCIPAL_CHANGED_BEFORE_EXECUTION');
    }
    const currentState = captureHireState(request);
    const currentParts = makeRuntimeComponents(request, prepared.goalContract, prepared.eventTask, prepared.transitionSpecification,
      currentState, prepared.snapshot.snapshotId);
    if (currentState.worldVersion !== prepared.snapshot.worldVersion
      || currentState.character.entityVersion !== (prepared.snapshot.structures.find(row => row.structureId === input.characterId)?.entityVersion ?? null)
      || fingerprintLcseJson(currentParts.snapshot.structures) !== fingerprintLcseJson(prepared.snapshot.structures)) {
      return { receiptId: `receipt:rejected:${input.contractId}:${currentState.worldVersion}`, operationType: PROFESSION_HIRE_OPERATION,
        commandId: `profession-hire:${input.contractId}`, commandEventId: '', transactionId: null, status: 'REJECTED',
        worldVersionBefore: currentState.worldVersion, worldVersionAfter: currentState.worldVersion,
        occurredAt: Date.now(), idempotentReplay: false, source: 'GAME_DOMAIN_EXECUTOR' };
    }
    try {
      await hireCharacterToFaction({ contractId: input.contractId, characterId: input.characterId, factionId: input.factionId, skillId: input.skillId,
        positionName: input.positionName, description: input.description, annualSalary: input.annualSalary, tier: input.tier,
        schedule: input.schedule, requiredSkillCategory: input.requiredSkillCategory,
        requiredSkillSubCategory: input.requiredSkillSubCategory, jobOpeningId: input.jobOpeningId,
        organizationPositionRoleKind: input.organizationPositionRoleKind,
        organizationPositionTier: input.organizationPositionTier,
        expectedWorldVersion: prepared.snapshot.worldVersion });
    } catch (error) {
      await flushDomainEventJournal();
      const event = findEvent(input.contractId);
      const receipt = receiptFromEvent(event);
      if (receipt) return receipt;
      return { receiptId: `receipt:unknown:${input.contractId}`, operationType: PROFESSION_HIRE_OPERATION,
        commandId: `profession-hire:${input.contractId}`, commandEventId: '', transactionId: null, status: 'OUTCOME_UNKNOWN',
        worldVersionBefore: useGameStore.getState().worldVersion || 0, worldVersionAfter: useGameStore.getState().worldVersion || 0,
        occurredAt: Date.now(), idempotentReplay: false, source: 'GAME_DOMAIN_EXECUTOR' };
    }
    await flushDomainEventJournal();
    const event = findEvent(input.contractId);
    const receipt = receiptFromEvent(event);
    if (!receipt || receipt.status !== 'COMMITTED' || !receipt.transactionId) {
      return receipt || { receiptId: `receipt:unknown:${input.contractId}`, operationType: PROFESSION_HIRE_OPERATION,
        commandId: `profession-hire:${input.contractId}`, commandEventId: '', transactionId: null, status: 'OUTCOME_UNKNOWN',
        worldVersionBefore: prepared.snapshot.worldVersion, worldVersionAfter: useGameStore.getState().worldVersion || prepared.snapshot.worldVersion,
        occurredAt: Date.now(), idempotentReplay: false, source: 'GAME_DOMAIN_EXECUTOR' };
    }
    return receipt;
  },

  async readback(prepared, receipt, request) {
    const report = await readbackFor(parseHireInput(request.input), prepared, receipt);
    const validation = validateCommittedReadback(report, prepared.goalContract, receipt);
    if (!validation.valid && report.verdict === 'TRUE') return { ...report, verdict: validation.verdict, unresolvedPredicateRefs: validation.blockers };
    return report;
  },

  async recoverOutcome(run: LcseOperationRun) {
    const input = parseHireInput(run.requestInput);
    const event = findEvent(input.contractId);
    const receipt = receiptFromEvent(event);
    if (!receipt || receipt.status === 'OUTCOME_UNKNOWN') return null;
    if (receipt.status !== 'COMMITTED') return { receipt };
    const prepared: LcsePreparedOperation = {
      goalContract: run.goalContract, eventTask: run.eventTask, transitionSpecification: run.transitionSpecification,
      snapshot: run.snapshot!, ruleProtocol: run.ruleProtocol!, evidenceGraph: run.evidenceGraph!, sirProgram: run.sirProgram!, authorization: run.authorization!,
    };
    const readback = await readbackFor(input, prepared, receipt);
    return { receipt, readback };
  },
};

import { getLcseDomainAdapter, registerLcseDomainAdapter } from './adapterRegistry';

export function ensureProfessionHireAdapterRegistered(): void {
  const existing = getLcseDomainAdapter(PROFESSION_HIRE_OPERATION);
  if (existing === professionHireLcseAdapter) return;
  if (existing) throw new Error('LCSE_PROFESSION_HIRE_ADAPTER_VERSION_CONFLICT');
  registerLcseDomainAdapter(professionHireLcseAdapter);
}
