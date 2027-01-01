import type { Character, Item, Country, Faction } from '../types';
import './v213ModelExtensions';
import './v215ModelExtensions';
import './v416ModelExtensions';
import './v425ModelExtensions';
import './v427ModelExtensions';
import type { TerritorialAffiliationRecord, TerritorialAffiliationKind } from './territorialAffiliationRules';
import { assertTerritorialAffiliationWorldReferences } from './territorialAffiliationRules';
import { validateTerritorialAuthorityWorldGraph } from './territorialAuthorityRules';
import { resolveFactionMembershipApplicationMode } from './factionMembershipApplicationRules';
import type { PlayerJobInterviewStrategyTextAssessmentV1, PlayerJobInterviewProfessionFitV1, PlayerJobInterviewInterviewerRelationV1, PlayerJobInterviewThresholdPreviewV1 } from './playerJobInterviewAssessmentRules';
import type { PlayerJobInterviewRoundThoughtSetV1 } from './playerJobInterviewRoundResultRules';
import type { ProfessionDefinitionV1 } from './professionDefinitionCatalog';
import type { FactionJobOpening } from './v215ModelExtensions';
import type { InterviewSalaryAcceptanceV1 } from './playerJobInterviewSalaryPolicy';
import { validateFactionJobOpening } from './professionRules';
import { validateFactionPositionPolicy, type FactionPositionRoleKind, type FactionPositionTier } from './factionPositionRules';
import { findWorldFactionLocations } from './worldTerritory';
import { assertWorldTextAllowed } from './worldContentPolicy';

export type FactionAdmissionApplicationStatus = 'pending' | 'partially-approved' | 'approved' | 'rejected' | 'withdrawn';
export type FactionAdmissionDimensionStatus = 'pending' | 'approved' | 'rejected';
export interface FactionAdmissionDecisionRecord {
  dimension: FactionAdmissionDimension;
  decision: 'approved' | 'rejected';
  reviewedByCharacterId: string;
  reviewedAtWorldHours: number;
  sourceEventId: string;
  note?: string;
}

export interface FactionAdmissionInterviewerDraftV1 {
  candidateId: string;
  ordinal: 1 | 2 | 3;
  interviewRole: string;
  departmentPerspective: string;
  selectionRationale: string;
  /** Full Character panel snapshot only; deliberately has no CharacterId or entityVersion. */
  character: Omit<Character, 'characterId' | 'entityVersion'>;
  /** Assigned only after explicit protagonist confirmation. */
  materializedCharacterId?: string;
}

export type FactionAdmissionInterviewCashPurposeV1 = 'bribe' | 'capital-injection' | 'equity-investment';

export interface FactionAdmissionInterviewItemSnapshotV1 {
  itemId: string;
  name: string;
  category: Item['category'];
  type: Item['type'];
  grade: Item['grade'];
  value: number;
}

export interface FactionAdmissionInterviewEvaluationV1 {
  schemaVersion: 1;
  status: 'pre-scene-reviewed';
  requestId: string;
  requestFingerprint: string;
  evaluationFingerprint: string;
  sourceFingerprint: string;
  strategyRequestFingerprint: string;
  /** Optional for legacy V456 round-one evaluation snapshots. */
  roundNumber?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  sourceWorldVersion: number;
  evaluatedAtWorldHours: number;
  selectedInterviewerIds: string[];
  system: {
    reviewers: Array<PlayerJobInterviewInterviewerRelationV1 & { thresholdSelected: boolean }>;
    professionFit: PlayerJobInterviewProfessionFitV1;
    thresholdPreview: PlayerJobInterviewThresholdPreviewV1;
  };
  aiReview: PlayerJobInterviewStrategyTextAssessmentV1;
  strategyQualityScore: number;
  branchQualityScore: number | null;
}

export interface FactionAdmissionInterviewStrategyV1 {
  schemaVersion: 1;
  status: 'draft' | 'locked';
  round: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  requestId: string;
  requestFingerprint: string;
  selectedInterviewerIds: string[];
  general: { text: string; locked: boolean };
  itemOffer?: {
    itemIds: string[];
    items: FactionAdmissionInterviewItemSnapshotV1[];
    targetKind: 'faction' | 'interviewer';
    targetCharacterId?: string;
    description: string;
    locked: boolean;
    executionStatus: 'not-executed';
  };
  cashOffer?: {
    amount: number;
    purpose: FactionAdmissionInterviewCashPurposeV1;
    description: string;
    locked: boolean;
    balanceSnapshot: number;
    executionStatus: 'not-executed';
  };
  affectionOffer?: {
    targetCharacterIds: string[];
    description: string;
    locked: boolean;
  };
  mode: 'story' | 'erotic';
  executionStatus: 'not-executed';
  revision: number;
  createdAtWorldHours: number;
  updatedAtWorldHours: number;
  lockedAtWorldHours?: number;
  /** Read-only pre-scene assessment; does not dispatch or mutate game facts. */
  evaluation?: FactionAdmissionInterviewEvaluationV1;
}

export interface FactionAdmissionInterviewRoundResultV1 {
  schemaVersion:1;status:'result-ready';requestId:string;requestFingerprint:string;sourceFingerprint:string;
  sceneSegmentId:string;sceneTextFingerprint:string;sourceWorldVersion:number;evaluatedAtWorldHours:number;
  outcome:'passed'|'failed';
  reviewers:Array<PlayerJobInterviewInterviewerRelationV1 & {thresholdSelected:boolean}>;
  professionFit:PlayerJobInterviewProfessionFitV1;
  threshold:Omit<PlayerJobInterviewThresholdPreviewV1,'finalOutcome'> & {finalOutcome:true;roundOutcome:'passed'|'failed'};
  aiThoughts:PlayerJobInterviewRoundThoughtSetV1;
}
export interface FactionAdmissionInterviewRoundReceiptV1 {
  schemaVersion: 1;
  roundNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  status: 'scene-committed';
  requestId: string;
  requestFingerprint: string;
  sourceFingerprint: string;
  strategyRequestFingerprint: string;
  strategyEvaluationFingerprint: string;
  sourceWorldVersion: number;
  sceneSegmentId: string;
  sceneTextFingerprint: string;
  mode: 'story' | 'erotic';
  selectedInterviewerCharacterIds: string[];
  sceneTargetCharacterIds: string[];
  startedAtWorldHours: number;
  sceneCommittedAtWorldHours: number;
  result?: FactionAdmissionInterviewRoundResultV1;
}

