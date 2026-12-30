import { MAX_PROGRESSION_TIER, MIN_PROGRESSION_TIER } from '../domain/numericRulePack';
import type { Character, Country, Profession } from '../types';
import { SkillType } from '../types';
import '../domain/v214ModelExtensions';
import '../domain/v427ModelExtensions';
import type { ServiceReceiptRecord } from '../domain/v214ModelExtensions';
import { appendEconomyLedger, settleMonthlySalary } from '../domain/economy';
import { assertWorldTextAllowed } from '../domain/worldContentPolicy';
import { isProfessionLinkedToSkill, validateProfessionRoleSkill, validateFactionJobOpening, calculateOneMonthPayrollCommitment } from '../domain/professionRules';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useWorldStore } from '../stores/useWorldStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';
import { allWorldFactions, mapWorldFactions } from '../domain/worldTerritory';
import type { FactionPositionRoleKind, FactionPositionTier } from '../domain/factionPositionRules';
import { validateFactionPositionPolicy } from '../domain/factionPositionRules';
import { applyFactionMembershipServiceDelivery } from '../domain/factionMembershipContributionRules';
import { applyFactionPositionServiceDelivery } from '../domain/factionPositionRules';
import { quotePlayerInterviewSalaryV1, type InterviewSalaryQuoteBoundV1 } from '../domain/playerJobInterviewSalaryPolicy';
import type { FactionJobOpening } from '../domain/v215ModelExtensions';
import { inspectProfessionJobProfileCandidateEligibilityV1, type ProfessionJobProfileCandidateEligibilityV1 } from '../domain/professionJobProfileCandidateEligibility';
import { resolveProfessionDefinitionSnapshotForJobProfileV1 } from '../domain/professionJobProfileRules';
import '../domain/v495ModelExtensions';
import '../domain/v513ModelExtensions';
import { createProfessionCareerProgressionV1, fingerprintProfessionCareerEvidenceV1 } from '../domain/professionCareerProgressionRules';
import { inspectProfessionPrivateServiceTargetV1, type ProfessionPrivateServiceTargetEvaluationV1 } from '../domain/professionPrivateServiceRules';
import '../domain/v427ModelExtensions';

function findCharacter(id: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === id);
  if (matches.length !== 1) throw new Error(matches.length ? '服务参与者身份不唯一' : '找不到服务参与者');
  return matches[0];
}

function locateFaction(countries: readonly Country[], factionId: string) {
  const matches = allWorldFactions(countries).filter(row => row.id === factionId).map(faction => ({ countryId: '', cityId: '', faction }));
  if (matches.length > 1) throw new Error(`招聘单位 ID ${factionId} 不唯一，已拒绝雇佣操作`);
  return matches[0] || null;
}

function assertProfessionJobProfileCandidateEligible(character: Character, opening: FactionJobOpening): ProfessionJobProfileCandidateEligibilityV1 {
  const world = useWorldStore.getState();
  const characterState = useCharacterStore.getState();
  const characters = characterState.getAllCharacters();
  const inventory = useInventoryStore.getState().inventory;
  const characterInventories = useCharacterInventoryStore.getState().inventories;
  const systemInventory = useSystemInventoryStore.getState().inventory;
  const ownerBag = character.characterId === characterState.protagonistId
    ? inventory : (characterInventories[character.characterId!] || []);
  const ownerEquipment = Object.values(character.equipment || {}).filter((item): item is NonNullable<typeof item> => !!item);
  const allItems = [
    ...inventory, ...Object.values(characterInventories).flat(), ...systemInventory,
    ...characters.flatMap(row => Object.values(row.equipment || {}).filter((item): item is NonNullable<typeof item> => !!item)),
  ];
  const result = inspectProfessionJobProfileCandidateEligibilityV1({
    character, opening,
    professionJobProfileLibrary: world.professionJobProfileLibrary,
    professionDefinitionLibrary: world.professionDefinitionLibrary,
    professionToolLibrary: world.professionToolLibrary,
    professionToolItemBindingState: world.professionToolItemBindingState,
    ownedItems: [...ownerBag, ...ownerEquipment], allItems,
    nowWorldHours: useGameStore.getState().gameTimeInHours,
    allCharacters: characters,
    protagonistCharacterId: characterState.protagonistId,
  });
  if (result.status === 'BLOCKED') throw new Error('PROFESSION_JOB_PROFILE_CANDIDATE_BLOCKED:' + result.reasons.join('|'));
  if (result.status === 'UNKNOWN') throw new Error('PROFESSION_JOB_PROFILE_CANDIDATE_UNKNOWN:' + result.reasons.join('|'));
  return result;
}

function assertProfessionPrivateServiceTargetAllowed(
  provider: Character, profession: Profession, requestedClientCharacterId: string,
): ProfessionPrivateServiceTargetEvaluationV1 | undefined {
  const refs=[profession.professionJobProfileId,profession.professionJobProfileVersion,
    profession.professionDefinitionId,profession.professionDefinitionVersion];
  if(refs.every(value=>value===undefined))return undefined;
  if(typeof profession.professionJobProfileId!=='string'||!profession.professionJobProfileId.trim()
    ||!Number.isSafeInteger(profession.professionJobProfileVersion)||(profession.professionJobProfileVersion||0)<1
    ||typeof profession.professionDefinitionId!=='string'||!profession.professionDefinitionId.trim()
    ||!Number.isSafeInteger(profession.professionDefinitionVersion)||(profession.professionDefinitionVersion||0)<1)
    throw new Error('PROFESSION_PRIVATE_SERVICE_BINDING_UNKNOWN:CONTRACT_PROFILE_REFERENCE_INCOMPLETE');
  const world=useWorldStore.getState();
  const profileRows=(world.professionJobProfileLibrary?.records||[]).filter(row=>
    row.definition.id===profession.professionJobProfileId
    &&row.definition.definitionVersion===profession.professionJobProfileVersion);
  if(profileRows.length!==1)throw new Error('PROFESSION_PRIVATE_SERVICE_BINDING_UNKNOWN:PINNED_PROFILE_NOT_UNIQUE');
  const profileRecord=profileRows[0];
  if(profileRecord.definition.lifecycle!=='active'||!profileRecord.activationEvidence)
    throw new Error('PROFESSION_PRIVATE_SERVICE_BINDING_BLOCKED:PINNED_PROFILE_NOT_ACTIVE');
  if(profileRecord.definition.professionDefinitionId!==profession.professionDefinitionId
    ||profileRecord.definition.professionDefinitionVersion!==profession.professionDefinitionVersion)
    throw new Error('PROFESSION_PRIVATE_SERVICE_BINDING_BLOCKED:PINNED_PROFESSION_OWNER_MISMATCH');
  const definition=world.professionDefinitionLibrary
    ?resolveProfessionDefinitionSnapshotForJobProfileV1(world.professionDefinitionLibrary,
      profession.professionDefinitionId,profession.professionDefinitionVersion):null;
  if(!definition)throw new Error('PROFESSION_PRIVATE_SERVICE_BINDING_UNKNOWN:PINNED_PROFESSION_SNAPSHOT_NOT_FOUND');
  const result=inspectProfessionPrivateServiceTargetV1({
    policy:definition.privateServicePolicy,professionId:profession.id,providerCharacterId:provider.characterId||'',
    requestedClientCharacterId,existingTargetCharacterId:profession.privateServiceTargetCharacterId,
    serviceHistory:provider.serviceHistory||[],
  });
  if(result.status==='BLOCKED')throw new Error('PROFESSION_PRIVATE_SERVICE_TARGET_BLOCKED:'+result.reasons.join('|'));
  if(result.status==='UNKNOWN')throw new Error('PROFESSION_PRIVATE_SERVICE_TARGET_UNKNOWN:'+result.reasons.join('|'));
  return result.status==='ELIGIBLE'?result:undefined;
}

