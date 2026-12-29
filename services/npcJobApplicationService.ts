import { allWorldFactions, mapWorldFactions } from '../domain/worldTerritory';
import type { Character, Country, Faction } from '../types';
import '../domain/v213ModelExtensions';
import type { FactionJobApplication } from '../domain/v213ModelExtensions';
import { validateFactionJobOpening, calculateOneMonthPayrollCommitment, validateProfessionRoleSkill } from '../domain/professionRules';
import { buildNpcJobApplication, createNpcJobApplicationId, findExistingNpcJobApplication } from '../domain/npcJobApplicationRules';
import { discoverNpcJobOpenings } from './npcJobSearchService';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';

function findCharacter(characterId: string): Character {
  const rows = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === characterId);
  if (rows.length !== 1) throw new Error(rows.length ? 'NPC 求职者身份不唯一。' : 'NPC 求职者不存在。');
  return rows[0];
}
function locateFaction(countries: readonly Country[], factionId: string): Faction {
  const rows = allWorldFactions(countries).filter(row => row.id === factionId);
  if (rows.length !== 1) throw new Error(rows.length ? '招聘组织身份不唯一。' : '招聘组织不存在。');
  return rows[0];
}
function hasActiveEmployment(character: Character): boolean {
  return (character.professions || []).some(row => row.contractStatus !== 'terminated');
}

export interface NpcJobApplicationSubmission {
  status: 'submitted' | 'already_pending';
  application: FactionJobApplication;
}

/**
 * Submit one deterministic NPC application. This records only the request: it does
 * not reserve a vacancy, charge a fee, add membership, or create employment.
 */