export interface FactionAdmissionInterviewRoundDecisionV1 {
  schemaVersion: 1;
  roundNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  decision: 'continue' | 'finish-now';
  requestId: string;
  requestFingerprint: string;
  sourceFingerprint: string;
  resultRequestFingerprint: string;
  decidedAtWorldHours: number;
}

export interface FactionAdmissionInterviewProgressV1 {
  schemaVersion: 1;
  status: 'awaiting-round-result' | 'round-result-ready' | 'passed' | 'failed' | 'continued' | 'completed' | 'cancelled';
  currentRound: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  maximumRounds: 7;
  rounds: FactionAdmissionInterviewRoundReceiptV1[];
  revision: number;
  updatedAtWorldHours: number;
  /** Next round becomes actionable only after an explicit continue decision. */
  nextRoundNumber?: 2 | 3 | 4 | 5 | 6 | 7;
  /** Optional so V459/V460 saves without decision history remain readable. */
  decisions?: FactionAdmissionInterviewRoundDecisionV1[];
  /** Optional strategy archives for rounds 2–7; round 1 remains in playerInterview.strategy. */
  roundStrategies?: FactionAdmissionInterviewStrategyV1[];
  completedAtWorldHours?: number;
}

export interface FactionAdmissionPlayerInterviewV1 {
  schemaVersion: 1;
  status: 'candidate-drafts-ready' | 'interviewers-selected' | 'interviewers-materialized' | 'interview-in-progress' | 'completed' | 'cancelled';
  generationRequestId: string;
  preparedAtWorldHours: number;
  sourceWorldVersion: number;
  sourceFingerprint: string;
  preferenceSnapshot: string;
  materializedAtWorldHours?: number;
  candidates: FactionAdmissionInterviewerDraftV1[];
  selectedCandidateIds: string[];
  revision: number;
  /** PRE-10 player-authored strategy; absent in earlier saves until configured. */
  strategy?: FactionAdmissionInterviewStrategyV1;
  /** Optional durable round/scene receipts; absent from all legacy interview saves. */
  roundProgress?: FactionAdmissionInterviewProgressV1;
  /** Immutable applicant acceptance of final-round, job-bound salary quotations. */
  salaryAcceptance?: InterviewSalaryAcceptanceV1;
}
export interface FactionAdmissionApplicationRecord {
  schemaVersion: 1;
  applicationId: string;
  requestId: string;
  factionId: string;
  factionNameSnapshot: string;
  applicantCharacterId: string;
  submittedAtWorldHours: number;
  sourceEventId: string;
  status: FactionAdmissionApplicationStatus;
  selectedDimensions: FactionAdmissionDimension[];
  selection: FactionAdmissionSelection;
  dimensionStatuses: Record<FactionAdmissionDimension, FactionAdmissionDimensionStatus>;
  decisionHistory: FactionAdmissionDecisionRecord[];
  selectedTerritorialOptions: FactionAdmissionTerritorialOption[];
  selectedMembershipOption?: FactionAdmissionMembershipOption;
  selectedJobOptions: FactionAdmissionJobOption[];
  /** Optional PRE-10 player interviewer state; omitted in legacy A/B/C applications. */
  playerInterview?: FactionAdmissionPlayerInterviewV1;
  reviewedAtWorldHours?: number;
  reviewedByCharacterId?: string;
  reviewEventId?: string;
  reviewNote?: string;
}

export type FactionAdmissionDimension = 'A' | 'B' | 'C';
export type FactionAdmissionTerritorialKind = TerritorialAffiliationKind;

export interface FactionAdmissionTerritorialOption {
  optionId: string;
  dimension: 'A';
  kind: FactionAdmissionTerritorialKind;
  territoryId: string;
  territoryKind: 'country' | 'city';
  territoryName: string;
  issuerFactionId: string;
  militaryFactionId?: string;
  alreadyActive: boolean;
}

export interface FactionAdmissionMembershipOption {
  dimension: 'B';
  programKind: string;
  programLabel: string;
  policyVersion: 1;
}

export interface FactionAdmissionJobOption {
  optionId: string;
  dimension: 'C';
  jobOpeningId: string;
  title: string;
  skillTier: number;
  organizationPositionRoleKind?: FactionPositionRoleKind;
  organizationPositionTier?: FactionPositionTier;
  gradeMode: 'five-tier' | 'legacy-ungraded';
  openingsRemaining: number;
  eligibleSkills: Array<{ skillId: string; skillName: string; tier: number }>;
  /** Snapshot metadata for a player-only custom profession request; never a published opening before approval. */
  customProfession?: { referenceDefinitionId: string; referenceDefinitionVersion: number; baseAnnualSalary: number; minimumAnnualSalary: number; maximumAnnualSalary: number; currencyId: string };
}

export type FactionAdmissionDimensionErrors = Record<FactionAdmissionDimension, string[]>;

export interface FactionAdmissionPlan {
  factionId: string;
  factionName: string;
  organizationType?: string;
  territorial: FactionAdmissionTerritorialOption[];
  membership?: FactionAdmissionMembershipOption;
  jobs: FactionAdmissionJobOption[];
  existingActiveTerritorialAffiliations: TerritorialAffiliationRecord[];
  existingActiveMembership: boolean;
  existingActiveEmploymentContractIds: string[];
  existingActiveEmploymentJobOpeningIds: string[];
  warnings: string[];
  /** Dimension-local errors; aggregate errors remains for older read-only callers. */
  dimensionErrors?: FactionAdmissionDimensionErrors;
  errors: string[];
}