function createServiceDeliveryAttemptEventId(): string {
  const cryptoApi = globalThis.crypto;
  const attemptId = cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `evt:professional-service:${attemptId}`;
}


export function validateProfessionSchedule(schedule: unknown): unknown {
  if (schedule === undefined || schedule === null) return undefined;
  if (!schedule || typeof schedule !== 'object' || Array.isArray(schedule) || !Array.isArray((schedule as any).blocks)) {
    throw new Error('岗位排班表结构无效');
  }
  const blocks = (schedule as any).blocks;
  if (blocks.length > 64) throw new Error('岗位排班表超过 64 个时段');
  const normalized = blocks.map((block: any) => {
    if (!block || !Array.isArray(block.daysOfWeek) || block.daysOfWeek.length < 1 || block.daysOfWeek.length > 7
      || block.daysOfWeek.some((day: unknown) => !Number.isInteger(day) || (day as number) < 0 || (day as number) > 6)
      || new Set(block.daysOfWeek).size !== block.daysOfWeek.length
      || !Number.isInteger(block.startHour) || block.startHour < 0 || block.startHour > 23
      || !Number.isInteger(block.endHour) || block.endHour < 0 || block.endHour > 24 || block.startHour === block.endHour) {
      throw new Error('岗位排班时段必须具有合法星期与起止小时');
    }
    return { ...block, activity: assertWorldTextAllowed(String(block.activity || '工作'), '岗位排班活动') };
  });
  return { ...schedule as object, blocks: normalized };
}

function normalizePublicJobOpeningText(value: string, fieldName: string): string {
  return assertWorldTextAllowed(value.trim(), fieldName);
}

function isValidInterviewSalaryQuoteForHire(
  quote: InterviewSalaryQuoteBoundV1 | undefined,
  opening: { id: string; annualSalary: number },
  annualSalary: number,
  jobOpeningId: string | undefined,
): boolean {
  if (!quote || !jobOpeningId || quote.jobOpeningId !== jobOpeningId
    || quote.jobOpeningId !== opening.id || !quote.resultRequestFingerprint?.trim()
    || quote.baseAnnualSalary !== opening.annualSalary || quote.quotedAnnualSalary !== annualSalary) return false;
  try {
    const expected = quotePlayerInterviewSalaryV1(opening.annualSalary, {
      roundNumber: quote.roundNumber,
      outcome: 'passed',
      threshold: { finalOutcome: true, roundOutcome: 'passed', compositeScore: quote.score },
    });
    return quote.policyVersion === expected.policyVersion
      && quote.minimumAnnualSalary === expected.minimumAnnualSalary
      && quote.maximumAnnualSalary === expected.maximumAnnualSalary
      && quote.quotedAnnualSalary === expected.quotedAnnualSalary
      && quote.score === expected.score
      && quote.roundNumber === expected.roundNumber;
  } catch {
    return false;
  }
}

