import type { Character, Country, Faction } from '../types';
import type { FactionLearningOffer } from '../domain/v213ModelExtensions';
import '../domain/v213ModelExtensions';
import { ABILITY_CATEGORY_CATALOG, type AbilityCategory, type AbilityRecord } from '../domain/abilityCatalog';
import { normalizeAbilityList } from '../domain/abilityCatalog';
import { resolveFactionAdmission, resolveFactionStudy, isFactionTechniqueOffer } from '../domain/factionAcademyRules';
import { assertWorldTextAllowed } from '../domain/worldContentPolicy';
import { createTechniqueEffectProfile } from '../domain/techniqueRules';
import { resolveTechniqueDefinitionMetadata } from '../domain/techniqueTemplateRules';
import { resolveAndValidateTechniqueDefinitionReference } from '../domain/techniqueLibraryRules';
import { buildTechniqueCapabilityContext } from '../domain/abilityRules';
import { migrateLegacyTechniqueForExplicitWrite, isTechniqueProgressionCategory, resolveTechniqueRuntimeState, type TechniqueProgressionRecord } from '../domain/techniqueProgressionRules';
import { appendLearningSource, compareAbilityMastery, createLearningSourceRecord } from '../domain/learningSourceRules';
import { appendEconomyLedger } from '../domain/economy';
import { applyFactionMembershipCoursePurchase } from '../domain/factionMembershipContributionRules';
import { beginTurnTransaction, commitTurnTransaction, rollbackTurnTransaction, hasActiveTurnTransaction } from './turnTransaction';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';
import { SkillType } from '../types';
import {
  createFactionMembershipRecordForApplication,
  resolveFactionMembershipApplicationMode,
} from '../domain/factionMembershipApplicationRules';
import {
  validateFactionMembershipRecord,
  type FactionMembershipQualificationEvidence,
  type FactionMembershipRecord,
} from '../domain/factionMembershipRules';
import '../domain/v416ModelExtensions';

function assertCanonicalFactionOfferReference(offer: FactionLearningOffer): void {
  if (offer.definitionId === undefined && offer.definitionVersion === undefined) return;
  resolveAndValidateTechniqueDefinitionReference(
    useWorldStore.getState().techniqueLibrary || [],
    offer as unknown as Record<string, unknown>,
  );
}

function findCharacter(identifier: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters()
    .filter(character => character.characterId === identifier || character.name === identifier);
  if (matches.length !== 1 || !matches[0].characterId) throw new Error(matches.length > 1 ? '角色身份不唯一，请使用稳定角色 ID。' : '找不到该角色。');
  return matches[0];
}

function newEconomyEventId(prefix: string): string {
  const cryptoApi = globalThis.crypto;
  return cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? `${prefix}:${cryptoApi.randomUUID()}`
    : `${prefix}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 14)}`;
}

function requireWalletBalance(value: unknown, label: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw new Error(`${label}资金账户无效`);
  return value as number;
}

function safeMembershipEvidenceTier(value: unknown): number | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const tier = (value as { tier?: unknown }).tier;
  return Number.isInteger(tier) && typeof tier === 'number' && tier >= 0 && tier <= 12 ? tier : undefined;
}

/** Copy only existing character, skill and contract facts; never mint narrative scores or contribution receipts. */
function buildFactionMembershipQualificationEvidence(
  character: Character,
  faction: Faction,
): FactionMembershipQualificationEvidence {
  const stats = character.combatStats as unknown as Record<string, unknown>;
  const evidence: FactionMembershipQualificationEvidence = {};
  const fields = [
    ['cultivationLevel', 'cultivationTier'],
    ['spirit', 'spiritTier'],
    ['cultivationAptitude', 'cultivationAptitudeTier'],
    ['spiritAptitude', 'spiritAptitudeTier'],
    ['enlightenmentAptitude', 'enlightenmentAptitudeTier'],
  ] as const;
  for (const [source, target] of fields) {
    const value = safeMembershipEvidenceTier(stats[source]);
    if (value !== undefined) evidence[target] = value;
  }
  const professionSkills = (character.skills || []).filter(skill => {
    const category = (skill as unknown as { category?: unknown }).category;
    return (category === 'life_profession' || category === 'cultivation_profession')
      && Number.isInteger(skill.tier) && skill.tier >= 0 && skill.tier <= 12;
  });
  if (professionSkills.length) evidence.professionTier = Math.max(...professionSkills.map(skill => skill.tier));

  const appointmentTiers = (character.professions || [])
    .filter(profession => profession.employerFactionId === faction.id && profession.contractStatus !== 'terminated')
    .map(profession => profession.tier)
    .filter(value => Number.isInteger(value) && value >= 0 && value <= 12);
  for (const assignment of faction.roleAssignments || []) {
    if (assignment.characterId !== character.characterId) continue;
    const raw = assignment as unknown as { appointmentTier?: unknown; positionTier?: unknown };
    const tier = Number.isInteger(raw.appointmentTier) ? raw.appointmentTier
      : Number.isInteger(raw.positionTier) ? raw.positionTier : undefined;
    if (typeof tier === 'number' && tier >= 0 && tier <= 12) appointmentTiers.push(tier);
  }
  if (appointmentTiers.length) evidence.appointmentTier = Math.max(...appointmentTiers);
  return evidence;
}