export async function submitNpcJobApplication(input: {
  characterId: string; factionId: string; jobOpeningId: string; skillId: string;
}): Promise<NpcJobApplicationSubmission> {
  const initialCharacter = findCharacter(input.characterId);
  if (useCharacterStore.getState().getProtagonist()?.characterId === input.characterId) throw new Error('本轮仅处理 NPC 自主求职，不代替玩家提交申请。');
  if (initialCharacter.lifeStatus !== 'alive' || hasActiveEmployment(initialCharacter)) throw new Error('只有未在职的存活 NPC 可以提交求职申请。');
  const now = useGameStore.getState().gameTimeInHours;
  const initialFaction = locateFaction(useWorldStore.getState().countries, input.factionId);
  const initialApplications = ((initialFaction as any).jobApplications || []) as FactionJobApplication[];
  const prior = findExistingNpcJobApplication(initialApplications, input.characterId, input.jobOpeningId);
  if (prior) return { status: 'already_pending', application: prior };
  if (initialApplications.some(row => row.applicationId === createNpcJobApplicationId({ characterId: input.characterId, factionId: input.factionId, jobOpeningId: input.jobOpeningId, submittedAtHours: now }))) {
    throw new Error('相同世界时刻的求职申请命令已存在，拒绝重用已结束的申请身份。');
  }
  const discovered = discoverNpcJobOpenings(input.characterId);
  if (discovered.verdict !== 'ELIGIBLE') throw new Error('NPC 当前没有通过规则校验的求职岗位。');
  const candidate = discovered.candidates.find(row => row.factionId === input.factionId && row.openingId === input.jobOpeningId && row.skillId === input.skillId);
  if (!candidate) throw new Error('求职岗位或技能资格已变化，必须重新发现岗位。');
  const applicationId = createNpcJobApplicationId({ characterId: input.characterId, factionId: input.factionId,
    jobOpeningId: input.jobOpeningId, submittedAtHours: now });
  let prepared: FactionJobApplication | null = null;
  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'npc.job.apply', actorId: input.characterId, targetId: input.characterId,
    commandId: applicationId, origin: 'npc:job-application',
    parameters: { applicationId, factionId: input.factionId, jobOpeningId: input.jobOpeningId, skillId: input.skillId, submittedAtHours: now },
    beforeExecute: async () => {
      const character = findCharacter(input.characterId);
      const world = useWorldStore.getState();
      const countries = world.countries;
      const faction = locateFaction(countries, input.factionId);
      if (useGameStore.getState().gameTimeInHours !== now) throw new Error('提交期间世界时间变化，求职申请需要重新评估。');
      if (character.lifeStatus !== 'alive' || hasActiveEmployment(character)) throw new Error('NPC 已死亡或已入职，不能提交求职申请。');
      const existing = findExistingNpcJobApplication((faction as any).jobApplications, input.characterId, input.jobOpeningId);
      if (existing) throw new Error('该 NPC 已有待处理或已接受的同岗位申请。');
      const openings = (faction.jobOpenings || []).filter(row => row.id === input.jobOpeningId);
      if (openings.length !== 1) throw new Error('招聘岗位不存在或身份不唯一。');
      const opening = openings[0];
      if (validateFactionJobOpening(opening).length || !opening.active || opening.openingsRemaining <= 0
        || faction.tier < opening.positionTier) throw new Error('招聘岗位已关闭、名额已满或组织等阶不足。');
      // Re-discover against the latest authoritative Character, inventory, Tool ledger and world snapshots.
      // This reuses the same inventory-aware gate as NPC job search instead of a weaker second evaluator path.
      const latestDiscovery = discoverNpcJobOpenings(input.characterId);
      if (latestDiscovery.verdict === 'UNKNOWN') {
        throw new Error('NPC_JOB_APPLICATION_JOB_PROFILE_UNKNOWN:' + (latestDiscovery.reason || 'EVIDENCE_UNKNOWN'));
      }
      if (latestDiscovery.verdict !== 'ELIGIBLE') {
        throw new Error('NPC_JOB_APPLICATION_JOB_PROFILE_BLOCKED:' + (latestDiscovery.reason || 'NO_ELIGIBLE_OPENING'));
      }
      const latestCandidate = latestDiscovery.candidates.find(row => row.factionId === input.factionId
        && row.openingId === input.jobOpeningId && row.skillId === input.skillId);
      if (!latestCandidate) throw new Error('NPC_JOB_APPLICATION_CANDIDATE_CHANGED_REDISCOVERY_REQUIRED');
      const skill = character.skills.find(row => row.id === input.skillId) as any;
      const qualification = validateProfessionRoleSkill({ skill, minimumTier: opening.positionTier,
        requiredCategory: opening.requiredSkillCategory, requiredSubCategory: opening.requiredSkillSubCategory,
        characterCultivationTier: character.combatStats?.cultivationLevel?.tier ?? -1 });
      if (!qualification.ok) throw new Error('NPC 当前技能不再满足岗位要求。');
      const payroll = calculateOneMonthPayrollCommitment(useCharacterStore.getState().getAllCharacters(), input.factionId, opening.annualSalary);
      const balance = faction.assets?.currency ?? 0;
      if (!Number.isSafeInteger(balance) || balance < payroll) throw new Error('招聘组织当前资金不足以覆盖一个月工资承诺。');
      prepared = buildNpcJobApplication({ applicationId, characterId: character.characterId!, characterName: character.name,
        factionId: input.factionId, candidate: { ...latestCandidate, title: opening.title, description: opening.description,
          annualSalary: opening.annualSalary, positionTier: opening.positionTier, requiredSkillCategory: opening.requiredSkillCategory,
          requiredSkillSubCategory: opening.requiredSkillSubCategory, skillTier: skill.tier }, submittedAtHours: now });
      const nextCountries = mapWorldFactions(countries, row => row.id === input.factionId
        ? { ...row, jobApplications: [...(((row as any).jobApplications || []) as FactionJobApplication[]), prepared!] } as Faction
        : row);
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const committed = locateFaction(useWorldStore.getState().countries, input.factionId) as any;
      const matches = (committed.jobApplications || []).filter((row: FactionJobApplication) => row.applicationId === applicationId);
      if (matches.length !== 1 || matches[0].characterId !== input.characterId || matches[0].jobOpeningId !== input.jobOpeningId
        || matches[0].status !== 'pending') throw new Error('求职申请权威状态回读不一致，已触发事务回滚。');
    },
    mutate: () => {
      if (!prepared) throw new Error('求职申请尚未通过前置校验。');
      return prepared;
    },
  });
  const committedFaction = locateFaction(useWorldStore.getState().countries, input.factionId) as any;
  const committed = (committedFaction.jobApplications || []).filter((row: FactionJobApplication) => row.applicationId === applicationId);
  if (committed.length !== 1) throw new Error('求职申请提交后未能唯一回读。');
  return { status: 'submitted', application: committed[0] };
}