/** Creates a layer-C employment contract; organization membership and student enrollment remain separate operations. */
export async function hireCharacterToFaction(input: {
  contractId: string; characterId: string; factionId: string; skillId: string;
  positionName: string; description: string; annualSalary: number; tier: number; schedule?: unknown;
  interviewSalaryQuote?: InterviewSalaryQuoteBoundV1;
  requiredSkillCategory?: string; requiredSkillSubCategory?: string; jobOpeningId?: string; expectedWorldVersion?: number;
  organizationPositionRoleKind?: FactionPositionRoleKind; organizationPositionTier?: FactionPositionTier;
}): Promise<Profession> {
  if (!input.contractId?.trim() || !input.factionId?.trim()) throw new Error('雇佣合同与势力 ID 不能为空');
  if (!Number.isSafeInteger(input.annualSalary) || input.annualSalary < 0) throw new Error('年薪必须为非负安全整数');
  if (!Number.isInteger(input.tier) || input.tier < MIN_PROGRESSION_TIER || input.tier > MAX_PROGRESSION_TIER) throw new Error('岗位等阶必须为 1 至 12 阶');
  const name = assertWorldTextAllowed(input.positionName.trim(), '岗位名称');
  const description = assertWorldTextAllowed(input.description.trim(), '岗位说明');
  if (!name || !description) throw new Error('岗位名称与说明不能为空');
  const employee = findCharacter(input.characterId);
  if (employee.lifeStatus === 'deceased') throw new Error('已故角色不能入职');
  const allCharacters = useCharacterStore.getState().getAllCharacters();
  const skill = employee.skills.find((row: any) => row.id === input.skillId) as any;
  const requiredSkillCategory = input.requiredSkillCategory || skill?.category;
  const requiredSkillSubCategory = input.requiredSkillSubCategory || skill?.subCategory;
  if (typeof requiredSkillCategory !== 'string' || typeof requiredSkillSubCategory !== 'string' || !requiredSkillSubCategory.trim()) {
    throw new Error('新雇佣合同必须绑定明确的技能类别与专业方向。');
  }
  const schedule = validateProfessionSchedule(input.schedule);
  const skillQualification = validateProfessionRoleSkill({ skill, minimumTier: input.tier,
    requiredCategory: requiredSkillCategory, requiredSubCategory: requiredSkillSubCategory,
    characterCultivationTier: employee.combatStats.cultivationLevel.tier });
  if (!skillQualification.ok) throw new Error(skillQualification.reason || '角色技能不满足岗位要求。');
  if (allCharacters.some(row => row.characterId !== employee.characterId && row.professions.some(profession => profession.id === input.contractId))) {
    throw new Error('合同 ID 已被其他角色使用');
  }
  const existing = employee.professions.find(row => row.id === input.contractId);
  const initialCountries = useWorldStore.getState().countries;
  const found = locateFaction(initialCountries, input.factionId);
  if (!found) throw new Error('招聘单位不存在');
  if (found.faction.tier < input.tier) throw new Error('组织等阶不足以设立该等阶岗位');
  const employerBalance = found.faction.assets?.currency ?? 0;
  const committedPayroll = calculateOneMonthPayrollCommitment(allCharacters, input.factionId, input.annualSalary);
  if (!Number.isSafeInteger(employerBalance) || employerBalance < committedPayroll) {
    throw new Error(`招聘单位资金不足以覆盖现有及新合同的一个月工资承诺（需要 ${committedPayroll}）。`);
  }
  const jobOpening = input.jobOpeningId ? (found.faction.jobOpenings || []).find(row => row.id === input.jobOpeningId) : undefined;
  let initialProfileEligibility: ProfessionJobProfileCandidateEligibilityV1 | undefined;
  if (input.jobOpeningId) {
    if (!jobOpening || validateFactionJobOpening(jobOpening).length || !jobOpening.active || jobOpening.openingsRemaining <= 0) throw new Error('该招聘岗位不存在、已关闭或名额已满。');
    const salaryBindingValid = input.interviewSalaryQuote
      ? isValidInterviewSalaryQuoteForHire(input.interviewSalaryQuote, jobOpening, input.annualSalary, input.jobOpeningId)
      : jobOpening.annualSalary === input.annualSalary;
    // Both sides must pass through the same content-policy normalization before
    // exact binding comparison. assertWorldTextAllowed applies NFKC (e.g. full-width
    // punctuation); comparing its normalized input to the raw stored opening would
    // reject a legitimate accepted offer even when every public field is unchanged.
    const normalizedOpeningTitle = normalizePublicJobOpeningText(jobOpening.title, '公开招聘岗位名称');
    const normalizedOpeningDescription = normalizePublicJobOpeningText(jobOpening.description, '公开招聘岗位说明');
    if (normalizedOpeningTitle !== name || normalizedOpeningDescription !== description || !salaryBindingValid
      || jobOpening.positionTier !== input.tier || jobOpening.requiredSkillCategory !== requiredSkillCategory
      || jobOpening.requiredSkillSubCategory !== requiredSkillSubCategory) throw new Error('岗位合同参数与公开招聘条件或已接受薪酬报价不一致。');
    initialProfileEligibility=assertProfessionJobProfileCandidateEligible(employee,jobOpening);
  } else if (input.interviewSalaryQuote) {
    throw new Error('正式雇佣的面试薪酬报价必须绑定公开招聘岗位。');
  }
  const resolvePositionGrade = (
    faction: NonNullable<ReturnType<typeof locateFaction>>['faction'],
    opening: typeof jobOpening,
  ): { organizationPositionRoleKind?: FactionPositionRoleKind; organizationPositionTier?: FactionPositionTier } => {
    const policy = faction.positionPolicy;
    if (!policy || !policy.enabled) {
      if (input.organizationPositionRoleKind !== undefined || input.organizationPositionTier !== undefined) {
        throw new Error('组织未启用 C 层五阶职位策略，不能写入职位等级。');
      }
      return {};
    }
    const errors = validateFactionPositionPolicy(policy);
    if (errors.length) throw new Error(`组织五阶职位策略无效：${errors.join('；')}`);
    const roleKind = opening?.organizationPositionRoleKind || input.organizationPositionRoleKind;
    const grade = opening?.organizationPositionTier ?? input.organizationPositionTier;
    if (!roleKind || !Number.isInteger(grade) || (grade as number) < 1 || (grade as number) > 5) {
      throw new Error('组织已启用五阶职位策略，招聘岗位必须明确配置运营职位类别与五阶等级。');
    }
    if (opening && (opening.organizationPositionRoleKind !== roleKind || opening.organizationPositionTier !== grade)) {
      throw new Error('岗位合同的 C 层职位等级与公开招聘条件不一致。');
    }
    const minimum = policy.initialTierByRoleKind[roleKind];
    if (!Number.isInteger(minimum) || (grade as number) < minimum) {
      throw new Error('岗位 C 层职位等级低于该职位类别的组织起始等级。');
    }
    if (input.organizationPositionRoleKind !== undefined && input.organizationPositionRoleKind !== roleKind) {
      throw new Error('申请的组织职位类别与公开岗位不一致。');
    }
    if (input.organizationPositionTier !== undefined && input.organizationPositionTier !== grade) {
      throw new Error('申请的组织职位等级与公开岗位不一致。');
    }
    return { organizationPositionRoleKind: roleKind, organizationPositionTier: grade as FactionPositionTier };
  };
  const positionGrade = resolvePositionGrade(found.faction, jobOpening);
  if (existing) {
    if (existing.contractStatus !== 'terminated' && existing.employerFactionId === input.factionId
      && existing.jobOpeningId === input.jobOpeningId && existing.name === name && existing.description === description
      && existing.annualSalary === input.annualSalary && existing.tier === input.tier
      && existing.linkedSkillId === input.skillId && existing.linkedSkillCategory === requiredSkillCategory
      && existing.linkedSkillSubCategory === requiredSkillSubCategory
      && JSON.stringify(existing.schedule ?? null) === JSON.stringify(schedule ?? null)
      && existing.organizationPositionTier === positionGrade.organizationPositionTier
      && existing.organizationPositionRoleKind === positionGrade.organizationPositionRoleKind
      && existing.professionJobProfileId === (initialProfileEligibility?.status==='ELIGIBLE'?initialProfileEligibility.profileId:undefined)
      && existing.professionJobProfileVersion === (initialProfileEligibility?.status==='ELIGIBLE'?initialProfileEligibility.profileVersion:undefined)
      && existing.professionDefinitionId === (initialProfileEligibility?.status==='ELIGIBLE'?initialProfileEligibility.professionDefinitionId:undefined)
      && existing.professionDefinitionVersion === (initialProfileEligibility?.status==='ELIGIBLE'?initialProfileEligibility.professionDefinitionVersion:undefined)) return existing;
    throw new Error('合同 ID 已存在且内容不一致');
  }
  const now = useGameStore.getState().gameTimeInHours;
  let preparedHire: { profession: Profession; expectedEntityVersion: number; careerProgressions?: NonNullable<Character['professionCareerProgressions']> } | null = null;
  const committedProfession = await executeAuthoritativeMutation({
    mode: 'story', commandType: 'profession.hire', actorId: employee.characterId!, targetId: employee.characterId!,
    commandId: `profession-hire:${input.contractId}`, origin: 'profession:hire',
    ...(input.expectedWorldVersion !== undefined ? { expectedWorldVersion: input.expectedWorldVersion } : {}),
    parameters: { contractId: input.contractId, factionId: input.factionId, skillId: input.skillId, requiredSkillCategory, requiredSkillSubCategory, jobOpeningId: input.jobOpeningId || null, tier: input.tier, annualSalary: input.annualSalary, positionName: name, description, ...(schedule ? { schedule } : {}) },
    beforeExecute: async () => {
      const latestEmployee = findCharacter(employee.characterId!);
      const latestCountries = useWorldStore.getState().countries;
      const latestFaction = locateFaction(latestCountries, input.factionId);
      const latestSkill = latestEmployee.skills.find((row: any) => row.id === input.skillId) as any;
      const latestSkillQualification = validateProfessionRoleSkill({ skill: latestSkill, minimumTier: input.tier,
        requiredCategory: requiredSkillCategory, requiredSubCategory: requiredSkillSubCategory,
        characterCultivationTier: latestEmployee.combatStats.cultivationLevel.tier });
      const latestEmployerBalance = latestFaction?.faction.assets?.currency ?? 0;
      const latestPayrollCommitment = latestFaction ? calculateOneMonthPayrollCommitment(useCharacterStore.getState().getAllCharacters(), input.factionId, input.annualSalary) : Number.MAX_SAFE_INTEGER;
      const latestOpening = input.jobOpeningId ? latestFaction?.faction.jobOpenings?.find(row => row.id === input.jobOpeningId) : undefined;
      const latestProfileEligibility=latestOpening
        ?assertProfessionJobProfileCandidateEligible(latestEmployee,latestOpening):undefined;
      const latestSalaryBindingValid = !input.jobOpeningId ? !input.interviewSalaryQuote
        : !!latestOpening && (input.interviewSalaryQuote
          ? isValidInterviewSalaryQuoteForHire(input.interviewSalaryQuote, latestOpening, input.annualSalary, input.jobOpeningId)
          : latestOpening.annualSalary === input.annualSalary);
      const latestOpeningTextMatches = !!latestOpening
        && normalizePublicJobOpeningText(latestOpening.title, '公开招聘岗位名称') === name
        && normalizePublicJobOpeningText(latestOpening.description, '公开招聘岗位说明') === description;
      const openingInvalid = !!input.jobOpeningId && (!latestOpening || validateFactionJobOpening(latestOpening).length > 0
        || !latestOpening.active || latestOpening.openingsRemaining <= 0 || !latestOpeningTextMatches
        || !latestSalaryBindingValid
        || latestOpening.positionTier !== input.tier || latestSkill?.tier < latestOpening.minimumSkillTier
        || latestOpening.requiredSkillCategory !== requiredSkillCategory
        || latestOpening.requiredSkillSubCategory !== requiredSkillSubCategory
        || latestSkill?.category !== requiredSkillCategory || latestSkill?.subCategory !== requiredSkillSubCategory);
      let latestPositionGrade: ReturnType<typeof resolvePositionGrade> = {};
      try {
        if (latestFaction) latestPositionGrade = resolvePositionGrade(latestFaction.faction, latestOpening);
      } catch {
        latestPositionGrade = {};
      }
      const positionGradeInvalid = !latestFaction
        || latestPositionGrade.organizationPositionRoleKind !== positionGrade.organizationPositionRoleKind
        || latestPositionGrade.organizationPositionTier !== positionGrade.organizationPositionTier;
      if (!latestFaction || latestEmployee.lifeStatus === 'deceased' || !latestSkillQualification.ok || openingInvalid || positionGradeInvalid || latestFaction.faction.tier < input.tier
        || !Number.isSafeInteger(latestEmployerBalance) || latestEmployerBalance < latestPayrollCommitment
        || latestEmployee.professions.some(row => row.id === input.contractId)) {
        throw new Error('正式入职前岗位、技能、雇主资金或角色状态发生变化');
      }
      if(latestProfileEligibility?.status==='ELIGIBLE'
        &&(!latestProfileEligibility.profileId||!Number.isSafeInteger(latestProfileEligibility.profileVersion)
          ||!latestProfileEligibility.professionDefinitionId||!Number.isSafeInteger(latestProfileEligibility.professionDefinitionVersion)))
        throw new Error('PROFESSION_JOB_PROFILE_ELIGIBLE_PIN_MISSING');
      const committedProfession: Profession = {
        id: input.contractId, name, description, type: latestSkill.type, tier: input.tier,
        ...(latestProfileEligibility?.status==='ELIGIBLE'?{
          professionJobProfileId:latestProfileEligibility.profileId!,
          professionJobProfileVersion:latestProfileEligibility.profileVersion!,
          professionDefinitionId:latestProfileEligibility.professionDefinitionId!,
          professionDefinitionVersion:latestProfileEligibility.professionDefinitionVersion!,
        }:{}),
        annualSalary: input.annualSalary, employerName: latestFaction.faction.name,
        employerFactionId: input.factionId, ...(input.jobOpeningId ? { jobOpeningId: input.jobOpeningId } : {}), linkedSkillId: input.skillId,
        linkedSkillCategory: requiredSkillCategory as any,
        linkedSkillSubCategory: requiredSkillSubCategory,
        salaryLastSettledAtHours: now, salaryFractionalRemainder: 0,
        contractStatus: 'active', ...(schedule ? { schedule } : {}),
        ...(positionGrade.organizationPositionRoleKind && positionGrade.organizationPositionTier ? {
          organizationPositionRoleKind: positionGrade.organizationPositionRoleKind,
          organizationPositionTier: positionGrade.organizationPositionTier,
          organizationPositionPolicyVersion: 1 as const,
          organizationPositionContributionPoints: 0,
          organizationPositionServiceHours: 0,
          organizationPositionAttendanceCount: 0,
          organizationPositionReceipts: [],
        } : {}),
      };
      let nextCareerProgressions = latestEmployee.professionCareerProgressions || [];
      let careerProgressionsChanged = false;
      if (latestProfileEligibility?.status === 'ELIGIBLE') {
        const professionDefinition = resolveProfessionDefinitionSnapshotForJobProfileV1(
          useWorldStore.getState().professionDefinitionLibrary,
          latestProfileEligibility.professionDefinitionId!,
          latestProfileEligibility.professionDefinitionVersion!,
        );
        if (!professionDefinition || professionDefinition.lifecycle !== 'active') {
          throw new Error('PROFESSION_CAREER_PINNED_DEFINITION_NOT_MATERIALIZED');
        }
        const existingCareer = nextCareerProgressions.find(row =>
          row.professionDefinitionId === professionDefinition.id);
        if (existingCareer) {
          if (existingCareer.professionDefinitionVersion !== professionDefinition.definitionVersion) {
            throw new Error('PROFESSION_CAREER_DEFINITION_VERSION_MIGRATION_REQUIRED');
          }
        } else {
          const entryEvidenceFingerprint = fingerprintProfessionCareerEvidenceV1({
            source: 'profession.hire',
            characterId: latestEmployee.characterId,
            professionDefinitionId: professionDefinition.id,
            professionDefinitionVersion: professionDefinition.definitionVersion,
            profileId: latestProfileEligibility.profileId,
            profileVersion: latestProfileEligibility.profileVersion,
            gender: latestEmployee.gender,
            cultivationTier: latestEmployee.combatStats?.cultivationLevel?.tier,
            skills: (latestEmployee.skills || []).map(skill => ({
              id: skill.id, category: (skill as any).category, subCategory: (skill as any).subCategory,
              tier: skill.tier, definitionId: (skill as any).definitionId,
            })).sort((a, b) => String(a.id).localeCompare(String(b.id))),
            qualificationCredentialIds: (latestEmployee.professionQualificationCredentials || [])
              .map(row => row.credentialId).sort(),
            startedAtWorldHours: now,
          });
          const initialCareer = createProfessionCareerProgressionV1({
            characterId: latestEmployee.characterId!,
            profession: professionDefinition,
            startedAtWorldHours: now,
            entryEvidenceFingerprint,
          });
          nextCareerProgressions = [...nextCareerProgressions, initialCareer];
          careerProgressionsChanged = true;
        }
      }
      // PRE-07: an employment contract is layer C (operational role), not
      // automatic layer B organization membership or school enrollment. Preserve
      // both existing relations exactly; applicants may separately apply for
      // membership/student status through the organization's own admission flow.
      const updatedCountries = mapWorldFactions(latestCountries, faction => faction.id === input.factionId
        ? { ...faction,
            ...(input.jobOpeningId ? { jobOpenings: (faction.jobOpenings || []).map(opening => opening.id === input.jobOpeningId ? { ...opening, openingsRemaining: Math.max(0, opening.openingsRemaining - 1), active: opening.openingsRemaining > 1 } : opening) } : {}),
          } : faction);
      await useWorldStore.getState()._internal_setCountries(updatedCountries);
      const committedFaction = locateFaction(useWorldStore.getState().countries || [], input.factionId);
      if (!committedFaction) throw new Error('雇佣组织权威回读失败，入职已回滚。');
      if (input.jobOpeningId) {
        const committedOpening = (committedFaction.faction.jobOpenings || []).find(row => row.id === input.jobOpeningId);
        if (!committedOpening || committedOpening.openingsRemaining !== Math.max(0, (latestOpening?.openingsRemaining ?? 0) - 1)) {
          throw new Error('招聘岗位名额未能正确扣减，入职已回滚。');
        }
      }
      preparedHire = { profession: committedProfession, expectedEntityVersion: latestEmployee.entityVersion || 0,
        ...(careerProgressionsChanged ? { careerProgressions: nextCareerProgressions } : {}) };
    },
    mutate: () => {
      const prepared = preparedHire;
      if (!prepared) throw new Error('雇佣前置写入尚未完成，拒绝提交合同。');
      const latestEmployee = findCharacter(employee.characterId!);
      if (latestEmployee.lifeStatus === 'deceased' || (latestEmployee.entityVersion || 0) !== prepared.expectedEntityVersion
        || latestEmployee.professions.some(row => row.id === input.contractId)) {
        throw new Error('角色身份、版本或雇佣合同在正式提交时发生变化，入职已回滚。');
      }
      const latestSkill = latestEmployee.skills.find((row: any) => row.id === input.skillId) as any;
      const latestSkillQualification = validateProfessionRoleSkill({ skill: latestSkill, minimumTier: input.tier,
        requiredCategory: requiredSkillCategory, requiredSubCategory: requiredSkillSubCategory,
        characterCultivationTier: latestEmployee.combatStats.cultivationLevel.tier });
      if (!latestSkillQualification.ok) throw new Error('正式写入前岗位所需技能已不再满足，入职已回滚。');
      useCharacterStore.getState()._internal_updateCharacter(employee.characterId!, {
        professions: [...latestEmployee.professions, prepared.profession],
        ...(prepared.careerProgressions ? { professionCareerProgressions: prepared.careerProgressions } : {}),
      }, { origin: 'profession:hire-contract', commandType: 'profession.hire',
        parameters: { contractId: input.contractId, factionId: input.factionId } });
      return prepared.profession;
    },
  });
  return committedProfession;
}