function hasActiveFactionMembershipRecord(faction: Faction, characterId: string): boolean {
  const records = (faction as any).membershipRecords;
  if (records === undefined) return false;
  if (!Array.isArray(records)) throw new Error('组织正式成员记录集合损坏，拒绝继续申请。');
  for (const record of records) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      throw new Error('组织正式成员记录包含畸形记录，拒绝继续申请。');
    }
    if (record.characterId === characterId && (record.status === 'active' || record.status === 'suspended')) return true;
  }
  return false;
}

function cloneCountries(): Country[] {
  return JSON.parse(JSON.stringify(useWorldStore.getState().countries || [])) as Country[];
}

function findFactionIn(countries: Country[], factionId: string): Faction | undefined {
  for (const country of countries) {
    const rootFaction = (country.factions || []).find(entry => entry.id === factionId);
    if (rootFaction) return rootFaction;
    for (const city of country.cities || []) {
      const faction = (city.factions || []).find(entry => entry.id === factionId);
      if (faction) return faction;
    }
  }
  return undefined;
}

function replaceFaction(countries: Country[], factionId: string, update: (faction: Faction) => Faction): boolean {
  for (const country of countries) {
    const rootIndex = (country.factions || []).findIndex(entry => entry.id === factionId);
    if (rootIndex >= 0) { country.factions![rootIndex] = update(country.factions![rootIndex]); return true; }
    for (const city of country.cities || []) {
      const index = (city.factions || []).findIndex(entry => entry.id === factionId);
      if (index >= 0) { city.factions[index] = update(city.factions[index]); return true; }
    }
  }
  return false;
}

class CommitWorldChangesAndFail extends Error {
  constructor(message: string) { super(message); this.name = 'CommitWorldChangesAndFail'; }
}

async function inWorldTransaction<T>(label: string, run: () => Promise<T>): Promise<T> {
  // When called by a larger authoritative command (e.g. the unified A/B/C
  // admission reviewer), join that parent snapshot. Never attempt to open a
  // second TurnSnapshot while an authoritative transaction is already active.
  if (hasActiveTurnTransaction()) return await run();

  const transactionId = await beginTurnTransaction('story');
  try {
    const result = await run();
    await commitTurnTransaction(transactionId);
    return result;
  } catch (error) {
    // Time that reaches a character's lifespan boundary is a valid world fact.
    // Commit that elapsed time/death state, but do not grant the course or debit tuition.
    if (error instanceof CommitWorldChangesAndFail) {
      if (hasActiveTurnTransaction()) await commitTurnTransaction(transactionId);
      throw new Error(error.message);
    }
    if (hasActiveTurnTransaction()) {
      try { await rollbackTurnTransaction(transactionId); }
      catch (rollbackError) {
        throw new Error(`${error instanceof Error ? error.message : String(error)}；${label}事务恢复失败：${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`);
      }
    }
    throw error;
  }
}