export interface FactionCustomProfessionRequestV1 {
  schemaVersion: 1;
  professionName: string;
  duties: string;
  careerExperience: string;
  professionalBackground: string;
  referenceProfessionDefinitionId: string;
  referenceProfessionDefinitionVersion: number;
  skillId: string;
}

export interface FactionAdmissionSelection {
  /** Explicit A-layer grants requested by this applicant. */
  territorialOptionIds: string[];
  /** Explicit B-layer membership application choice. */
  requestMembership: boolean;
  /** Explicit C-layer job applications, each tied to one published opening. */
  jobOpeningIds: string[];
  /** Applicant-selected existing skill ID per opening; hiring never guesses among multiple skills. */
  jobSkillIdByOpeningId: Record<string, string>;
  /** Optional untrusted interviewer preference for a player C-layer application only. */
  interviewerPreferenceText?: string;
  /** Player-only, application-scoped custom profession request; no global job is created until C approval. */
  customProfessionRequest?: FactionCustomProfessionRequestV1;
  /** Required only when requesting a new A-layer identity and prior A identities exist. */
  retainExistingTerritorialAffiliationIds: string[];
  /** Voluntary renunciation of selected resident/citizen records; military discharge is never self-service. */
  endExistingTerritorialAffiliationIds: string[];
}

export function validateFactionCustomProfessionRequestShapeV1(request: FactionCustomProfessionRequestV1 | undefined): string[] {
  if (request === undefined) return [];
  const errors: string[] = [];
  if (!request || typeof request !== 'object' || Array.isArray(request) || request.schemaVersion !== 1) return ['FACTION_ADMISSION_CUSTOM_PROFESSION_REQUEST_INVALID'];
  if (typeof request.professionName !== 'string' || request.professionName.trim().length < 2 || request.professionName.length > 80) errors.push('FACTION_ADMISSION_CUSTOM_PROFESSION_NAME_INVALID');
  if (typeof request.duties !== 'string' || request.duties.trim().length < 10 || request.duties.length > 1200) errors.push('FACTION_ADMISSION_CUSTOM_PROFESSION_DUTIES_INVALID');
  if (typeof request.careerExperience !== 'string' || request.careerExperience.length > 1200) errors.push('FACTION_ADMISSION_CUSTOM_PROFESSION_EXPERIENCE_INVALID');
  if (typeof request.professionalBackground !== 'string' || request.professionalBackground.length > 1200) errors.push('FACTION_ADMISSION_CUSTOM_PROFESSION_BACKGROUND_INVALID');
  if (!/^[a-zA-Z0-9:._-]{3,120}$/.test(request.referenceProfessionDefinitionId || '')
    || !Number.isInteger(request.referenceProfessionDefinitionVersion) || request.referenceProfessionDefinitionVersion < 1
    || !/^[a-zA-Z0-9:._-]{3,120}$/.test(request.skillId || '')) errors.push('FACTION_ADMISSION_CUSTOM_PROFESSION_REFERENCE_INVALID');
  for (const [value, label] of [[request.professionName, '自拟职业名称'], [request.duties, '自拟职业职责'], [request.careerExperience, '职业经验说明'], [request.professionalBackground, '专业背景说明']] as const) {
    if (typeof value !== 'string' || !value.trim()) continue;
    try { assertWorldTextAllowed(value, label); } catch { errors.push('FACTION_ADMISSION_CUSTOM_PROFESSION_CONTENT_FORBIDDEN'); }
  }
  return [...new Set(errors)];
}

export type FactionAdmissionCustomProfessionSkillV1 = Character['skills'][number] & { category: string; subCategory: string };

export interface FactionCustomProfessionRequestValidationV1 {
  ok: boolean;
  errors: string[];
  professionDefinition?: ProfessionDefinitionV1;
  skill?: FactionAdmissionCustomProfessionSkillV1;
  baseAnnualSalary?: number;
  salaryRange?: { minimumAnnualSalary: number; referenceAnnualSalary: number; maximumAnnualSalary: number; currencyId: string };
}