/** Ends an employment contract; later payroll advances stop at the termination point. */
export async function terminateProfessionContract(characterId: string, contractId: string): Promise<void> {
  const employee = findCharacter(characterId);
  const contract = employee.professions.find(row => row.id === contractId);
  if (!contract || contract.contractStatus === 'terminated') return;
  if (employee.lifeStatus === 'deceased') throw new Error('已故角色不能主动终止雇佣合同');
  const now = useGameStore.getState().gameTimeInHours;
  let preparedTermination: {
    expectedEntityVersion: number;
    currencyBefore: number;
    nextAssets: Character['assets'];
    professions: Profession[];
    paid: number;
  } | null = null;
  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'profession.terminate', actorId: employee.characterId!, targetId: employee.characterId!,
    commandId: `profession-terminate:${contractId}:${now}`, origin: 'profession:terminate',
    parameters: { contractId, terminatedAtHours: now },
    beforeExecute: async () => {
      const current = findCharacter(employee.characterId!);
      const activeContract = current.professions.find(row => row.id === contractId);
      if (!activeContract || activeContract.contractStatus === 'terminated') throw new Error('待终止的雇佣合同已不存在或已终止');
      if (current.lifeStatus === 'deceased') throw new Error('已故角色不能主动终止雇佣合同');
      if (useGameStore.getState().gameTimeInHours !== now) throw new Error('结算期间世界时间发生变化，请重新提交终止合同操作。');
      const last = Number.isFinite(activeContract.salaryLastSettledAtHours)
        ? Math.max(0, activeContract.salaryLastSettledAtHours!) : now;
      const salary = settleMonthlySalary({ annualSalary: activeContract.annualSalary, lastSettledAtHours: last,
        nowHours: now, fractionalRemainder: Number.isFinite(activeContract.salaryFractionalRemainder) ? activeContract.salaryFractionalRemainder : 0 });
      let nextCountries = useWorldStore.getState().countries;
      let nextCurrency = current.assets.currency;
      let nextAssets = current.assets;
      if (salary.paid > 0) {
        if (activeContract.employerFactionId) {
          const employer = locateFaction(nextCountries, activeContract.employerFactionId);
          if (!employer) throw new Error('雇主组织已不存在，无法结清工资，合同保持有效');
          const balance = employer.faction.assets?.currency ?? 0;
          if (!Number.isSafeInteger(balance) || balance < salary.paid) throw new Error('雇主资金不足以结清已到期工资，合同保持有效并保留欠薪');
          const after = balance - salary.paid;
          const employerLedgerId = `salary-termination:${employee.characterId}:${contractId}:${now}:employer`;
          if (((employer.faction.assets as any)?.ledger || []).some((entry: any) => entry.id === employerLedgerId)) {
            throw new Error('雇主工资账本已存在相同结算记录，拒绝重复扣款。');
          }
          const employerEntry = { id: employerLedgerId, kind: 'salary' as const,
            occurredAtHours: now, amount: -salary.paid, currencyBefore: balance, currencyAfter: after,
            description: `终止合同前结清 ${employee.characterId} 的已到期工资`, referenceId: `${contractId}:${now}`,
            counterpartyCharacterId: employee.characterId!, counterpartyFactionId: activeContract.employerFactionId };
          nextCountries = mapWorldFactions(nextCountries, faction => faction.id === activeContract.employerFactionId
            ? { ...faction, assets: appendEconomyLedger({ ...(faction.assets || {}), currency: after } as any, [employerEntry]) } : faction);
          await useWorldStore.getState()._internal_setCountries(nextCountries);
          const committedEmployer = locateFaction(useWorldStore.getState().countries || [], activeContract.employerFactionId);
          const employerDebitRows = ((committedEmployer?.faction.assets as any)?.ledger || [])
            .filter((entry: any) => entry.id === employerLedgerId);
          if (!committedEmployer || committedEmployer.faction.assets?.currency !== after
            || employerDebitRows.length !== 1 || employerDebitRows[0].kind !== 'salary'
            || employerDebitRows[0].amount !== -salary.paid || employerDebitRows[0].currencyBefore !== balance
            || employerDebitRows[0].currencyAfter !== after || employerDebitRows[0].referenceId !== `${contractId}:${now}`
            || employerDebitRows[0].counterpartyCharacterId !== employee.characterId) {
            throw new Error('雇主工资扣款记录未能完整写入，合同终止已回滚。');
          }
        }
        nextCurrency += salary.paid;
        if (!Number.isSafeInteger(nextCurrency)) throw new Error('终止结算后的角色资金超出安全整数范围');
        const employeeLedgerId = `salary-termination:${employee.characterId}:${contractId}:${now}:employee`;
        if ((current.assets.ledger || []).some(entry => entry.id === employeeLedgerId)) throw new Error('员工工资账本已存在相同结算记录，拒绝重复入账。');
        const employeeEntry = { id: employeeLedgerId, kind: 'salary' as const,
          occurredAtHours: now, amount: salary.paid, currencyBefore: current.assets.currency, currencyAfter: nextCurrency,
          description: `终止合同前结清 ${activeContract.name} 的 ${salary.periodsPaid} 个已到期工资周期`, referenceId: `${contractId}:${now}`,
          ...(activeContract.employerFactionId ? { counterpartyFactionId: activeContract.employerFactionId } : {}) };
        nextAssets = appendEconomyLedger({ ...current.assets, currency: nextCurrency }, [employeeEntry]);
      }
      const professions = current.professions.map(row => row.id === contractId ? {
        ...row, salaryLastSettledAtHours: salary.nextSettledAtHours, salaryFractionalRemainder: salary.fractionalRemainder,
        contractStatus: 'terminated' as const,
      } : row);
      preparedTermination = { expectedEntityVersion: current.entityVersion || 0, currencyBefore: current.assets.currency,
        nextAssets, professions, paid: salary.paid };
    },
    mutate: () => {
      const prepared = preparedTermination;
      if (!prepared) throw new Error('合同终止的工资预结算尚未完成，拒绝提交。');
      const current = findCharacter(employee.characterId!);
      const activeContract = current.professions.find(row => row.id === contractId);
      if (!activeContract || activeContract.contractStatus === 'terminated' || current.lifeStatus === 'deceased'
        || (current.entityVersion || 0) !== prepared.expectedEntityVersion || current.assets.currency !== prepared.currencyBefore) {
        throw new Error('合同、角色或资金在正式终止时发生变化，操作已回滚。');
      }
      useCharacterStore.getState()._internal_updateCharacter(employee.characterId!, {
        assets: prepared.nextAssets, professions: prepared.professions,
      }, { origin: 'profession:terminate-contract', parameters: { contractId, paidBeforeTermination: prepared.paid, terminatedAtHours: now } });

      // The write adapter is not its own proof of success. Re-read the employee
      // from the authoritative Character Store and verify the terminal contract,
      // salary cursor/remainder and (when due) the exact credit ledger row before
      // allowing GameCommand/TurnTransaction to commit the paired faction debit.
      const committedEmployee = findCharacter(employee.characterId!);
      const committedContract = committedEmployee.professions.find(row => row.id === contractId);
      if (!committedContract || committedContract.contractStatus !== 'terminated'
        || committedContract.salaryLastSettledAtHours !== prepared.professions.find(row => row.id === contractId)?.salaryLastSettledAtHours
        || committedContract.salaryFractionalRemainder !== prepared.professions.find(row => row.id === contractId)?.salaryFractionalRemainder
        || committedEmployee.assets.currency !== prepared.nextAssets.currency) {
        throw new Error('员工合同终止或工资余额回读失败，已拒绝提交并回滚。');
      }
      if (prepared.paid > 0) {
        const employeeLedgerId = `salary-termination:${employee.characterId}:${contractId}:${now}:employee`;
        const matchingCredits = (committedEmployee.assets.ledger || []).filter(entry => entry.id === employeeLedgerId);
        if (matchingCredits.length !== 1 || matchingCredits[0].kind !== 'salary'
          || matchingCredits[0].amount !== prepared.paid
          || matchingCredits[0].currencyBefore !== prepared.currencyBefore
          || matchingCredits[0].currencyAfter !== prepared.nextAssets.currency
          || matchingCredits[0].occurredAtHours !== now
          || matchingCredits[0].referenceId !== `${contractId}:${now}`
          || (committedContract.employerFactionId && matchingCredits[0].counterpartyFactionId !== committedContract.employerFactionId)) {
          throw new Error('员工工资结算账本回读失败，已拒绝提交并回滚。');
        }
      }
    },
  });
}