export async function applyToFaction(
  characterIdentifier: string,
  factionId: string,
): Promise<{ accepted: boolean; reason: string; feePaid: number; membershipId?: string; membershipTier?: number }> {
  const initialCharacter = findCharacter(characterIdentifier);
  const initialFaction = findFactionIn(cloneCountries(), factionId);
  if (!initialFaction) throw new Error('找不到目标组织。');
  if ((initialFaction.memberCharacterIds || []).includes(initialCharacter.characterId!)
    || hasActiveFactionMembershipRecord(initialFaction, initialCharacter.characterId!)) {
    throw new Error('该角色已经是组织成员。');
  }
  const requestTime = useGameStore.getState().gameTimeInHours;
  const sameTimeApplication = (initialFaction.applications || []).find(row =>
    row.characterId === initialCharacter.characterId && row.appliedAtHours === requestTime);
  if (sameTimeApplication) {
    const record = (initialFaction.membershipRecords || []).find(row =>
      row.characterId === initialCharacter.characterId && row.status === 'active');
    return {
      accepted: sameTimeApplication.status === 'approved',
      reason: sameTimeApplication.reason,
      feePaid: 0,
      ...(record ? { membershipId: record.membershipId, membershipTier: record.currentTier } : {}),
    };
  }
  if ((initialFaction.applications || []).some(row =>
    row.characterId === initialCharacter.characterId && row.status === 'approved')) {
    throw new Error('该角色已经通过组织申请，无需重复提交。');
  }
  const initialMembershipMode = resolveFactionMembershipApplicationMode(initialFaction.membershipPolicy);
  if (initialMembershipMode.kind === 'disabled') {
    throw new Error('该组织未设立正式聚集成员/会员制度；可申请其公开运营岗位，但不能申请成为组织成员。');
  }
  const admission = resolveFactionAdmission(initialCharacter, initialFaction);
  if (initialCharacter.assets.currency < admission.applicationFee) {
    throw new Error(`申请费用不足：需要 ${admission.applicationFee}。`);
  }

  const transferId = `faction-application:${factionId}:${initialCharacter.characterId}:${requestTime}`;
  return inWorldTransaction('组织申请', async () => {
    const character = findCharacter(initialCharacter.characterId!);
    const countries = cloneCountries();
    const now = useGameStore.getState().gameTimeInHours;
    const updatedFaction = findFactionIn(countries, factionId);
    if (!updatedFaction) throw new Error('申请期间目标组织已不存在。');
    if ((updatedFaction.memberCharacterIds || []).includes(character.characterId!)
      || hasActiveFactionMembershipRecord(updatedFaction, character.characterId!)) {
      throw new Error('申请期间该角色已加入组织。');
    }
    if ((updatedFaction.applications || []).some(row =>
      row.characterId === character.characterId && row.appliedAtHours === now)) {
      throw new Error('该申请已在当前游戏时刻提交，拒绝重复扣费。');
    }
    if ((updatedFaction.applications || []).some(row =>
      row.characterId === character.characterId && row.status === 'approved')) {
      throw new Error('该角色已经通过组织申请，无需重复提交。');
    }

    const latestMembershipMode = resolveFactionMembershipApplicationMode(updatedFaction.membershipPolicy);
    if (latestMembershipMode.kind === 'disabled') {
      throw new Error('申请期间该组织已关闭正式成员制度，未扣费、未写入成员记录。');
    }
    const latestAdmission = resolveFactionAdmission(character, updatedFaction);
    if (!Number.isSafeInteger(character.assets.currency)
      || character.assets.currency < latestAdmission.applicationFee) {
      throw new Error('申请期间资金发生变化，无法支付申请费。');
    }
    const factionBalance = requireWalletBalance(updatedFaction.assets?.currency ?? 0, '组织');
    if (!Number.isSafeInteger(factionBalance + latestAdmission.applicationFee)) {
      throw new Error('组织收取申请费后超出资金安全整数范围。');
    }
    const application = {
      characterId: character.characterId!,
      characterName: character.name,
      status: latestAdmission.ok ? 'approved' as const : 'rejected' as const,
      appliedAtHours: now,
      decidedAtHours: now,
      reason: latestAdmission.reason,
    };
    const newMembershipRecord: FactionMembershipRecord | undefined = latestAdmission.ok
      && latestMembershipMode.kind === 'enabled'
      ? createFactionMembershipRecordForApplication({
        mode: latestMembershipMode,
        existingRecords: updatedFaction.membershipRecords,
        factionId,
        characterId: character.characterId!,
        membershipId: newEconomyEventId('faction-membership'),
        joinedAtHours: now,
        qualificationEvidence: buildFactionMembershipQualificationEvidence(character, updatedFaction),
      })
      : undefined;
    const existingCourseEnrollmentRows = (updatedFaction.enrollments || []).filter(row =>
      row.characterId === character.characterId);
    if (existingCourseEnrollmentRows.length > 1) {
      throw new Error('组织课程 Enrollment 存在重复记录，拒绝以成员申请覆盖年度学习预算。');
    }
    const courseEnrollmentForAdmission = existingCourseEnrollmentRows[0] || {
      characterId: character.characterId!,
      joinedAtHours: now,
      annualStudyYear: Math.floor(now / (365 * 24)),
      annualStudyTierUsed: 0,
    };

    const changed = replaceFaction(countries, factionId, faction => ({
      ...faction,
      applications: [...(faction.applications || []).filter(row => row.characterId !== character.characterId), application],
      memberCharacterIds: latestAdmission.ok
        ? [...new Set([...(faction.memberCharacterIds || []), character.characterId!])]
        : (faction.memberCharacterIds || []),
      members: latestAdmission.ok
        ? [...new Set([...(faction.members || []), character.name])]
        : (faction.members || []),
      // This remains a course-accounting record, not the B-layer membership record.
      // Existing annual study limits and every course/technique learning gate remain intact.
      enrollments: latestAdmission.ok
        ? [...(faction.enrollments || []).filter(row => row.characterId !== character.characterId),
          courseEnrollmentForAdmission]
        : (faction.enrollments || []),
      ...(newMembershipRecord ? {
        membershipRecords: [...(faction.membershipRecords || []), newMembershipRecord],
      } : {}),
      assets: (() => {
        const currencyAfter = factionBalance + latestAdmission.applicationFee;
        const base = { ...(faction.assets || {}), currency: currencyAfter };
        return latestAdmission.applicationFee > 0 ? appendEconomyLedger(base, [{
          id: `${transferId}:faction`,
          kind: 'application_fee',
          occurredAtHours: now,
          amount: latestAdmission.applicationFee,
          currencyBefore: factionBalance,
          currencyAfter,
          description: `收取角色 ${character.characterId} 的组织申请费`,
          referenceId: transferId,
          counterpartyCharacterId: character.characterId,
          counterpartyFactionId: factionId,
        }]) : base;
      })(),
    }));
    if (!changed) throw new Error('组织在申请提交时丢失。');
    await useWorldStore.getState()._internal_setCountries(countries);

    const committedFaction = findFactionIn(useWorldStore.getState().countries || [], factionId);
    if (!committedFaction) throw new Error('组织申请提交后无法权威回读目标组织。');
    const storedApplicationRows = (committedFaction.applications || []).filter(row =>
      row.characterId === character.characterId && row.appliedAtHours === now);
    if (storedApplicationRows.length !== 1 || storedApplicationRows[0].status !== application.status) {
      throw new Error('组织申请记录提交后的权威回读失败。');
    }
    if (latestAdmission.ok) {
      if (!(committedFaction.memberCharacterIds || []).includes(character.characterId!)
        || !(committedFaction.members || []).includes(character.name)) {
        throw new Error('组织申请通过但旧成员兼容投影未能完整写入。');
      }
      const enrollmentRows = (committedFaction.enrollments || []).filter(row =>
        row.characterId === character.characterId);
      if (enrollmentRows.length !== 1
        || JSON.stringify(enrollmentRows[0]) !== JSON.stringify(courseEnrollmentForAdmission)) {
        throw new Error('组织申请通过但课程 Enrollment 原始年度学习预算回读失败。');
      }
      if (newMembershipRecord) {
        if (latestMembershipMode.kind !== 'enabled') throw new Error('正式成员计划状态在提交后无法确认。');
        const membershipRows = (committedFaction.membershipRecords || []).filter(row =>
          row.membershipId === newMembershipRecord.membershipId
            && row.factionId === factionId && row.characterId === character.characterId);
        if (membershipRows.length !== 1
          || validateFactionMembershipRecord(membershipRows[0], latestMembershipMode.policy).length) {
          throw new Error('五级成员记录提交后的权威身份/等级回读失败。');
        }
      }
    } else if (newMembershipRecord) {
      throw new Error('被拒绝的组织申请不允许创建正式成员记录。');
    }

    if (latestAdmission.applicationFee > 0) {
      const liveCharacter = findCharacter(character.characterId!);
      const currencyAfter = liveCharacter.assets.currency - latestAdmission.applicationFee;
      const ledgerEntry = {
        id: `${transferId}:character`,
        kind: 'application_fee' as const,
        occurredAtHours: now,
        amount: -latestAdmission.applicationFee,
        currencyBefore: liveCharacter.assets.currency,
        currencyAfter,
        description: `支付组织 ${factionId} 申请费`,
        referenceId: transferId,
        counterpartyFactionId: factionId,
      };
      useCharacterStore.getState()._internal_updateCharacter(liveCharacter.characterId!, {
        assets: appendEconomyLedger({ ...liveCharacter.assets, currency: currencyAfter }, [ledgerEntry]),
      }, { origin: 'faction:application-fee', parameters: { factionId, fee: latestAdmission.applicationFee } });
      const debitedCharacter = findCharacter(character.characterId!);
      const debitedLedger = (debitedCharacter.assets as unknown as {
        economyLedger?: Array<{ id?: string; referenceId?: string; amount?: number }>;
      }).economyLedger || [];
      if (debitedCharacter.assets.currency !== currencyAfter
        || !debitedLedger.some(row =>
          row.id === ledgerEntry.id && row.referenceId === transferId && row.amount === -latestAdmission.applicationFee)) {
        throw new Error('组织申请费付款方账本提交后的权威回读失败。');
      }
    }
    const factionLedger = ((committedFaction.assets as unknown as {
      economyLedger?: Array<{ id?: string; referenceId?: string; amount?: number }>;
    } | undefined)?.economyLedger) || [];
    if (latestAdmission.applicationFee > 0
      && !factionLedger.some(row =>
        row.id === `${transferId}:faction` && row.referenceId === transferId
          && row.amount === latestAdmission.applicationFee)) {
      throw new Error('组织申请费收款方账本提交后的权威回读失败。');
    }
    return {
      accepted: latestAdmission.ok,
      reason: latestAdmission.reason,
      feePaid: latestAdmission.applicationFee,
      ...(newMembershipRecord ? {
        membershipId: newMembershipRecord.membershipId,
        membershipTier: newMembershipRecord.currentTier,
      } : {}),
    };
  });
}