export function validateFactionCustomProfessionRequestV1(
  request: FactionCustomProfessionRequestV1,
  applicant: Character,
  professionDefinitions: readonly ProfessionDefinitionV1[],
): FactionCustomProfessionRequestValidationV1 {
  const errors = validateFactionCustomProfessionRequestShapeV1(request);
  if (errors.length) return { ok: false, errors };
  const professionDefinition = professionDefinitions.find(row => row.id === request.referenceProfessionDefinitionId);
  if (!professionDefinition || professionDefinition.lifecycle !== 'active'
    || professionDefinition.definitionVersion !== request.referenceProfessionDefinitionVersion) {
    return { ok: false, errors: ['FACTION_ADMISSION_CUSTOM_PROFESSION_REFERENCE_STALE'] };
  }
  if (professionDefinition.uniquenessPolicy?.scope !== 'repeatable') return { ok: false, errors: ['FACTION_ADMISSION_CUSTOM_PROFESSION_UNIQUE_REFERENCE_NOT_ALLOWED'] };
  const normalizedRequestedTitle = request.professionName.normalize('NFKC').trim().replace(/\s+/gu, '').toLocaleLowerCase();
  const uniqueTitleConflict = professionDefinitions.some(row => row.uniquenessPolicy?.scope !== 'repeatable'
    && row.displayName.normalize('NFKC').trim().replace(/\s+/gu, '').toLocaleLowerCase() === normalizedRequestedTitle);
  if (uniqueTitleConflict) return { ok: false, errors: ['FACTION_ADMISSION_CUSTOM_PROFESSION_UNIQUE_TITLE_CONFLICT'] };
  const policy = professionDefinition.salaryPolicy;
  if (policy.kind !== 'fixed-range' || !Number.isFinite(policy.minimumAnnualSalary)
    || !Number.isFinite(policy.referenceAnnualSalary) || !Number.isFinite(policy.maximumAnnualSalary)
    || policy.minimumAnnualSalary <= 0 || policy.minimumAnnualSalary > policy.referenceAnnualSalary
    || policy.referenceAnnualSalary > policy.maximumAnnualSalary || !policy.currencyId.trim()) {
    return { ok: false, errors: ['FACTION_ADMISSION_CUSTOM_PROFESSION_SALARY_RANGE_REQUIRED'] };
  }
  const rawSkill = (applicant.skills || []).find(row => row.id === request.skillId);
  const skill = rawSkill as FactionAdmissionCustomProfessionSkillV1 | undefined;
  if (!skill || typeof skill.category !== 'string' || !skill.category.trim() || typeof skill.subCategory !== 'string' || !skill.subCategory.trim()
    || !Number.isFinite(skill.tier) || skill.tier < 1
    || !professionDefinition.skillTree.nodes.some(node => node.skillCategory === skill.category && node.skillSubCategory === skill.subCategory)) {
    return { ok: false, errors: ['FACTION_ADMISSION_CUSTOM_PROFESSION_SKILL_EVIDENCE_REQUIRED'] };
  }
  const minimumAnnualSalary = Math.ceil(policy.minimumAnnualSalary);
  const maximumAnnualSalary = Math.floor(policy.maximumAnnualSalary);
  const lowestSafeBase = Math.ceil(minimumAnnualSalary / 0.8);
  const highestSafeBase = Math.floor(maximumAnnualSalary / 1.2);
  if (lowestSafeBase > highestSafeBase) return { ok: false, errors: ['FACTION_ADMISSION_CUSTOM_PROFESSION_SALARY_RANGE_TOO_NARROW'] };
  const baseAnnualSalary = Math.min(highestSafeBase, Math.max(lowestSafeBase, Math.round(policy.referenceAnnualSalary)));
  if (Math.floor(baseAnnualSalary * 0.8) < minimumAnnualSalary || Math.ceil(baseAnnualSalary * 1.2) > maximumAnnualSalary) {
    return { ok: false, errors: ['FACTION_ADMISSION_CUSTOM_PROFESSION_SALARY_RANGE_INVALID'] };
  }
  return {
    ok: true, errors: [], professionDefinition: structuredClone(professionDefinition), skill: structuredClone(skill), baseAnnualSalary,
    salaryRange: { minimumAnnualSalary, referenceAnnualSalary: policy.referenceAnnualSalary, maximumAnnualSalary, currencyId: policy.currencyId },
  };
}

export interface FactionAdmissionCustomProfessionSnapshotV1 {
  jobOption: FactionAdmissionJobOption;
  opening: FactionJobOpening & { organizationPositionRoleKind?: FactionPositionRoleKind; organizationPositionTier?: FactionPositionTier };
  professionDefinition: ProfessionDefinitionV1;
  skill: Character['skills'][number];
}

export function createFactionAdmissionCustomProfessionSnapshotV1(input: {
  faction: Faction;
  applicant: Character;
  request: FactionCustomProfessionRequestV1;
  applicationId: string;
  professionDefinitions: readonly ProfessionDefinitionV1[];
}): FactionAdmissionCustomProfessionSnapshotV1 {
  const validation = validateFactionCustomProfessionRequestV1(input.request, input.applicant, input.professionDefinitions);
  if (!validation.ok || !validation.professionDefinition || !validation.skill || validation.baseAnnualSalary === undefined || !validation.salaryRange) {
    throw new Error('FACTION_ADMISSION_CUSTOM_PROFESSION_INVALID:' + validation.errors.join(';'));
  }
  if (!Array.isArray((input.faction as any).jobOpenings) || typeof (input.faction as any).organizationType !== 'string' || !(input.faction as any).organizationType.trim()) {
    throw new Error('FACTION_ADMISSION_CUSTOM_PROFESSION_EMPLOYER_NOT_CONFIGURED');
  }
  if (!Number.isInteger(input.faction.tier) || input.faction.tier < validation.skill.tier) throw new Error('FACTION_ADMISSION_CUSTOM_PROFESSION_SKILL_TIER_EXCEEDS_FACTION');
  const positionPolicy = (input.faction as any).positionPolicy;
  let organizationPositionRoleKind: FactionPositionRoleKind | undefined;
  let organizationPositionTier: FactionPositionTier | undefined;
  let gradeMode: FactionAdmissionJobOption['gradeMode'] = 'legacy-ungraded';
  if (positionPolicy?.enabled === true) {
    const policyErrors = validateFactionPositionPolicy(positionPolicy);
    if (policyErrors.length) throw new Error('FACTION_ADMISSION_CUSTOM_PROFESSION_POSITION_POLICY_INVALID:' + policyErrors.join(';'));
    const tier = positionPolicy.initialTierByRoleKind?.custom;
    if (!Number.isInteger(tier) || tier < 1 || tier > 5) throw new Error('FACTION_ADMISSION_CUSTOM_PROFESSION_POSITION_TIER_INVALID');
    organizationPositionRoleKind = 'custom';
    organizationPositionTier = tier;
    gradeMode = 'five-tier';
  }
  if (!/^[a-zA-Z0-9:._-]{3,200}$/.test(input.applicationId || '')) throw new Error('FACTION_ADMISSION_CUSTOM_PROFESSION_APPLICATION_ID_INVALID');
  const jobOpeningId = 'custom-profession:' + input.applicationId.slice(-80) + ':' + fingerprintPlayerJobInterviewSourceV1(input.applicationId);
  const opening = {
    id: jobOpeningId,
    title: input.request.professionName,
    description: input.request.duties,
    requiredSkillCategory: validation.skill.category,
    requiredSkillSubCategory: validation.skill.subCategory,
    minimumSkillTier: 1,
    positionTier: validation.skill.tier,
    annualSalary: validation.baseAnnualSalary,
    openingsRemaining: 1,
    active: true,
    source: 'manual' as const,
    department: validation.professionDefinition.displayName,
    businessDomain: validation.professionDefinition.careerTrack,
    ...(organizationPositionRoleKind ? { organizationPositionRoleKind, organizationPositionTier } : {}),
  } as FactionJobOpening & { organizationPositionRoleKind?: FactionPositionRoleKind; organizationPositionTier?: FactionPositionTier };
  const openingErrors = validateFactionJobOpening(opening);
  if (openingErrors.length) throw new Error('FACTION_ADMISSION_CUSTOM_PROFESSION_OPENING_INVALID:' + openingErrors.join(';'));
  const jobOption: FactionAdmissionJobOption = {
    optionId: 'C:' + jobOpeningId,
    dimension: 'C',
    jobOpeningId,
    title: input.request.professionName,
    skillTier: validation.skill.tier,
    ...(organizationPositionRoleKind ? { organizationPositionRoleKind, organizationPositionTier } : {}),
    gradeMode,
    openingsRemaining: 1,
    eligibleSkills: [{ skillId: validation.skill.id, skillName: validation.skill.name, tier: validation.skill.tier }],
    customProfession: {
      referenceDefinitionId: validation.professionDefinition.id,
      referenceDefinitionVersion: validation.professionDefinition.definitionVersion,
      baseAnnualSalary: validation.baseAnnualSalary,
      minimumAnnualSalary: validation.salaryRange.minimumAnnualSalary,
      maximumAnnualSalary: validation.salaryRange.maximumAnnualSalary,
      currencyId: validation.salaryRange.currencyId,
    },
  };
  return { jobOption, opening, professionDefinition: validation.professionDefinition, skill: validation.skill };
}