export interface DeliverProfessionalServiceInput {
  receiptId: string;
  providerCharacterId: string;
  clientCharacterId: string;
  professionId: string;
  skillId: string;
  title: string;
  description: string;
  fee: number;
  minimumSkillTier?: number;
  /** Explicitly attribute this service to the provider's exact employer Faction; absent means personal service. */
  contributionFactionId?: string;
}

/** Real service transaction: verifies profession + skill, transfers money, and stores receipts on both parties. */
export async function deliverProfessionalService(input: DeliverProfessionalServiceInput): Promise<ServiceReceiptRecord> {
  if (!input.receiptId?.trim()) throw new Error('服务收据 ID 不能为空');
  if (input.providerCharacterId === input.clientCharacterId) throw new Error('角色不能向自己出售服务');
  if (!Number.isSafeInteger(input.fee) || input.fee < 0) throw new Error('服务费用必须为非负安全整数');
  const title = assertWorldTextAllowed(input.title.trim(), '服务标题');
  const description = assertWorldTextAllowed(input.description.trim(), '服务说明');
  if (!title || !description) throw new Error('服务标题和说明不能为空');
  const provider = findCharacter(input.providerCharacterId);
  const client = findCharacter(input.clientCharacterId);
  const existingProvider = (provider.serviceHistory || []).find(row => row.id === input.receiptId);
  const existingClient = (client.serviceHistory || []).find(row => row.id === input.receiptId);
  const replayProfession=provider.professions.find(row=>row.id===input.professionId);
  if(existingProvider&&replayProfession)assertProfessionPrivateServiceTargetAllowed(provider,replayProfession,client.characterId||'');
  if (existingProvider || existingClient) {
    if (!existingProvider || !existingClient || JSON.stringify(existingProvider) !== JSON.stringify(existingClient)) {
      throw new Error('服务收据 ID 已使用但双方记录不一致，拒绝重复扣款');
    }
    if (existingProvider.providerCharacterId !== provider.characterId || existingProvider.clientCharacterId !== client.characterId
      || existingProvider.skillId !== input.skillId || existingProvider.title !== input.title.trim()
      || existingProvider.description !== input.description.trim() || existingProvider.fee !== input.fee
      || existingProvider.contributionFactionId !== input.contributionFactionId
      || (existingProvider.professionId !== undefined && existingProvider.professionId !== input.professionId)
      || (existingProvider.minimumSkillTier !== undefined && existingProvider.minimumSkillTier !== (input.minimumSkillTier ?? 1))) {
      throw new Error('服务收据 ID 已绑定不同交易内容，拒绝将新交易伪装成旧交易重放');
    }
    return existingProvider;
  }
  if (provider.lifeStatus === 'deceased' || client.lifeStatus === 'deceased') throw new Error('已故角色不能提供或购买服务');
  const skill = provider.skills.find((row: any) => row.id === input.skillId);
  const minTier = input.minimumSkillTier ?? 1;
  if (!Number.isInteger(minTier) || minTier < MIN_PROGRESSION_TIER || minTier > MAX_PROGRESSION_TIER) throw new Error('服务最低技能等阶无效');
  if (!skill || skill.type !== SkillType.LIFE || !Number.isInteger(skill.tier) || skill.tier < minTier) throw new Error('服务提供者缺少满足等阶要求的生活职业技能');
  const profession = provider.professions.find(row => row.id === input.professionId && row.contractStatus !== 'terminated');
  if (!profession || !isProfessionLinkedToSkill(profession, skill as any)) {
    throw new Error('服务提供者的在职合同未绑定该生活职业技能，或技能专业方向不匹配');
  }
  assertProfessionPrivateServiceTargetAllowed(provider,profession,client.characterId||'');
  if (input.contributionFactionId !== undefined
    && (typeof input.contributionFactionId !== 'string' || !input.contributionFactionId.trim()
      || profession.employerFactionId !== input.contributionFactionId
      || profession.contractStatus !== 'active')) {
    throw new Error('组织贡献归属必须明确匹配服务者当前活动 Profession 雇主');
  }
  if (!Number.isSafeInteger(client.assets.currency) || client.assets.currency < input.fee) throw new Error('客户资金不足');
  const providerCurrency = provider.assets.currency;
  const providerAfter = providerCurrency + input.fee;
  if (!Number.isSafeInteger(providerAfter)) throw new Error('服务收入超出资金安全整数范围');
  const now = useGameStore.getState().gameTimeInHours;
  const eventId = createServiceDeliveryAttemptEventId();
  const receipt: ServiceReceiptRecord = {
    id: input.receiptId, providerCharacterId: provider.characterId!, clientCharacterId: client.characterId!,
    skillId: skill.id, title, description, fee: input.fee, deliveredAtHours: now, status: 'delivered',
    professionId: input.professionId, minimumSkillTier: minTier, sourceEventId: eventId,
    ...(input.contributionFactionId ? { contributionFactionId: input.contributionFactionId } : {}),
  };
  return executeAuthoritativeMutation({
    mode: 'story', commandType: 'economy.service.deliver', actorId: provider.characterId!, targetId: client.characterId!,
    commandId: `service:${receipt.id}`, eventId, origin: 'economy:service-delivery',
    parameters: { receiptId: receipt.id, providerId: provider.characterId, clientId: client.characterId, skillId: skill.id,
      professionId: input.professionId, title, description, fee: input.fee, minimumSkillTier: minTier,
      contributionFactionId: input.contributionFactionId ?? null },
    mutate: async () => {
      const latestProvider = findCharacter(provider.characterId!);
      const latestClient = findCharacter(client.characterId!);
      const latestSkill = latestProvider.skills.find((row: any) => row.id === input.skillId);
      const latestProfession = latestProvider.professions.find(row => row.id === input.professionId && row.contractStatus !== 'terminated');
      if (latestProvider.lifeStatus === 'deceased' || latestClient.lifeStatus === 'deceased'
        || !latestSkill || latestSkill.type !== SkillType.LIFE || latestSkill.tier < minTier
        || !latestProfession || !isProfessionLinkedToSkill(latestProfession, latestSkill as any)) {
        throw new Error('服务交付前服务资格或参与者状态发生变化');
      }
      const latestPrivateServiceTarget=assertProfessionPrivateServiceTargetAllowed(
        latestProvider,latestProfession,latestClient.characterId||'');
      if (!Number.isSafeInteger(latestClient.assets.currency) || latestClient.assets.currency < input.fee) throw new Error('服务交付前客户资金已变化');
      const latestProviderAfter = latestProvider.assets.currency + input.fee;
      if (!Number.isSafeInteger(latestProviderAfter)) throw new Error('服务收入超出资金安全整数范围');
      const latestClientAfter = latestClient.assets.currency - input.fee;
      const providerEntry = { id: `service:${receipt.id}:provider`, kind: 'service' as const, occurredAtHours: now,
        amount: input.fee, currencyBefore: latestProvider.assets.currency, currencyAfter: latestProviderAfter,
        description: `交付服务：${title}`, referenceId: receipt.id, counterpartyCharacterId: latestClient.characterId! };
      const clientEntry = { id: `service:${receipt.id}:client`, kind: 'service' as const, occurredAtHours: now,
        amount: -input.fee, currencyBefore: latestClient.assets.currency, currencyAfter: latestClientAfter,
        description: `购买服务：${title}`, referenceId: receipt.id, counterpartyCharacterId: latestProvider.characterId! };
      const providerAssets = appendEconomyLedger({ ...latestProvider.assets, currency: latestProviderAfter }, [providerEntry]);
      const clientAssets = appendEconomyLedger({ ...latestClient.assets, currency: latestClientAfter }, [clientEntry]);
      const nextProviderProfessions=latestPrivateServiceTarget?.targetCharacterId
        ?latestProvider.professions.map(row=>row.id===input.professionId
          ?{...row,privateServiceTargetCharacterId:latestPrivateServiceTarget.targetCharacterId}:row)
        :latestProvider.professions;
      const targetWasBound=!!latestPrivateServiceTarget?.targetCharacterId
        &&latestProfession.privateServiceTargetCharacterId!==latestPrivateServiceTarget.targetCharacterId;
      useCharacterStore.getState()._internal_updateCharacter(provider.characterId!,{
        assets:providerAssets,
        serviceHistory:[...(latestProvider.serviceHistory||[]),receipt].slice(-500),
        ...(latestPrivateServiceTarget?.targetCharacterId?{professions:nextProviderProfessions}:{}),
      },{
        origin:targetWasBound?'profession:private-service-target:bind':'economy:service-provider-credit',
        commandType:'economy.service.deliver',
        parameters:{receiptId:receipt.id,fee:input.fee,...(latestPrivateServiceTarget?.targetCharacterId
          ?{privateServiceTargetCharacterId:latestPrivateServiceTarget.targetCharacterId}:{})},
      });
      if(latestPrivateServiceTarget?.targetCharacterId){
        const targets=findCharacter(provider.characterId!).professions.filter(row=>row.id===input.professionId)
          .map(row=>row.privateServiceTargetCharacterId);
        if(targets.length!==1||targets[0]!==latestPrivateServiceTarget.targetCharacterId)
          throw new Error('PROFESSION_PRIVATE_SERVICE_TARGET_READBACK_MISMATCH');
      }
      useCharacterStore.getState()._internal_updateCharacter(client.characterId!, {
        assets: clientAssets, serviceHistory: [...(latestClient.serviceHistory || []), receipt].slice(-500),
      }, { origin: 'economy:service-client-debit', parameters: { receiptId: receipt.id, fee: input.fee } });

      // Organization contribution is opt-in and requires an explicit exact
      // employer FactionId. The client fee remains a bilateral Character payment:
      // it is not treated as organization lifetimeSpend, service hours, or attendance.
      if (input.contributionFactionId) {
        const currentCountries = useWorldStore.getState().countries || [];
        const employerMatches = allWorldFactions(currentCountries)
          .filter(row => row.id === input.contributionFactionId);
        if (employerMatches.length !== 1) {
          throw new Error(employerMatches.length
            ? 'PROFESSIONAL_SERVICE_CONTRIBUTION_EMPLOYER_AMBIGUOUS'
            : 'PROFESSIONAL_SERVICE_CONTRIBUTION_EMPLOYER_NOT_FOUND');
        }
        const employer = employerMatches[0];
        const providerAfterService = findCharacter(provider.characterId!);
        const contributionProfession = (providerAfterService.professions || [])
          .filter(row => row.id === input.professionId
            && row.employerFactionId === input.contributionFactionId
            && row.contractStatus === 'active');
        if (contributionProfession.length !== 1) {
          throw new Error('PROFESSIONAL_SERVICE_CONTRIBUTION_PROFESSION_NOT_UNIQUE');
        }
        if (employer.membershipPolicy?.enabled
          && (employer.membershipPolicy.serviceDeliveryContributionPoints || 0) > 0) {
          const membershipUpdate = applyFactionMembershipServiceDelivery({
            factionId: employer.id,
            characterId: provider.characterId!,
            professionId: input.professionId,
            sourceReferenceId: eventId,
            occurredAtHours: now,
            membershipRecords: employer.membershipRecords || [],
            policy: employer.membershipPolicy,
          });
          if (membershipUpdate?.changed) {
            const nextCountries = mapWorldFactions(currentCountries, row => row.id === employer.id
              ? { ...row, membershipRecords: membershipUpdate.membershipRecords }
              : row);
            await useWorldStore.getState()._internal_setCountries(nextCountries);
            const committedEmployerRows = allWorldFactions(useWorldStore.getState().countries || [])
              .filter(row => row.id === employer.id);
            const committedRecords = (committedEmployerRows[0]?.membershipRecords || [])
              .filter(row => row.membershipId === membershipUpdate.updatedRecord.membershipId);
            if (committedEmployerRows.length !== 1 || committedRecords.length !== 1
              || JSON.stringify(committedRecords[0]) !== JSON.stringify(membershipUpdate.updatedRecord)
              || !committedRecords[0].contributionReceipts.some(row =>
                row.receiptId === membershipUpdate.receipt.receiptId
                && row.sourceReferenceId === eventId && row.kind === 'service')) {
              throw new Error('PROFESSIONAL_SERVICE_B_MEMBERSHIP_CONTRIBUTION_READBACK_MISMATCH');
            }
          }
        }

        const latestEmployerMatches = allWorldFactions(useWorldStore.getState().countries || [])
          .filter(row => row.id === employer.id);
        if (latestEmployerMatches.length !== 1) throw new Error('PROFESSIONAL_SERVICE_CONTRIBUTION_EMPLOYER_READBACK_MISMATCH');
        const latestEmployer = latestEmployerMatches[0];
        if (latestEmployer.positionPolicy?.enabled
          && (latestEmployer.positionPolicy.serviceDeliveryContributionPoints || 0) > 0) {
          const latestProvider = findCharacter(provider.characterId!);
          const latestProfessions = (latestProvider.professions || [])
            .filter(row => row.id === input.professionId
              && row.employerFactionId === latestEmployer.id
              && row.contractStatus === 'active');
          if (latestProfessions.length !== 1) {
            throw new Error('PROFESSIONAL_SERVICE_C_POSITION_PROFESSION_NOT_UNIQUE');
          }
          const positionUpdate = applyFactionPositionServiceDelivery({
            employerFactionId: latestEmployer.id,
            characterId: provider.characterId!,
            contractId: input.professionId,
            sourceReferenceId: eventId,
            occurredAtHours: now,
            policy: latestEmployer.positionPolicy,
            profession: latestProfessions[0],
          });
          if (positionUpdate?.changed) {
            const updatedProfessions = latestProvider.professions.map(row =>
              row.id === input.professionId ? positionUpdate.profession : row);
            useCharacterStore.getState()._internal_updateCharacter(provider.characterId!, {
              professions: updatedProfessions,
            }, { origin: 'profession:service-delivery-position-contribution',
              parameters: { receiptId: receipt.id, sourceEventId: eventId, factionId: latestEmployer.id } });
            const committedProvider = findCharacter(provider.characterId!);
            const committedContracts = (committedProvider.professions || [])
              .filter(row => row.id === input.professionId && row.employerFactionId === latestEmployer.id);
            if (committedContracts.length !== 1
              || JSON.stringify(committedContracts[0]) !== JSON.stringify(positionUpdate.profession)
              || !committedContracts[0].organizationPositionReceipts?.some(row =>
                row.receiptId === positionUpdate.receipt.receiptId
                && row.sourceReferenceId === eventId && row.kind === 'service-delivery')) {
              throw new Error('PROFESSIONAL_SERVICE_C_POSITION_CONTRIBUTION_READBACK_MISMATCH');
            }
          }
        }
      }
      return receipt;
    },
  });
}