function toFactionAbilityRecord(
  offer: FactionLearningOffer, existing: AbilityRecord | undefined,
  factionId: string, learnedAtHours: number, character: Character,
): AbilityRecord {
  const category = offer.category as AbilityCategory;
  if (existing && (existing.category !== category || existing.subCategory !== offer.subCategory)) {
    throw new Error('组织课程能力 ID 与角色现有能力分类不一致，拒绝覆盖。');
  }
  const technique = isTechniqueProgressionCategory(category);
  const context = technique ? buildTechniqueCapabilityContext(character) : undefined;
  const migratedLegacy = technique && existing && existing.progressionModelVersion !== 2
    ? migrateLegacyTechniqueForExplicitWrite({ ability: existing as TechniqueProgressionRecord, context: context! })
    : undefined;
  const existingPotentialTier = existing ? (existing.potentialTier ?? existing.tier) : 0;
  const upgrade = compareAbilityMastery(
    existing ? { tier: existingPotentialTier, potentialTier: existingPotentialTier, qualityTier: existing.qualityTier } : undefined,
    { tier: offer.tier, potentialTier: offer.tier, qualityTier: offer.qualityTier },
  ) > 0;
  const hasEffects = !!existing && Object.keys(existing.effectProfile || {}).length > 0;
  const source = createLearningSourceRecord({ kind: isFactionTechniqueOffer(offer) ? 'faction_technique' : 'faction_course', sourceId: offer.id,
    acquiredAtHours: learnedAtHours, organizationId: factionId });
  const runtimeTier = technique
    ? (existing?.progressionModelVersion === 2 ? existing.tier : migratedLegacy?.tier ?? 1)
    : (existing?.tier ?? offer.tier);
  const potentialTier = technique
    ? Math.max(offer.tier, migratedLegacy?.potentialTier ?? existingPotentialTier)
    : undefined;
  const techniqueEffectSource = upgrade || !hasEffects ? offer.effectProfile || {} : existing!.effectProfile || {};
  const masteryRealm = technique
    ? (existing?.progressionModelVersion === 2 ? existing.masteryRealm ?? 1 : migratedLegacy?.masteryRealm ?? 1)
    : undefined;
  const capabilityContext = context;
  const effectRuntimeTier = technique && capabilityContext
    ? resolveTechniqueRuntimeState({
      category, tier: runtimeTier, potentialTier, progressionModelVersion: 2,
      proficiency: existing?.proficiency ?? 0, masteryRealm,
    }, capabilityContext).effectiveRuntimeTier
    : runtimeTier;
  const generatedEffects = technique
    ? createTechniqueEffectProfile({
      category, subCategory: offer.subCategory, tier: effectRuntimeTier,
      qualityTier: Math.max(existing?.qualityTier || 0, offer.qualityTier),
      combatChannel: typeof techniqueEffectSource.combatChannel === 'string'
        ? techniqueEffectSource.combatChannel
        : (offer.category === 'spirit_technique' && offer.subCategory === '精神攻击' ? 'mental' : undefined),
      physicalRatio: typeof techniqueEffectSource.physicalRatio === 'number' ? techniqueEffectSource.physicalRatio : undefined,
      energyRatio: typeof techniqueEffectSource.energyRatio === 'number' ? techniqueEffectSource.energyRatio : undefined,
      techniqueEffectKind: typeof techniqueEffectSource.techniqueEffectKind === 'string'
        ? techniqueEffectSource.techniqueEffectKind as import('../domain/techniqueRules').TechniqueEffectKind : undefined,
      dualCultivation: offer.dualCultivation === true || existing?.dualCultivation === true,
    })
    : {};
  const effectProfile = technique
    ? { ...techniqueEffectSource, ...generatedEffects }
    : (upgrade || !hasEffects ? { ...generatedEffects, ...(offer.effectProfile || {}) } : existing!.effectProfile);
  return {
    id: offer.abilityId,
    name: upgrade || !existing ? assertWorldTextAllowed(offer.name, '课程能力名称') : existing.name,
    description: upgrade || !existing ? assertWorldTextAllowed(offer.description, '课程能力说明') : existing.description,
    type: category === 'life_profession' ? SkillType.LIFE : SkillType.CULTIVATION,
    tier: technique ? runtimeTier : Math.max(existing?.tier || 0, offer.tier),
    ...(technique ? {
      progressionModelVersion: 2 as const, potentialTier,
      masteryRealm,
      creditedUseCount: existing?.progressionModelVersion === 2 ? existing.creditedUseCount ?? existing.uses ?? 0 : migratedLegacy?.creditedUseCount ?? 0,
    } : {}),
    subTier: existing?.subTier || 1,
    currentEP: existing?.currentEP || 0,
    category,
    subCategory: offer.subCategory,
    qualityTier: Math.max(existing?.qualityTier || 0, offer.qualityTier),
    proficiency: existing?.proficiency || 0,
    source: existing?.source || (isFactionTechniqueOffer(offer) ? '势力传承' : '势力课程'),
    sourceBookIds: existing?.sourceBookIds || [],
    learningSources: appendLearningSource(existing?.learningSources, source),
    learnedAtHours: existing?.learnedAtHours ?? learnedAtHours,
    lastUsedAtHours: existing?.lastUsedAtHours,
    cooldownHours: upgrade || !existing ? offer.cooldownHours ?? 0 : existing!.cooldownHours,
    resourceCost: upgrade || !existing ? offer.resourceCost ?? 1 : existing!.resourceCost,
    slotIndex: existing?.slotIndex ?? null,
    uses: existing?.uses || 0,
    requiresCultivation: upgrade || !existing ? (!!ABILITY_CATEGORY_CATALOG.find(row => row.id === category)?.requiresCultivation || offer.requiresCultivation) : existing!.requiresCultivation,
    prerequisiteAbilityIds: upgrade || !existing ? offer.prerequisiteAbilityIds || [] : existing!.prerequisiteAbilityIds,
    effectProfile,
    sourceFactionId: existing?.sourceFactionId || factionId,
    taughtByCharacterId: existing?.taughtByCharacterId,
    damageMode: upgrade ? offer.damageMode ?? existing?.damageMode : existing?.damageMode ?? offer.damageMode,
    elementalAffinity: upgrade ? offer.elementalAffinity ?? existing?.elementalAffinity ?? [] : existing?.elementalAffinity ?? offer.elementalAffinity ?? [],
    minimumAptitudeTier: upgrade ? offer.minimumAptitudeTier ?? existing?.minimumAptitudeTier ?? 1 : existing?.minimumAptitudeTier ?? offer.minimumAptitudeTier ?? 1,
    minimumCultivationTier: upgrade ? offer.minimumCultivationTier ?? existing?.minimumCultivationTier : existing?.minimumCultivationTier ?? offer.minimumCultivationTier,
    requiredProfessionCategory: upgrade ? offer.requiredProfessionCategory ?? existing?.requiredProfessionCategory : existing?.requiredProfessionCategory ?? offer.requiredProfessionCategory,
    minimumProfessionTier: upgrade ? offer.minimumProfessionTier ?? existing?.minimumProfessionTier : existing?.minimumProfessionTier ?? offer.minimumProfessionTier,
    minimumEnlightenmentTier: upgrade ? offer.minimumEnlightenmentTier ?? existing?.minimumEnlightenmentTier : existing?.minimumEnlightenmentTier ?? offer.minimumEnlightenmentTier,
    ...(technique ? {
      definitionId: offer.definitionId ?? existing?.definitionId,
      definitionVersion: offer.definitionVersion ?? existing?.definitionVersion,
      ...resolveTechniqueDefinitionMetadata({
      category, subCategory: offer.subCategory, effectKind: techniqueEffectSource.techniqueEffectKind,
      templateId: offer.templateId, templateVersion: offer.templateVersion,
      effectMode: offer.effectMode, effectScope: offer.effectScope,
      femaleOnly: offer.femaleOnly, dualCultivation: offer.dualCultivation, femaleNpcOnly: offer.femaleNpcOnly,
      }),
      techniqueModeOrigin: 'explicit-template' as const,
    } : {}),
  };
}