export interface FactionAdmissionSelectionValidation {
  ok: boolean;
  errors: string[];
  selectedDimensions: FactionAdmissionDimension[];
  selectedTerritorialOptions: FactionAdmissionTerritorialOption[];
  selectedJobs: FactionAdmissionJobOption[];
  retainedAffiliationIds: string[];
  endedAffiliationIds: string[];
}

function sortById<T extends { optionId: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.optionId.localeCompare(b.optionId));
}

function sameStringSet(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

/** Legacy plans without dimensionErrors retain their prior fail-closed aggregate behavior. */
export function hasEligiblePublishedFactionAdmissionJob(plan: FactionAdmissionPlan): boolean {
  return plan.jobs.some(job => job.eligibleSkills.length > 0
    && !plan.existingActiveEmploymentJobOpeningIds.includes(job.jobOpeningId));
}

export function getFactionAdmissionDimensionErrors(
  plan: FactionAdmissionPlan,
  dimension: FactionAdmissionDimension,
): string[] {
  return plan.dimensionErrors?.[dimension] ?? plan.errors;
}

function roleLabel(programKind: string): string {
  switch (programKind) {
    case 'school-student': return '学校学员';
    case 'commercial-subscriber': return '商业会员';
    case 'association-member': return '协会成员';
    default: return '组织聚集成员';
  }
}

/**
 * Builds explicit A/B/C admission choices from authoritative, opted-in world
 * configuration. It never infers A from geography alone, B from the old members[]
 * array, or C from a job title; it only reads explicit issuer/policy/opening data.
 */
export function buildFactionAdmissionPlan(input: {
  worldCountries: readonly Country[];
  factionId: string;
  character: Character;
}): FactionAdmissionPlan {
  const locations = findWorldFactionLocations(input.worldCountries, input.factionId);
  if (locations.length !== 1) {
    return {
      factionId: input.factionId,
      factionName: '',
      territorial: [],
      jobs: [],
      existingActiveTerritorialAffiliations: [],
      existingActiveMembership: false,
      existingActiveEmploymentContractIds: [],
      existingActiveEmploymentJobOpeningIds: [],
      warnings: [],
      dimensionErrors: {
        A: [locations.length ? 'FACTION_ADMISSION_TARGET_ID_AMBIGUOUS' : 'FACTION_ADMISSION_TARGET_NOT_FOUND'],
        B: [locations.length ? 'FACTION_ADMISSION_TARGET_ID_AMBIGUOUS' : 'FACTION_ADMISSION_TARGET_NOT_FOUND'],
        C: [locations.length ? 'FACTION_ADMISSION_TARGET_ID_AMBIGUOUS' : 'FACTION_ADMISSION_TARGET_NOT_FOUND'],
      },
      errors: [locations.length ? 'FACTION_ADMISSION_TARGET_ID_AMBIGUOUS' : 'FACTION_ADMISSION_TARGET_NOT_FOUND'],
    };
  }
  const faction = locations[0].faction as Faction;
  const territorial: FactionAdmissionTerritorialOption[] = [];
  const warnings: string[] = [];
  const dimensionErrors: FactionAdmissionDimensionErrors = { A: [], B: [], C: [] };
  const errors: string[] = [];
  const addDimensionError = (dimension: FactionAdmissionDimension, message: string) => {
    dimensionErrors[dimension].push(message);
    errors.push(message);
  };

  const activeAffiliations = (input.character.territorialAffiliations || [])
    .filter(row => row.status === 'active');
  try {
    assertTerritorialAffiliationWorldReferences(
      input.character.territorialAffiliations || [], input.worldCountries,
    );
  } catch (error) {
    addDimensionError('A', error instanceof Error ? error.message : 'FACTION_ADMISSION_EXISTING_TERRITORIAL_REFERENCES_INVALID');
  }

  const authorityValidation = validateTerritorialAuthorityWorldGraph(input.worldCountries);
  if (!authorityValidation.ok) authorityValidation.errors.forEach(message => addDimensionError('A', message));

  const addTerritorial = (
    kind: TerritorialAffiliationKind,
    territoryId: string,
    territoryKind: 'country' | 'city',
    territoryName: string,
    issuerFactionId: string,
    militaryFactionId?: string,
  ) => {
    const active = activeAffiliations.some(row => row.kind === kind
      && row.territoryId === territoryId
      && row.territoryKind === territoryKind
      && row.militaryFactionId === militaryFactionId);
    const optionId = [
      'A', kind, territoryKind, territoryId, militaryFactionId || 'none',
    ].join(':');
    territorial.push({
      optionId,
      dimension: 'A',
      kind,
      territoryId,
      territoryKind,
      territoryName,
      issuerFactionId,
      ...(militaryFactionId ? { militaryFactionId } : {}),
      alreadyActive: active,
    });
  };

  if (authorityValidation.ok) {
    for (const country of input.worldCountries) {
      const policy = country.territorialAuthority;
      if (policy?.citizenshipIssuerFactionId === input.factionId) {
        addTerritorial('citizen', country.id, 'country', country.name, input.factionId);
      }
      if (policy?.residencyIssuerFactionId === input.factionId) {
        addTerritorial('resident', country.id, 'country', country.name, input.factionId);
      }
      if (policy?.militaryRecruitmentAuthorityFactionId === input.factionId) {
        for (const militaryFactionId of policy.militaryFactionIds || []) {
          addTerritorial('military', country.id, 'country', country.name, input.factionId, militaryFactionId);
        }
      }
      for (const city of country.cities || []) {
        if (city.territorialAuthority?.residencyIssuerFactionId === input.factionId) {
          addTerritorial('resident', city.id, 'city', city.name, input.factionId);
        }
      }
    }
  }

  let membership: FactionAdmissionMembershipOption | undefined;
  try {
    const membershipMode = resolveFactionMembershipApplicationMode(faction.membershipPolicy);
    if (membershipMode.kind === 'enabled') {
      membership = {
        dimension: 'B',
        programKind: membershipMode.policy.programKind,
        programLabel: roleLabel(membershipMode.policy.programKind),
        policyVersion: 1,
      };
    } else if (membershipMode.kind === 'disabled') {
      warnings.push('B 层正式成员/会员计划已明确关闭；该组织仍可独立开放 C 层岗位。');
    } else {
      warnings.push('该组织为旧版成员兼容模式；统一 A/B/C 新准入流程不会推断或迁移旧 members[] 姓名名单。');
    }
  } catch (error) {
    addDimensionError('B', error instanceof Error ? error.message : String(error));
  }

  const activeEmployment = (input.character.professions || [])
    .filter(row => row.employerFactionId === input.factionId && row.contractStatus === 'active');
  const jobs: FactionAdmissionJobOption[] = [];
  for (const opening of faction.jobOpenings || []) {
    if (!opening.active || opening.openingsRemaining <= 0) continue;
    const openingErrors = validateFactionJobOpening(opening);
    if (openingErrors.length) {
      addDimensionError('C', `FACTION_ADMISSION_JOB_OPENING_INVALID:${opening.id}:${openingErrors.join(';')}`);
      continue;
    }
    const positionPolicy = faction.positionPolicy;
    const gradeMode = positionPolicy?.enabled ? 'five-tier' : 'legacy-ungraded';
    if (gradeMode === 'five-tier' && positionPolicy) {
      const policyErrors = validateFactionPositionPolicy(positionPolicy);
      if (policyErrors.length) {
        policyErrors.forEach(message => addDimensionError('C', message));
        continue;
      }
      if (!opening.organizationPositionRoleKind || !opening.organizationPositionTier
        || opening.organizationPositionTier < positionPolicy.initialTierByRoleKind[opening.organizationPositionRoleKind]) {
        addDimensionError('C', `FACTION_ADMISSION_JOB_POSITION_GRADE_INVALID:${opening.id}`);
        continue;
      }
    }
    jobs.push({
      optionId: `C:${opening.id}`,
      dimension: 'C',
      jobOpeningId: opening.id,
      title: opening.title,
      skillTier: opening.positionTier,
      ...(opening.organizationPositionRoleKind ? { organizationPositionRoleKind: opening.organizationPositionRoleKind } : {}),
      ...(opening.organizationPositionTier ? { organizationPositionTier: opening.organizationPositionTier } : {}),
      gradeMode,
      openingsRemaining: opening.openingsRemaining,
      eligibleSkills: (input.character.skills || [])
        .filter(skill => {
          // Profession categories are persisted as additive runtime skill metadata
          // on legacy Skill records; the protected base Skill type only owns type/tier.
          const categorized = skill as typeof skill & { category?: string; subCategory?: string };
          return categorized.category === opening.requiredSkillCategory
            && categorized.subCategory === opening.requiredSkillSubCategory
            && skill.tier >= opening.minimumSkillTier;
        })
        .map(skill => ({ skillId: skill.id, skillName: skill.name, tier: skill.tier }))
        .sort((a, b) => b.tier - a.tier || a.skillId.localeCompare(b.skillId)),
    });
  }

  const activeMembership = (faction.memberCharacterIds || []).includes(input.character.characterId || '')
    || (faction.membershipRecords || []).some(row =>
      row.characterId === input.character.characterId && (row.status === 'active' || row.status === 'suspended'));
  const uniqueActiveEmployment = [...new Set(activeEmployment.map(row => row.id))];
  const uniqueActiveEmploymentOpenings = [...new Set(activeEmployment.map(row => row.jobOpeningId).filter((id): id is string => typeof id === 'string' && !!id.trim()))];

  if (!territorial.length) warnings.push('未配置该组织的 A 层签发权限；组织登记在某地域不代表其自动拥有国籍、居民或军籍签发权。');
  if (jobs.length && jobs.some(row => row.gradeMode === 'legacy-ungraded')) {
    warnings.push('该组织存在旧版 C 层招聘岗位，但未显式启用五阶职位策略；旧岗位仍可按原技能资格规则运行，不会自动推断 C 层等级。');
  }
  if (!membership && !jobs.length && !territorial.length) warnings.push('当前没有可用的显式 A/B/C 准入选项。');

  return {
    factionId: faction.id,
    factionName: faction.name,
    ...(faction.organizationType ? { organizationType: faction.organizationType } : {}),
    territorial: sortById(territorial),
    ...(membership ? { membership } : {}),
    jobs: [...jobs].sort((a, b) => a.jobOpeningId.localeCompare(b.jobOpeningId)),
    existingActiveTerritorialAffiliations: activeAffiliations,
    existingActiveMembership: activeMembership,
    existingActiveEmploymentContractIds: uniqueActiveEmployment,
    existingActiveEmploymentJobOpeningIds: uniqueActiveEmploymentOpenings,
    warnings,
    dimensionErrors: {
      A: [...new Set(dimensionErrors.A)],
      B: [...new Set(dimensionErrors.B)],
      C: [...new Set(dimensionErrors.C)],
    },
    errors: [...new Set(errors)],
  };
}

/**
 * Validates the user's explicit A/B/C selection. Existing nationalities/territorial
 * identities must be explicitly retained or voluntarily renounced only when a new
 * A-layer identity is selected; unrelated B/C-only applications do not touch them.
 */
export interface FactionAdmissionCSelection {
  jobOpeningIds: string[];
  jobSkillIdByOpeningId: Record<string, string>;
  interviewerPreferenceText?: string;
}

export interface FactionAdmissionCSelectionValidation {
  ok: boolean;
  errors: string[];
  selectedJobs: FactionAdmissionJobOption[];
}

/**
 * Validates only C-layer job application evidence. It intentionally ignores A-layer
 * territorial issuer/reference errors and B-layer membership-policy errors because
 * these independent application dimensions must not block an otherwise valid job.
 */
export function validateFactionAdmissionCSelection(
  plan: FactionAdmissionPlan,
  selection: FactionAdmissionCSelection,
): FactionAdmissionCSelectionValidation {
  const errors: string[] = [...getFactionAdmissionDimensionErrors(plan, 'C')];
  const ids = selection?.jobOpeningIds;
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !id.trim()) || !sameStringSet(ids)) {
    errors.push('FACTION_ADMISSION_C_JOB_IDS_INVALID_OR_DUPLICATE');
  }
  const jobIds = Array.isArray(ids) ? ids : [];
  const jobsById = new Map(plan.jobs.map(row => [row.jobOpeningId, row]));
  const selectedJobs = jobIds.map(id => jobsById.get(id)).filter(Boolean) as FactionAdmissionJobOption[];
  if (selectedJobs.length !== jobIds.length) errors.push('FACTION_ADMISSION_C_JOB_NOT_AVAILABLE');
  const skillMap = selection?.jobSkillIdByOpeningId;
  if (!skillMap || typeof skillMap !== 'object' || Array.isArray(skillMap)) {
    errors.push('FACTION_ADMISSION_C_SKILL_SELECTION_INVALID');
  } else {
    const selectedIds = new Set(jobIds);
    if (Object.keys(skillMap).some(id => !selectedIds.has(id))
      || selectedJobs.some(job => typeof skillMap[job.jobOpeningId] !== 'string'
        || !job.eligibleSkills.some(skill => skill.skillId === skillMap[job.jobOpeningId]))) {
      errors.push('FACTION_ADMISSION_C_SKILL_NOT_ELIGIBLE');
    }
  }
  if (selectedJobs.some(job => plan.existingActiveEmploymentJobOpeningIds.includes(job.jobOpeningId))) {
    errors.push('FACTION_ADMISSION_C_CONTRACT_ALREADY_ACTIVE');
  }
  if (selection?.interviewerPreferenceText !== undefined) {
    if (typeof selection.interviewerPreferenceText !== 'string' || selection.interviewerPreferenceText.length > 1200) {
      errors.push('FACTION_ADMISSION_C_INTERVIEW_PREFERENCE_INVALID');
    } else if (selection.interviewerPreferenceText.trim()) {
      if (selectedJobs.length === 0) errors.push('FACTION_ADMISSION_C_INTERVIEW_PREFERENCE_WITHOUT_JOB');
      try { assertWorldTextAllowed(selection.interviewerPreferenceText, '求职面试官偏好说明'); }
      catch { errors.push('FACTION_ADMISSION_C_INTERVIEW_PREFERENCE_CONTENT_FORBIDDEN'); }
    }
  }
  if (jobIds.length === 0) errors.push('FACTION_ADMISSION_C_SELECTION_EMPTY');
  return { ok: errors.length === 0, errors: [...new Set(errors)], selectedJobs };
}