export async function studyFactionOffer(characterIdentifier: string, factionId: string, offerId: string): Promise<AbilityRecord> {
  const initialCharacter = findCharacter(characterIdentifier);
  const initialCountries = cloneCountries();
  const initialFaction = findFactionIn(initialCountries, factionId);
  if (!initialFaction) throw new Error('找不到课程所属组织。');
  const initialOffer = [...(initialFaction.learningOffers || []), ...((initialFaction as any).techniqueOffers || [])].find(offer => offer.id === offerId);
  if (!initialOffer) throw new Error('该组织没有这门课程。');
  assertCanonicalFactionOfferReference(initialOffer);
  const initialSkills = normalizeAbilityList(initialCharacter.skills as unknown[], useGameStore.getState().gameTimeInHours);
  const initialExisting = initialSkills.find(skill => skill.id === initialOffer.abilityId);
  const initialEnrollment = (initialFaction.enrollments || []).find(row => row.characterId === initialCharacter.characterId);
  const gameTime = useGameStore.getState().gameTimeInHours;
  const year = Math.floor(gameTime / (365 * 24));
  const usedTier = initialEnrollment?.annualStudyYear === year ? initialEnrollment.annualStudyTierUsed : 0;
  const plan = resolveFactionStudy({ character: initialCharacter, faction: initialFaction, offer: initialOffer,
    currentYear: year, currentYearUsedTier: usedTier, existing: initialExisting,
    isNpc: initialCharacter.characterId !== useCharacterStore.getState().protagonistId });
  if (!plan.ok) throw new Error(plan.reason);
  const sourceKind = isFactionTechniqueOffer(initialOffer) ? 'faction_technique' : 'faction_course';
  if (initialExisting?.learningSources?.some(source => source.kind === sourceKind && source.sourceId === initialOffer.id && source.organizationId === factionId)) {
    throw new Error('该课程来源已记录，不能重复领取同一课程的学习收益。');
  }
  if (!Number.isSafeInteger(initialCharacter.assets.currency) || initialCharacter.assets.currency < initialOffer.tuition) throw new Error(`学费不足或资金数据无效：需要 ${initialOffer.tuition}，当前资金 ${initialCharacter.assets.currency}。`);

  const transferId = newEconomyEventId(`faction-course:${factionId}:${initialCharacter.characterId}:${offerId}`);
  return inWorldTransaction('组织课程', async () => {
    const studyTimeHours = plan.studyDays * 24;
    if (studyTimeHours > 0) {
      const actionHandler = await import('./actionHandler');
      await actionHandler.advanceTimeAndWorld(studyTimeHours);
      useGameStore.getState()._setLoading(false);
    }
    const character = findCharacter(initialCharacter.characterId!);
    if (character.lifeStatus === 'deceased') {
      throw new CommitWorldChangesAndFail('课程期间角色寿命到期：已结算经过的游戏时间与死亡状态，未扣学费，也未授予课程。');
    }
    const countries = cloneCountries();
    const faction = findFactionIn(countries, factionId);
    if (!faction) throw new Error('课程期间组织已不存在。');
    const offer = [...(faction.learningOffers || []), ...((faction as any).techniqueOffers || [])].find(entry => entry.id === offerId);
    if (!offer) throw new Error('课程内容在学习期间被移除。');
    if (JSON.stringify(offer) !== JSON.stringify(initialOffer)) throw new Error('课程学习期间课程条件或效果配置发生变化，请重新选择课程。');
    assertCanonicalFactionOfferReference(offer);
    const skills = normalizeAbilityList(character.skills as unknown[], useGameStore.getState().gameTimeInHours);
    const existing = skills.find(skill => skill.id === offer.abilityId);
    if (existing?.learningSources?.some(source => source.kind === sourceKind && source.sourceId === offer.id && source.organizationId === factionId)) {
      throw new Error('课程学习期间该课程来源已被记录，拒绝重复授予。');
    }
    const now = useGameStore.getState().gameTimeInHours;
    const currentYear = Math.floor(now / (365 * 24));
    const enrollment = (faction.enrollments || []).find(row => row.characterId === character.characterId);
    if (!enrollment) throw new Error('组织成员资格在学习期间已失效。');
    const latestUsedTier = enrollment.annualStudyYear === currentYear ? enrollment.annualStudyTierUsed : 0;
    const latestPlan = resolveFactionStudy({
      character, faction, offer, currentYear, currentYearUsedTier: latestUsedTier, existing,
      isNpc: character.characterId !== useCharacterStore.getState().protagonistId,
    });
    if (!latestPlan.ok) throw new Error(latestPlan.reason);
    if (!Number.isSafeInteger(character.assets.currency) || character.assets.currency < offer.tuition) throw new Error('学习期间资金不足，学费无法扣除。');
    const factionBalance = requireWalletBalance(faction.assets?.currency ?? 0, '课程组织');
    if (!Number.isSafeInteger(factionBalance + offer.tuition)) throw new Error('课程学费入账后超出组织资金安全整数范围。');
    const learned = toFactionAbilityRecord(offer, existing, factionId, now, character);
    const skillsAfter = existing
      ? skills.map(skill => skill.id === learned.id ? learned : skill)
      : [...skills, learned];
    const characterCurrencyAfter = character.assets.currency - offer.tuition;
    const characterLedger = { id: `${transferId}:character`, kind: 'tuition' as const, occurredAtHours: now,
      amount: -offer.tuition, currencyBefore: character.assets.currency, currencyAfter: characterCurrencyAfter,
      description: `支付组织 ${factionId} 课程学费`, referenceId: transferId, counterpartyFactionId: factionId };
    const membershipMode = resolveFactionMembershipApplicationMode(faction.membershipPolicy);
    const membershipContribution = membershipMode.kind === 'enabled'
      ? applyFactionMembershipCoursePurchase({
        factionId,
        characterId: character.characterId!,
        offerId: offer.id,
        sourceReferenceId: transferId,
        tuition: offer.tuition,
        occurredAtHours: now,
        membershipRecords: faction.membershipRecords,
        policy: membershipMode.policy,
      })
      : undefined;
    useCharacterStore.getState()._internal_updateCharacter(character.characterId!, {
      skills: skillsAfter,
      assets: offer.tuition > 0 ? appendEconomyLedger({ ...character.assets, currency: characterCurrencyAfter }, [characterLedger])
        : { ...character.assets, currency: characterCurrencyAfter },
    }, { origin: 'faction:course-study', parameters: { factionId, offerId, tuition: offer.tuition, studyDays: plan.studyDays, annualStudyTierUsed: latestPlan.annualStudyTierUsed } });
    const updated = replaceFaction(countries, factionId, current => ({
      ...current,
      assets: (() => {
        const currencyAfter = factionBalance + offer.tuition;
        const base = { ...(current.assets || {}), currency: currencyAfter };
        return offer.tuition > 0 ? appendEconomyLedger(base, [{
          id: `${transferId}:faction`, kind: 'tuition' as const, occurredAtHours: now,
          amount: offer.tuition, currencyBefore: factionBalance, currencyAfter,
          description: `收取角色 ${character.characterId} 的课程学费`, referenceId: transferId,
          counterpartyCharacterId: character.characterId, counterpartyFactionId: factionId,
        }]) : base;
      })(),
      enrollments: (current.enrollments || []).map(row => row.characterId === character.characterId
        ? { ...row, annualStudyYear: currentYear, annualStudyTierUsed: latestPlan.annualStudyTierUsed }
        : row),
      ...(membershipContribution?.changed ? { membershipRecords: membershipContribution.membershipRecords } : {}),
    }));
    if (!updated) throw new Error('组织课程结算时无法更新成员学分记录。');
    await useWorldStore.getState()._internal_setCountries(countries);
    if (membershipContribution?.changed) {
      const committedFaction = findFactionIn(useWorldStore.getState().countries || [], factionId);
      const committedMembershipRows = (committedFaction?.membershipRecords || []).filter(row =>
        row.membershipId === membershipContribution.updatedRecord.membershipId);
      if (committedMembershipRows.length !== 1
        || JSON.stringify(committedMembershipRows[0]) !== JSON.stringify(membershipContribution.updatedRecord)) {
        throw new Error('组织课程学费对应的正式成员累计消费凭证权威回读失败。');
      }
    }
    return learned;
  });
}

export function findFactionLearningOffers(faction: Faction): FactionLearningOffer[] {
  return [...(faction.learningOffers || []), ...((faction as any).techniqueOffers || [])].filter(offer => !!offer && typeof offer.id === 'string');
}