export function validateFactionAdmissionSelection(
  plan: FactionAdmissionPlan,
  selection: FactionAdmissionSelection,
): FactionAdmissionSelectionValidation {
  const requestedA = Array.isArray(selection?.territorialOptionIds) && selection.territorialOptionIds.length > 0;
  const requestedB = selection?.requestMembership === true;
  const hasCustomProfessionRequest = selection?.customProfessionRequest !== undefined;
  const requestedC = (Array.isArray(selection?.jobOpeningIds) && selection.jobOpeningIds.length > 0)
    || hasCustomProfessionRequest
    || (typeof selection?.interviewerPreferenceText === 'string' && !!selection.interviewerPreferenceText.trim());
  const errors = [
    ...(requestedA ? getFactionAdmissionDimensionErrors(plan, 'A') : []),
    ...(requestedB ? getFactionAdmissionDimensionErrors(plan, 'B') : []),
    ...(requestedC ? getFactionAdmissionDimensionErrors(plan, 'C') : []),
  ];
  const arrays = [
    selection.territorialOptionIds,
    selection.jobOpeningIds,
    selection.retainExistingTerritorialAffiliationIds,
    selection.endExistingTerritorialAffiliationIds,
  ];
  if (arrays.some(value => !Array.isArray(value) || !sameStringSet(value))) {
    errors.push('FACTION_ADMISSION_SELECTION_ARRAY_INVALID_OR_DUPLICATE');
  }
  const optionMap = new Map(plan.territorial.map(option => [option.optionId, option]));
  const selectedTerritorialOptions = (selection.territorialOptionIds || []).map(id => optionMap.get(id)).filter(Boolean) as FactionAdmissionTerritorialOption[];
  if (selectedTerritorialOptions.length !== (selection.territorialOptionIds || []).length) {
    errors.push('FACTION_ADMISSION_TERRITORIAL_OPTION_NOT_AVAILABLE');
  }
  if (selectedTerritorialOptions.some(row => row.alreadyActive)) {
    errors.push('FACTION_ADMISSION_TERRITORIAL_IDENTITY_ALREADY_ACTIVE');
  }
  const selectedJobsById = new Map(plan.jobs.map(option => [option.jobOpeningId, option]));
  const selectedJobs = (selection.jobOpeningIds || []).map(id => selectedJobsById.get(id)).filter(Boolean) as FactionAdmissionJobOption[];
  if (selectedJobs.length !== (selection.jobOpeningIds || []).length) {
    errors.push('FACTION_ADMISSION_JOB_OPTION_NOT_AVAILABLE');
  }
  const selectedSkillMap = selection.jobSkillIdByOpeningId || {};
  if (!selectedSkillMap || typeof selectedSkillMap !== 'object' || Array.isArray(selectedSkillMap)) {
    errors.push('FACTION_ADMISSION_JOB_SKILL_SELECTION_INVALID');
  } else {
    const selectedOpeningIds = new Set(selection.jobOpeningIds || []);
    if (Object.keys(selectedSkillMap).some(id => !selectedOpeningIds.has(id))
      || selectedJobs.some(job => {
        const skillId = selectedSkillMap[job.jobOpeningId];
        return typeof skillId !== 'string' || !job.eligibleSkills.some(skill => skill.skillId === skillId);
      })) {
      errors.push('FACTION_ADMISSION_JOB_SKILL_NOT_ELIGIBLE');
    }
  }
  if (typeof selection.requestMembership !== 'boolean') errors.push('FACTION_ADMISSION_MEMBERSHIP_SELECTION_INVALID');
  if (selection.interviewerPreferenceText !== undefined) {
    if (typeof selection.interviewerPreferenceText !== 'string' || selection.interviewerPreferenceText.length > 1200) {
      errors.push('FACTION_ADMISSION_INTERVIEW_PREFERENCE_INVALID');
    } else if (selection.interviewerPreferenceText.trim()) {
      if (selectedJobs.length === 0 && !hasCustomProfessionRequest) errors.push('FACTION_ADMISSION_INTERVIEW_PREFERENCE_WITHOUT_C_APPLICATION');
      try { assertWorldTextAllowed(selection.interviewerPreferenceText, '求职面试官偏好说明'); }
      catch { errors.push('FACTION_ADMISSION_INTERVIEW_PREFERENCE_CONTENT_FORBIDDEN'); }
    }
  }
  if (hasCustomProfessionRequest) {
    errors.push(...validateFactionCustomProfessionRequestShapeV1(selection.customProfessionRequest));
    if ((selection.jobOpeningIds || []).length > 0 || Object.keys(selection.jobSkillIdByOpeningId || {}).length > 0) errors.push('FACTION_ADMISSION_CUSTOM_PROFESSION_EXCLUSIVE_WITH_PUBLISHED_JOBS');
    if (hasEligiblePublishedFactionAdmissionJob(plan)) {
      errors.push('FACTION_ADMISSION_CUSTOM_PROFESSION_ORDINARY_JOB_AVAILABLE');
    }
  }
  if (selection.requestMembership && !plan.membership) errors.push('FACTION_ADMISSION_MEMBERSHIP_NOT_AVAILABLE');
  if (selection.requestMembership && plan.existingActiveMembership) errors.push('FACTION_ADMISSION_MEMBERSHIP_ALREADY_ACTIVE');
  if (selectedJobs.some(row => plan.existingActiveEmploymentJobOpeningIds.includes(row.jobOpeningId))) {
    errors.push('FACTION_ADMISSION_JOB_CONTRACT_ALREADY_ACTIVE');
  }

  const selectsA = selectedTerritorialOptions.length > 0;
  const selectedDimensions: FactionAdmissionDimension[] = [
    ...(selectsA ? ['A' as const] : []),
    ...(selection.requestMembership ? ['B' as const] : []),
    ...((selectedJobs.length || hasCustomProfessionRequest) ? ['C' as const] : []),
  ];
  if (selectedDimensions.length === 0) errors.push('FACTION_ADMISSION_SELECTION_EMPTY');

  const retained = selection.retainExistingTerritorialAffiliationIds || [];
  const ended = selection.endExistingTerritorialAffiliationIds || [];
  if (selectedJobs.length === 0 && Object.keys(selection.jobSkillIdByOpeningId || {}).length > 0) {
    errors.push('FACTION_ADMISSION_JOB_SKILL_WITHOUT_JOB_SELECTION');
  }

  if (selectsA && plan.existingActiveTerritorialAffiliations.length) {
    const existingIds = new Set(plan.existingActiveTerritorialAffiliations.map(row => row.affiliationId));
    const allChosen = [...retained, ...ended];
    if (allChosen.some(id => !existingIds.has(id))
      || allChosen.length !== existingIds.size
      || new Set(allChosen).size !== allChosen.length) {
      errors.push('FACTION_ADMISSION_EXISTING_AFFILIATION_DECISION_REQUIRED');
    }
    const militaryEnded = plan.existingActiveTerritorialAffiliations.some(row =>
      ended.includes(row.affiliationId) && row.kind === 'military');
    if (militaryEnded) errors.push('FACTION_ADMISSION_MILITARY_DISCHARGE_REQUIRES_AUTHORITY');
  } else if (!selectsA && (retained.length || ended.length)) {
    errors.push('FACTION_ADMISSION_AFFILIATION_DECISION_WITHOUT_A_SELECTION');
  }

  return {
    ok: errors.length === 0,
    errors: [...new Set(errors)],
    selectedDimensions,
    selectedTerritorialOptions,
    selectedJobs,
    retainedAffiliationIds: retained,
    endedAffiliationIds: ended,
  };
}


/** Stable V1 fingerprint for a prepared player-interview source or acceptance receipt. */
export function fingerprintPlayerJobInterviewSourceV1(value: unknown): string {
  const source = JSON.stringify(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    hash = Math.imul(hash ^ source.charCodeAt(index), 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
