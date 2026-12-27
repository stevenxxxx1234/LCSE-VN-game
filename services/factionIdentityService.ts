import { MAX_PROGRESSION_TIER, MIN_PROGRESSION_TIER } from '../domain/numericRulePack';
import type { Character, Country, Faction } from '../types';
import type { FactionAdmissionPolicy, FactionLearningOffer } from '../domain/v213ModelExtensions';
import type { FactionRoleKind, FactionRoleAssignment } from '../domain/factionIdentityRules';
import { normalizeLegacyFactionLeadership, assignFactionRole, clearFactionRole, deriveFactionRoster } from '../domain/factionIdentityRules';
import { validateFactionAdmissionPolicy, validateFactionLearningOffer, validateFactionProgramCatalogs } from '../domain/factionAcademyRules';
import { validateFactionJobOpening } from '../domain/professionRules';
import { inspectProfessionJobProfileVacancyBindingV1, validateProfessionJobProfileVacancyBindingV1 } from '../domain/professionJobProfileVacancyBinding';
import { fingerprintProfessionJobOpeningSnapshotV1 } from '../domain/professionJobProfileLibrary';
import { resolveFactionLibrarySourceOffer } from '../domain/factionLibraryRules';
import type { FactionJobOpening } from '../domain/v215ModelExtensions';
import type { FactionMembershipPolicy } from '../domain/factionMembershipRules';
import { validateFactionMembershipPolicy } from '../domain/factionMembershipRules';
import type { FactionPositionPolicy, FactionPositionRoleKind } from '../domain/factionPositionRules';
import { validateFactionPositionPolicy } from '../domain/factionPositionRules';
import type { FactionOrganizationStructureV1 } from '../domain/factionOrganizationStructureRules';
import { findFactionOrganizationReferenceBlockers, validateFactionOrganizationReferenceClosure } from '../domain/factionOrganizationStructureRules';
import '../domain/v430ModelExtensions';
import '../domain/v427ModelExtensions';
import { prepareFactionMembershipDeparture } from '../domain/factionMembershipLifecycleRules';
import '../domain/v416ModelExtensions';
import { assertWorldTextAllowed } from '../domain/worldContentPolicy';
import { createEmptyProfessionQualificationIssuerRegistryStateV1, findProfessionQualificationIssuerFactionReferenceBlockers } from '../domain/professionQualificationIssuerRegistry';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useWorldStore } from '../stores/useWorldStore';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { forgeCharacter } from './genesisEngine';
import { moveFactionToLocation } from '../domain/factionOrganizationRules';
import { allWorldFactions, findWorldFactionLocations, removeWorldFaction } from '../domain/worldTerritory';

function locateFaction(countries: readonly Country[], factionId: string): { countryIndex: number; cityIndex: number; factionIndex: number; faction: Faction } {
  const hits: Array<{ countryIndex: number; cityIndex: number; factionIndex: number; faction: Faction }> = [];
  countries.forEach((country, countryIndex) => {
    (country.factions || []).forEach((faction, factionIndex) => { if (faction.id === factionId) hits.push({ countryIndex, cityIndex: -1, factionIndex, faction }); });
    (country.cities || []).forEach((city, cityIndex) => (city.factions || []).forEach((faction, factionIndex) => {
      if (faction.id === factionId) hits.push({ countryIndex, cityIndex, factionIndex, faction });
    }));
  });
  if (hits.length !== 1) throw new Error(hits.length ? `势力 ID ${factionId} 不唯一，已阻止编辑。` : '目标势力已不存在。');
  return hits[0];
}

function updateFactionInCountries(countries: Country[], factionId: string, updater: (faction: Faction) => Faction): Country[] {
  const located = locateFaction(countries, factionId);
  return countries.map((country, countryIndex) => {
    if (countryIndex !== located.countryIndex) return country;
    if (located.cityIndex < 0) return { ...country, factions: (country.factions || []).map((faction, index) => index === located.factionIndex ? updater(faction) : faction) };
    return { ...country, cities: country.cities.map((city, cityIndex) => cityIndex !== located.cityIndex ? city : {
      ...city, factions: city.factions.map((faction, index) => index === located.factionIndex ? updater(faction) : faction),
    }) };
  });
}

function stableCommandHash(value: unknown): string {
  const input = JSON.stringify(value) ?? 'null';
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** One organization mutation path: command/idempotency + cross-store turn snapshot + post-write verification. */
async function withOrganizationTransaction<T>(
  label: string, commandId: string, parameters: Record<string, unknown>, action: () => Promise<T>,
): Promise<T> {
  let result: T;
  let prepared = false;
  const committedResult = await executeAuthoritativeMutation<T>({
    mode: 'story', commandType: 'world.countries.set',
    actorId: useCharacterStore.getState().getProtagonist()?.characterId || 'system',
    targetId: null, commandId, origin: `faction-organization:${label}`, parameters,
    beforeExecute: async () => { result = await action(); prepared = true; },
    mutate: () => {
      if (!prepared) throw new Error(`${label}权威事务尚未准备完成，拒绝提交。`);
      return result!;
    },
  });
  return committedResult;
}

function findCharacter(characterId: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === characterId);
  if (matches.length !== 1) throw new Error(matches.length ? '角色 CharacterId 不唯一。' : '找不到指定角色。');
  return matches[0];
}

export interface FactionEditorUpdate {
  name: string;
  tier: number;
  description: string;
  ownerCharacterId: string | null;
  controllerCharacterId: string | null;
  learningOffers: FactionLearningOffer[];
  techniqueOffers: FactionLearningOffer[];
  jobOpenings: FactionJobOpening[];
  admissionPolicy: FactionAdmissionPolicy;
  /** Omitted preserves a legacy faction's current policy state; null explicitly removes it. */
  membershipPolicy?: FactionMembershipPolicy | null;
  /** Omitted preserves legacy position semantics; null explicitly removes only an unused policy. */
  positionPolicy?: FactionPositionPolicy | null;
  /** Omitted preserves legacy unknown structure; null removes only when no children/controllers still reference it. */
  organizationStructure?: FactionOrganizationStructureV1 | null;
}

/** Save faction profile, leadership, ownership/controller identity and techniques as one rollback unit. */
export async function saveFactionOrganization(input: { factionId: string; update: FactionEditorUpdate }): Promise<Faction> {
  const factionId = input.factionId?.trim();
  if (!factionId) throw new Error('势力 ID 不能为空。');
  const name = assertWorldTextAllowed(input.update.name.trim(), '势力名称');
  const description = assertWorldTextAllowed(input.update.description.trim(), '势力简介');
  if (!name) throw new Error('势力名称不能为空。');
  if (!Number.isInteger(input.update.tier) || input.update.tier < MIN_PROGRESSION_TIER || input.update.tier > MAX_PROGRESSION_TIER) throw new Error('势力等阶必须为 1 至 12 阶。');
  if (!Array.isArray(input.update.learningOffers) || input.update.learningOffers.length > 100) throw new Error('势力课程目录无效或数量超限。');
  if (!Array.isArray(input.update.techniqueOffers) || input.update.techniqueOffers.length > 100) throw new Error('势力功法传承目录无效或数量超限。');
  if (!Array.isArray(input.update.jobOpenings) || input.update.jobOpenings.length > 100) throw new Error('组织招聘岗位目录无效或数量超限。');
  const admissionPolicy: FactionAdmissionPolicy = { ...input.update.admissionPolicy };
  const admissionErrors = validateFactionAdmissionPolicy(admissionPolicy);
  if (admissionErrors.length) throw new Error(`势力准入条件设置无效：${admissionErrors.join('；')}`);
  const membershipPolicySpecified = Object.prototype.hasOwnProperty.call(input.update, 'membershipPolicy');
  const membershipPolicy = input.update.membershipPolicy;
  if (membershipPolicySpecified && membershipPolicy !== null && membershipPolicy !== undefined) {
    const membershipErrors = validateFactionMembershipPolicy(membershipPolicy);
    if (membershipErrors.length) {
      throw new Error(`五级成员计划设置无效：${membershipErrors.join('；')}`);
    }
  }
  const positionPolicySpecified = Object.prototype.hasOwnProperty.call(input.update, 'positionPolicy');
  const positionPolicy = input.update.positionPolicy;
  const organizationStructureSpecified = Object.prototype.hasOwnProperty.call(input.update, 'organizationStructure');
  const organizationStructure = input.update.organizationStructure;
  if (organizationStructureSpecified && organizationStructure !== null && organizationStructure !== undefined
    && (organizationStructure.schemaVersion !== 1
      || !Array.isArray(organizationStructure.controllerFactionIds)
      || !Array.isArray(organizationStructure.equityHoldings))) {
    throw new Error('组织总部/分支/子公司结构格式无效。');
  }
  if (positionPolicySpecified && positionPolicy !== null && positionPolicy !== undefined) {
    const positionErrors = validateFactionPositionPolicy(positionPolicy);
    if (positionErrors.length) {
      throw new Error(`五级运营职位策略设置无效：${positionErrors.join('；')}`);
    }
  }
  const learningOffers = input.update.learningOffers.map(offer => ({
    ...offer,
    name: assertWorldTextAllowed(offer.name.trim(), '势力功法名称'),
    description: assertWorldTextAllowed(offer.description.trim(), '势力功法说明'),
  }));
  const techniqueOffers = input.update.techniqueOffers.map(offer => ({ ...offer, name: assertWorldTextAllowed(offer.name.trim(), '势力功法名称'), description: assertWorldTextAllowed(offer.description.trim(), '势力功法说明') }));
  const catalogErrors = validateFactionProgramCatalogs(learningOffers, techniqueOffers);
  if (catalogErrors.length) throw new Error(catalogErrors.join('；'));
  const allOffers = [...learningOffers, ...techniqueOffers];
  const jobOpenings = input.update.jobOpenings.map(opening => ({ ...opening, source: 'manual' as const }));
  if (new Set(jobOpenings.map(opening => opening.id)).size !== jobOpenings.length) throw new Error('组织招聘岗位存在重复 ID。');
  const invalidJob = jobOpenings.find(opening => validateFactionJobOpening(opening).length > 0);
  if (invalidJob) throw new Error(`岗位「${invalidJob.title}」设置无效：${validateFactionJobOpening(invalidJob).join('；')}`);
  const worldSnapshot = useWorldStore.getState();
  for (const opening of jobOpenings) {
    const bindingErrors = validateProfessionJobProfileVacancyBindingV1({
      opening,
      professionJobProfileLibrary: worldSnapshot.professionJobProfileLibrary,
      professionDefinitionLibrary: worldSnapshot.professionDefinitionLibrary,
    });
    if (bindingErrors.length) {
      throw new Error(`岗位「${opening.title}」职业岗位标准引用冲突：${bindingErrors.join('；')}`);
    }
  }
  if (new Set(allOffers.map(offer => offer.id)).size !== allOffers.length) throw new Error('势力课程/功法目录存在重复 OfferId。');
  const invalidOffer = allOffers.find(offer => validateFactionLearningOffer(offer).length > 0);
  if (invalidOffer) throw new Error(`功法「${invalidOffer.name}」参数无效：${validateFactionLearningOffer(invalidOffer).join('；')}`);

  return withOrganizationTransaction('势力编辑', `faction-edit:${factionId}:${useGameStore.getState().worldVersion || 0}:${stableCommandHash(input.update)}`, { factionId, update: { name, tier: input.update.tier, description, ownerCharacterId: input.update.ownerCharacterId, controllerCharacterId: input.update.controllerCharacterId, learningOfferIds: learningOffers.map(row => row.id), techniqueOfferIds: techniqueOffers.map(row => row.id), jobOpeningIds: jobOpenings.map(row => row.id), admissionPolicy } }, async () => {
    const characters = useCharacterStore.getState().getAllCharacters();
    const roleCharacter = (id: string | null, label: string) => {
      if (id === null) return null;
      const character = findCharacter(id);
      if (character.lifeStatus === 'deceased') throw new Error(`已故角色不能担任${label}。`);
      return character;
    };
    const owner = roleCharacter(input.update.ownerCharacterId, '所有者');
    const controller = roleCharacter(input.update.controllerCharacterId, '掌控人');
    const currentCountries = useWorldStore.getState().countries;
    const currentFaction = locateFaction(currentCountries, factionId).faction;
    if (membershipPolicySpecified) {
      const activeRecords = (currentFaction.membershipRecords || []).filter(record =>
        record.status === 'active' || record.status === 'suspended');
      if (activeRecords.length > 0) {
        if (!membershipPolicy || !membershipPolicy.enabled) {
          throw new Error('组织仍有有效或暂停中的正式成员记录，不能关闭或移除五级成员计划；请先完成成员状态迁移。');
        }
        if (!currentFaction.membershipPolicy
          || membershipPolicy.programKind !== currentFaction.membershipPolicy.programKind) {
          throw new Error('组织仍有有效或暂停中的正式成员记录，不能直接更换成员计划类型；历史成员必须先完成显式迁移。');
        }
      }
    }
    if (positionPolicySpecified) {
      const currentPositionAssignments = (currentFaction.roleAssignments || []).filter(row =>
        row.roleKind !== 'member' && row.organizationPositionTier !== undefined);
      const currentPositionContracts = useCharacterStore.getState().getAllCharacters()
        .flatMap(character => character.professions || [])
        .filter(profession => profession.employerFactionId === factionId
          && profession.contractStatus !== 'terminated'
          && profession.organizationPositionTier !== undefined);
      if ((!positionPolicy || !positionPolicy.enabled)
        && (currentPositionAssignments.length || currentPositionContracts.length)) {
        throw new Error('组织仍有带五阶等级的有效任命/雇佣岗位，不能关闭或移除职位策略；请先完成显式迁移。');
      }
      if (positionPolicy?.enabled) {
        for (const row of currentPositionAssignments) {
          const baseline = positionPolicy.initialTierByRoleKind[row.roleKind as FactionPositionRoleKind];
          if (!baseline || (row.organizationPositionTier || 0) < baseline
            || (row.highestOrganizationPositionTier || 0) < (row.organizationPositionTier || 0)) {
            throw new Error(`现有职位「${row.title}」的五阶等级低于新策略起始等级或历史最高等级，拒绝隐式降级/迁移。`);
          }
        }
        // The same policy also governs current C-layer employment contracts,
        // not only manual roleAssignments. A policy edit must never silently
        // demote an already hired profession or erase its grade provenance.
        for (const profession of currentPositionContracts) {
          const roleKind = profession.organizationPositionRoleKind;
          const grade = profession.organizationPositionTier;
          const baseline = roleKind ? positionPolicy.initialTierByRoleKind[roleKind] : undefined;
          if (!roleKind || !baseline || !Number.isInteger(grade) || (grade || 0) < baseline
            || !Number.isInteger(profession.highestOrganizationPositionTier)
            || (profession.highestOrganizationPositionTier || 0) < (grade || 0)
            || profession.organizationPositionPolicyVersion !== 1) {
            throw new Error(`现有雇佣岗位「${profession.name}」的五阶等级与新策略不兼容，拒绝隐式降级/迁移。`);
          }
        }
        for (const opening of jobOpenings) {
          const roleKind = opening.organizationPositionRoleKind;
          const grade = opening.organizationPositionTier;
          if (!roleKind || !Number.isInteger(grade) || (grade || 0) < positionPolicy.initialTierByRoleKind[roleKind]) {
            throw new Error(`招聘岗位「${opening.title}」必须明确设置五阶运营职位类别与等级，且不低于该类别起始等级。`);
          }
        }
      }
    }
    const unresolvedLegacyOwner = typeof (currentFaction as any).owner === 'string' && (currentFaction as any).owner.trim() && !currentFaction.ownerCharacterId && !owner;
    const unresolvedLegacyController = typeof (currentFaction as any).controller === 'string' && (currentFaction as any).controller.trim() && !currentFaction.controllerCharacterId && !controller;
    const unresolvedLegacyLeaderAssignment = (currentFaction.roleAssignments || []).some(row => row.roleKind === 'leader') && !controller;
    if (unresolvedLegacyOwner || unresolvedLegacyController || unresolvedLegacyLeaderAssignment || (currentFaction.leader && !currentFaction.leaderCharacterId && !currentFaction.controllerCharacterId
      && !controller)) {
      throw new Error('旧版所有者/掌控人/领袖姓名无法唯一对应角色。请先在编辑器选择正确人物，再保存，避免丢失旧身份。');
    }
    const nextCountries = updateFactionInCountries(currentCountries, factionId, current => {
      const resolvedLibraryLinks = (current.libraryOffers || []).map(book => ({ book, offer: resolveFactionLibrarySourceOffer(book, allOffers) }));
      const orphanedBooks = resolvedLibraryLinks.filter(row => !row.offer);
      if (orphanedBooks.length) {
        throw new Error(`典籍「${orphanedBooks.map(row => row.book.name).join('、')}」无法唯一关联到当前课程/功法等阶。请先处理或重新关联典籍库存，拒绝猜测覆盖。`);
      }
      const libraryOffers = resolvedLibraryLinks.map(({ book, offer }) => ({ ...book, sourceOfferId: offer!.id,
        name: offer!.name, description: offer!.description, category: offer!.category,
        subCategory: offer!.subCategory, tier: offer!.tier, qualityTier: offer!.qualityTier }));
      let next: Faction = { ...current, name, tier: input.update.tier, description, admissionPolicy: { ...admissionPolicy }, learningOffers, techniqueOffers, jobOpenings, libraryOffers, owner: undefined, controller: undefined } as Faction;
      if (positionPolicySpecified) {
        if (!positionPolicy) delete (next as any).positionPolicy;
        else (next as any).positionPolicy = {
          ...positionPolicy,
          initialTierByRoleKind: { ...positionPolicy.initialTierByRoleKind },
          tiers: positionPolicy.tiers.map(row => ({ ...row, allOf: { ...row.allOf } })),
        };
      }
      if (organizationStructureSpecified) {
        if (!organizationStructure) delete (next as any).organizationStructure;
        else (next as any).organizationStructure = {
          ...organizationStructure,
          ...(organizationStructure.parentFactionId ? { parentFactionId: organizationStructure.parentFactionId } : {}),
          controllerFactionIds: [...organizationStructure.controllerFactionIds],
          equityHoldings: organizationStructure.equityHoldings.map(row => ({ ...row })),
        };
      }
      if (membershipPolicySpecified) {
        if (membershipPolicy === null || membershipPolicy === undefined) delete (next as any).membershipPolicy;
        else (next as any).membershipPolicy = {
          ...membershipPolicy,
          tiers: membershipPolicy.tiers.map(row => ({
            ...row,
            allOf: { ...row.allOf },
            anyOf: row.anyOf.map(group => ({ ...group })),
          })),
        };
      }
      // Legacy leader is migrated to controller; owner remains a separate property-rights role.
      const controllerToAssign = controller;
      next = normalizeLegacyFactionLeadership(next);
      next = clearFactionRole(next, 'leader');
      next = clearFactionRole(next, 'owner');
      next = clearFactionRole(next, 'controller');
      if (owner) next = assignFactionRole(next, owner, 'owner', '所有者', useGameStore.getState().gameTimeInHours, 'manual', { membershipEffect: 'preserve' });
      if (controllerToAssign) next = assignFactionRole(next, controllerToAssign, 'controller', '掌控人', useGameStore.getState().gameTimeInHours, 'manual', { membershipEffect: 'preserve' });
      return next;
    });
    if (organizationStructureSpecified) {
      const structureValidation = validateFactionOrganizationReferenceClosure(nextCountries, useCharacterStore.getState().getAllCharacters());
      if (!structureValidation.ok) {
        throw new Error(`组织层级、控制权与股权结构无效：${structureValidation.errors.join('；')}`);
      }
    }
    await useWorldStore.getState()._internal_setCountries(nextCountries);
    const committed = locateFaction(useWorldStore.getState().countries, factionId).faction;
    // Keep all ID-linked profession contracts and legacy asset mirrors readable
    // after a faction rename/edit. Do not use display-name matching here.
    const currentCharacters = useCharacterStore.getState().getAllCharacters();
    for (const character of currentCharacters) {
      const professions = (character.professions || []).map(profession =>
        profession.employerFactionId === factionId && profession.employerName !== committed.name
          ? { ...profession, employerName: committed.name } : profession);
      const ownedFactions = (character.assets?.ownedFactions || []).map(owned => owned.id === factionId ? {
        ...owned, name: committed.name, tier: committed.tier, description: committed.description,
        leader: '', members: [...(committed.members || [])],
        leaderCharacterId: undefined, ownerCharacterId: committed.ownerCharacterId,
        controllerCharacterId: committed.controllerCharacterId,
        roleAssignments: committed.roleAssignments ? committed.roleAssignments.map(row => ({ ...row })) : [],
      } as Faction : owned);
      const professionChanged = professions.some((row, index) => row !== character.professions?.[index]);
      const mirrorChanged = ownedFactions.some((row, index) => row !== character.assets?.ownedFactions?.[index]);
      if (!professionChanged && !mirrorChanged) continue;
      const targetId = character.characterId || (currentCharacters.filter(row => row.name.trim() === character.name.trim()).length === 1 ? character.name : null);
      if (!targetId) throw new Error(`角色「${character.name}」缺少唯一稳定身份，无法安全同步组织更名。`);
      useCharacterStore.getState()._internal_updateCharacter(targetId, {
        ...(professionChanged ? { professions } : {}),
        ...(mirrorChanged ? { assets: { ...character.assets, ownedFactions } } : {}),
      }, { origin: 'faction:sync-organization-identity', parameters: { factionId, organizationName: committed.name } });
    }
    if (committed.name !== name || committed.tier !== input.update.tier
      || (owner && committed.ownerCharacterId !== owner.characterId)
      || (controller && committed.controllerCharacterId !== controller.characterId)
      || committed.leaderCharacterId
      || (!owner && committed.ownerCharacterId)
      || (!controller && committed.controllerCharacterId)
      || JSON.stringify(committed.admissionPolicy || {}) !== JSON.stringify(admissionPolicy)
      || membershipPolicySpecified && JSON.stringify((committed as any).membershipPolicy ?? null)
        !== JSON.stringify(membershipPolicy ?? null)
      || positionPolicySpecified && JSON.stringify((committed as any).positionPolicy ?? null)
        !== JSON.stringify(positionPolicy ?? null)
      || organizationStructureSpecified && JSON.stringify((committed as any).organizationStructure ?? null)
        !== JSON.stringify(organizationStructure ?? null)) {
      throw new Error('势力编辑写入后的权威状态核验失败，已回滚。');
    }
    return committed;
  });
}

export async function assignExistingCharacterRole
(input: {
  factionId: string; characterId: string; roleKind: Exclude<FactionRoleKind, 'employee'>; title?: string;
}): Promise<FactionRoleAssignment> {
  const factionId = input.factionId?.trim();
  if (!factionId) throw new Error('FactionId 不能为空。');
  const roleKind = input.roleKind === 'leader' ? 'controller' : input.roleKind;
  const title = assertWorldTextAllowed((input.title || '').trim() || (roleKind === 'controller' ? '掌控人' : roleKind), '组织身份名称');
  return withOrganizationTransaction('组织身份分配', `faction-role:${factionId}:${input.characterId}:${roleKind}:${stableCommandHash(title)}:${useGameStore.getState().worldVersion || 0}`, { factionId, characterId: input.characterId, roleKind, title }, async () => {
    const character = findCharacter(input.characterId);
    if (character.lifeStatus === 'deceased') throw new Error('已故角色不能加入势力或担任组织职务。');
    const currentCountries = [...useWorldStore.getState().countries];
    const beforeFaction = locateFaction(currentCountries, factionId).faction;
    const wasMember = (beforeFaction.memberCharacterIds || []).includes(character.characterId!);
    const wasLegacyMemberName = (beforeFaction.members || []).includes(character.name);
    if (roleKind === 'member' && beforeFaction.membershipPolicy !== undefined) {
      throw new Error('该组织启用了独立五级成员计划，请通过正式成员申请建立 B 层会员记录；职位分配不能绕过会员资格审核。');
    }
    const nextCountries = updateFactionInCountries(currentCountries, factionId, faction =>
      assignFactionRole(faction, character, roleKind, title, useGameStore.getState().gameTimeInHours, 'manual', {
        membershipEffect: roleKind === 'member' ? 'add' : 'preserve',
      }));
    await useWorldStore.getState()._internal_setCountries(nextCountries);
    const committed = locateFaction(useWorldStore.getState().countries, factionId).faction;
    const assignment = (committed.roleAssignments || []).find(row => row.characterId === character.characterId && row.roleKind === roleKind);
    const isMemberAfter = (committed.memberCharacterIds || []).includes(character.characterId!);
    const hasLegacyMemberNameAfter = (committed.members || []).includes(character.name);
    if (!assignment || (roleKind === 'member' && !isMemberAfter)
      || (roleKind !== 'member' && (isMemberAfter !== wasMember || hasLegacyMemberNameAfter !== wasLegacyMemberName))) {
      throw new Error('组织职位写入改变了独立成员 ID/姓名状态或成员身份未能提交，已回滚。');
    }
    return assignment;
  });
}

/** Remove one explicit organization role without silently terminating a job contract. */
/**
 * Activate a Job Profile for one exact live faction vacancy.
 * The append-only profile history and the vacancy's version pin share the existing
 * organization transaction and are verified together by authoritative readback.
 */
export async function activateFactionJobProfileForVacancy(input: {
  factionId: string; openingId: string; profileId: string; expectedProfileVersion: number;
}): Promise<Faction> {
  const factionId = String(input.factionId || '').trim();
  const openingId = String(input.openingId || '').trim();
  const profileId = String(input.profileId || '').trim();
  const expectedVersion = input.expectedProfileVersion;
  if (!factionId || !openingId || !profileId || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
    throw new Error('岗位标准激活请求缺少有效的组织、招聘岗位或版本身份。');
  }

  const initialFaction = locateFaction(useWorldStore.getState().countries, factionId).faction;
  const initialMatches = (initialFaction.jobOpenings || []).filter(row => row.id === openingId);
  if (initialMatches.length !== 1) throw new Error('招聘岗位不存在或岗位 ID 不唯一。');
  const initialOpening = initialMatches[0];
  if (initialOpening.professionJobProfileId !== profileId
    || initialOpening.professionJobProfileVersion !== expectedVersion) {
    throw new Error('招聘岗位当前未绑定所请求的精确岗位标准版本。');
  }
  if (initialOpening.active !== true || !Number.isSafeInteger(initialOpening.openingsRemaining)
    || initialOpening.openingsRemaining <= 0) {
    throw new Error('只有仍在招聘且有剩余名额的岗位才能激活岗位标准。');
  }
  const initialWorld = useWorldStore.getState();
  const initialInspection = inspectProfessionJobProfileVacancyBindingV1({
    opening: initialOpening,
    professionJobProfileLibrary: initialWorld.professionJobProfileLibrary,
    professionDefinitionLibrary: initialWorld.professionDefinitionLibrary,
  });
  if (initialInspection.status !== 'RESOLVED' || initialInspection.gate !== 'BLOCKED'
    || initialInspection.reason !== 'JOB_PROFILE_NOT_ACTIVE'
    || !['draft', 'proposed'].includes(initialInspection.profileLifecycle || '')) {
    throw new Error('岗位标准当前不是可激活的 draft/proposed 精确版本；拒绝重复激活或覆盖未知/冲突状态。');
  }
  const fingerprint = fingerprintProfessionJobOpeningSnapshotV1(initialOpening);
  const initialWorldVersion = useGameStore.getState().worldVersion || 0;
  const commandId = `faction-job-profile-activate:${factionId}:${openingId}:${profileId}:${expectedVersion}:${fingerprint}:${initialWorldVersion}`;

  return withOrganizationTransaction('招聘岗位标准显式激活', commandId, {
    factionId, openingId, profileId, expectedProfileVersion: expectedVersion,
    openingSnapshotFingerprint: fingerprint,
  }, async () => {
    const liveCountries = [...useWorldStore.getState().countries];
    const liveFaction = locateFaction(liveCountries, factionId).faction;
    const liveMatches = (liveFaction.jobOpenings || []).filter(row => row.id === openingId);
    if (liveMatches.length !== 1) throw new Error('激活期间招聘岗位已消失或 ID 不唯一。');
    const liveOpening = liveMatches[0];
    if (fingerprintProfessionJobOpeningSnapshotV1(liveOpening) !== fingerprint
      || liveOpening.professionJobProfileId !== profileId
      || liveOpening.professionJobProfileVersion !== expectedVersion
      || liveOpening.active !== true || !Number.isSafeInteger(liveOpening.openingsRemaining)
      || liveOpening.openingsRemaining <= 0) {
      throw new Error('招聘岗位在激活前发生变化或已无剩余名额；请重新读取岗位后再操作。');
    }

    const liveWorld = useWorldStore.getState();
    const liveInspection = inspectProfessionJobProfileVacancyBindingV1({
      opening: liveOpening,
      professionJobProfileLibrary: liveWorld.professionJobProfileLibrary,
      professionDefinitionLibrary: liveWorld.professionDefinitionLibrary,
    });
    if (liveInspection.status !== 'RESOLVED' || liveInspection.gate !== 'BLOCKED'
      || liveInspection.reason !== 'JOB_PROFILE_NOT_ACTIVE'
      || !['draft', 'proposed'].includes(liveInspection.profileLifecycle || '')) {
      throw new Error('岗位标准的最新状态不再满足激活条件。');
    }

    const activatedLibrary = await useWorldStore.getState().activateProfessionJobProfileForVacancy({
      profileId, expectedVersion, factionId, openingId, opening: liveOpening,
      openingSnapshotFingerprint: fingerprint,
      activatedByCharacterId: useCharacterStore.getState().getProtagonist()?.characterId || 'system',
      activatedAtWorldHours: useGameStore.getState().gameTimeInHours || 0,
    });
    const activatedRows = activatedLibrary.records
      .filter(row => row.definition.id === profileId && row.changeKind === 'activate')
      .map(row => row.definition)
      .filter(row => row.lifecycle === 'active' && row.definitionVersion === expectedVersion + 1);
    if (activatedRows.length !== 1) throw new Error('岗位标准激活记录未产生唯一的下一版本，拒绝更新招聘岗位。');

    const nextCountries = updateFactionInCountries(liveCountries, factionId, current => ({
      ...current,
      jobOpenings: (current.jobOpenings || []).map(row => row.id === openingId
        ? { ...row, professionJobProfileVersion: expectedVersion + 1 }
        : row),
    }));
    await useWorldStore.getState()._internal_setCountries(nextCountries);

    const committedCountries = useWorldStore.getState().countries;
    const committedFaction = locateFaction(committedCountries, factionId).faction;
    const committedMatches = (committedFaction.jobOpenings || []).filter(row => row.id === openingId);
    if (committedMatches.length !== 1) throw new Error('岗位标准激活后招聘岗位回读缺失或不唯一。');
    const committedOpening = committedMatches[0];
    const { professionJobProfileVersion: ignoredBefore, ...beforeRest } = liveOpening;
    const { professionJobProfileVersion: ignoredAfter, ...afterRest } = committedOpening;
    void ignoredBefore; void ignoredAfter;
    if (committedOpening.professionJobProfileId !== profileId
      || committedOpening.professionJobProfileVersion !== expectedVersion + 1
      || JSON.stringify(beforeRest) !== JSON.stringify(afterRest)) {
      throw new Error('岗位标准激活回读不一致，或非版本字段发生意外改变。');
    }
    const committedWorld = useWorldStore.getState();
    const finalInspection = inspectProfessionJobProfileVacancyBindingV1({
      opening: committedOpening,
      professionJobProfileLibrary: committedWorld.professionJobProfileLibrary,
      professionDefinitionLibrary: committedWorld.professionDefinitionLibrary,
    });
    if (finalInspection.status !== 'RESOLVED' || finalInspection.gate !== 'SATISFIED'
      || finalInspection.profileLifecycle !== 'active'
      || finalInspection.profileId !== profileId
      || finalInspection.profileVersion !== expectedVersion + 1) {
      throw new Error('岗位标准激活后未通过精确招聘岗位版本回读验证。');
    }
    return committedFaction;
  });
}

export async function removeFactionRoleAssignment(input: {
  factionId: string; characterId: string; roleKind: Exclude<FactionRoleKind, 'employee'>;
}): Promise<void> {
  if (!input.factionId?.trim() || !input.characterId?.trim()) throw new Error('FactionId 与 CharacterId 不能为空。');
  const roleKind = input.roleKind === 'leader' ? 'controller' : input.roleKind;
  return withOrganizationTransaction('组织身份移除', `faction-role-remove:${input.factionId}:${input.characterId}:${roleKind}:${useGameStore.getState().worldVersion || 0}`, {
    factionId: input.factionId, characterId: input.characterId, roleKind,
  }, async () => {
    const character = findCharacter(input.characterId);
    const currentFaction = locateFaction(useWorldStore.getState().countries, input.factionId).faction;
    if (roleKind === 'owner' || roleKind === 'controller') {
      const fieldId = roleKind === 'owner' ? currentFaction.ownerCharacterId : currentFaction.controllerCharacterId;
      const assignedIds = (currentFaction.roleAssignments || []).filter(row => row.roleKind === roleKind).map(row => row.characterId);
      if ((fieldId && fieldId !== character.characterId)
        || (!fieldId && assignedIds.some(id => id !== character.characterId))
        || (!fieldId && !assignedIds.includes(character.characterId!))) {
        throw new Error('该角色不是当前登记的对应职务人，拒绝移除其他人的身份。');
      }
    }

    const now = useGameStore.getState().gameTimeInHours;
    const membershipProgramConfigured = currentFaction.membershipPolicy !== undefined;
    const departure = roleKind === 'member'
      ? prepareFactionMembershipDeparture({
        factionId: input.factionId,
        characterId: character.characterId!,
        membershipRecords: currentFaction.membershipRecords,
        membershipPolicy: currentFaction.membershipPolicy,
        updatedAtHours: now,
      })
      : {};
    const priorEnrollments = currentFaction.enrollments || [];
    const nextCountries = updateFactionInCountries([...useWorldStore.getState().countries], input.factionId, faction => {
      let next = faction;
      if (roleKind === 'owner' || roleKind === 'controller') {
        next = clearFactionRole(next, roleKind);
      } else {
        next = { ...next, roleAssignments: (next.roleAssignments || []).filter(row =>
          !(row.characterId === character.characterId && row.roleKind === roleKind)) } as Faction;
      }
      if (roleKind === 'member') {
        const anotherMemberRole = (next.roleAssignments || []).some(row =>
          row.characterId === character.characterId && row.roleKind === 'member');
        const legacyEnrollmentKeepsMembership = !membershipProgramConfigured
          && (next.enrollments || []).some(row => row.characterId === character.characterId);
        if (!anotherMemberRole && !legacyEnrollmentKeepsMembership) {
          const sameNameCount = useCharacterStore.getState().getAllCharacters()
            .filter(row => row.name.trim() === character.name.trim()).length;
          next = { ...next,
            memberCharacterIds: (next.memberCharacterIds || []).filter(id => id !== character.characterId),
            members: sameNameCount > 1 ? (next.members || [])
              : (next.members || []).filter(name => name !== character.name),
          } as Faction;
        }
        if (departure.membershipRecords !== undefined) {
          next = { ...next, membershipRecords: departure.membershipRecords } as Faction;
        }
      }
      return next;
    });
    await useWorldStore.getState()._internal_setCountries(nextCountries);
    const committed = locateFaction(useWorldStore.getState().countries, input.factionId).faction;
    if (roleKind === 'member') {
      const stillHasMemberRole = (committed.roleAssignments || []).some(row =>
        row.characterId === character.characterId && row.roleKind === 'member');
      const legacyEnrollmentKeepsMembership = !membershipProgramConfigured
        && (committed.enrollments || []).some(row => row.characterId === character.characterId);
      if (!stillHasMemberRole && !legacyEnrollmentKeepsMembership) {
        const sameNameCount = useCharacterStore.getState().getAllCharacters()
          .filter(row => row.name.trim() === character.name.trim()).length;
        if ((committed.memberCharacterIds || []).includes(character.characterId!)
          || sameNameCount === 1 && (committed.members || []).includes(character.name)) {
          throw new Error('成员身份移除后仍残留成员 ID/姓名投影，已回滚。');
        }
      }
      if (membershipProgramConfigured
        && JSON.stringify(committed.enrollments || []) !== JSON.stringify(priorEnrollments)) {
        throw new Error('移除正式成员身份不得改变独立课程 Enrollment，已回滚。');
      }
      if (departure.terminatedMembershipId) {
        const matches = (committed.membershipRecords || []).filter(row =>
          row.membershipId === departure.terminatedMembershipId && row.characterId === character.characterId
            && row.status === 'terminated' && row.updatedAtHours === now);
        if (matches.length !== 1) throw new Error('移除成员职位后的五级会员终止历史回读失败，已回滚。');
      }
    }
    if (roleKind === 'owner' && committed.ownerCharacterId === character.characterId) throw new Error('所有者身份未能移除，已回滚。');
    if (roleKind === 'controller' && committed.controllerCharacterId === character.characterId) throw new Error('掌控人身份未能移除，已回滚。');
    if (roleKind !== 'owner' && roleKind !== 'controller'
      && (committed.roleAssignments || []).some(row => row.characterId === character.characterId && row.roleKind === roleKind)) {
      throw new Error('组织身份未能移除，已回滚。');
    }
  });
}

export async function leaveFactionMembership(input: { factionId: string; characterId: string }): Promise<void> {
  const factionId = input.factionId?.trim();
  const characterId = input.characterId?.trim();
  if (!factionId || !characterId) throw new Error('FactionId 与 CharacterId 不能为空。');
  return withOrganizationTransaction('成员主动退出', `faction-leave:${factionId}:${characterId}:${useGameStore.getState().worldVersion || 0}`, { factionId, characterId }, async () => {
    const character = findCharacter(characterId);
    const faction = locateFaction(useWorldStore.getState().countries, factionId).faction;
    const assignments = (faction.roleAssignments || []).filter(row => row.characterId === characterId);
    if (faction.ownerCharacterId === characterId || faction.controllerCharacterId === characterId
      || assignments.some(row => row.roleKind === 'owner' || row.roleKind === 'controller' || row.roleKind === 'leader')) {
      throw new Error('该角色仍担任势力所有者或掌控人。请先变更对应控制权，再退出正式成员身份。');
    }

    const now = useGameStore.getState().gameTimeInHours;
    const departure = prepareFactionMembershipDeparture({
      factionId,
      characterId,
      membershipRecords: faction.membershipRecords,
      membershipPolicy: faction.membershipPolicy,
      updatedAtHours: now,
    });
    const hasLegacyEnrollmentMembership = faction.membershipPolicy === undefined
      && (faction.enrollments || []).some(row => row.characterId === characterId);
    const duplicateName = useCharacterStore.getState().getAllCharacters()
      .filter(row => row.name.trim() === character.name.trim()).length > 1;
    const isMember = (faction.memberCharacterIds || []).includes(characterId)
      || assignments.some(row => row.roleKind === 'member')
      || !!departure.terminatedMembershipId
      || hasLegacyEnrollmentMembership
      || (!duplicateName && (faction.members || []).includes(character.name));
    if (!isMember) throw new Error('该角色当前没有可退出的正式成员关系。');

    const membershipProgramConfigured = faction.membershipPolicy !== undefined;
    const priorEnrollments = faction.enrollments || [];
    const nextCountries = updateFactionInCountries([...useWorldStore.getState().countries], factionId, current => ({
      ...current,
      memberCharacterIds: (current.memberCharacterIds || []).filter(id => id !== characterId),
      roleAssignments: (current.roleAssignments || []).filter(row =>
        !(row.characterId === characterId && row.roleKind === 'member')),
      members: duplicateName ? (current.members || [])
        : (current.members || []).filter(name => name !== character.name),
      // Course Enrollment is a separate learning-budget account for V417/V418
      // membership programs. Only pre-policy saves retain the historical coupled exit.
      enrollments: membershipProgramConfigured ? (current.enrollments || [])
        : (current.enrollments || []).filter(row => row.characterId !== characterId),
      ...(departure.membershipRecords !== undefined
        ? { membershipRecords: departure.membershipRecords } : {}),
      applications: (current.applications || []).map(row =>
        row.characterId === characterId && row.status === 'approved'
          ? { ...row, status: 'withdrawn' as const, decidedAtHours: now, reason: '成员主动退出势力' }
          : row),
    } as Faction));
    await useWorldStore.getState()._internal_setCountries(nextCountries);

    const committed = locateFaction(useWorldStore.getState().countries, factionId).faction;
    if ((committed.memberCharacterIds || []).includes(characterId)
      || (committed.roleAssignments || []).some(row => row.characterId === characterId && row.roleKind === 'member')
      || (!duplicateName && (committed.members || []).includes(character.name))) {
      throw new Error('退出后的成员兼容投影核验失败，已回滚。');
    }
    if (membershipProgramConfigured) {
      if (JSON.stringify(committed.enrollments || []) !== JSON.stringify(priorEnrollments)) {
        throw new Error('退出成员身份不得改变独立课程 Enrollment 或年度学习预算，已回滚。');
      }
    } else if ((committed.enrollments || []).some(row => row.characterId === characterId)) {
      throw new Error('旧版成员退出后的课程 Enrollment 兼容清理失败，已回滚。');
    }
    const matchingRecords = (committed.membershipRecords || []).filter(row => row.characterId === characterId);
    if (matchingRecords.some(row => row.status === 'active' || row.status === 'suspended')) {
      throw new Error('退出后仍存在有效或暂停的五级成员记录，已回滚。');
    }
    if (departure.terminatedMembershipId) {
      const terminated = matchingRecords.filter(row =>
        row.membershipId === departure.terminatedMembershipId && row.status === 'terminated');
      if (terminated.length !== 1 || terminated[0].updatedAtHours !== now) {
        throw new Error('正式成员终止历史的权威回读失败，已回滚。');
      }
    }
    const nonMemberRolesBefore = assignments.filter(row => row.roleKind !== 'member');
    const nonMemberRolesAfter = (committed.roleAssignments || []).filter(row =>
      row.characterId === characterId && row.roleKind !== 'member');
    if (JSON.stringify(nonMemberRolesAfter) !== JSON.stringify(nonMemberRolesBefore)) {
      throw new Error('成员退出不得改变独立组织职位/任命，已回滚。');
    }
  });
}

export async function expelFactionMember(input: { factionId: string; characterId: string }): Promise<void> {
  const factionId = input.factionId?.trim();
  const characterId = input.characterId?.trim();
  if (!factionId || !characterId) throw new Error('FactionId 与 CharacterId 不能为空。');
  return withOrganizationTransaction('管理者逐出成员', `faction-expel:${factionId}:${characterId}:${useGameStore.getState().worldVersion || 0}`, { factionId, characterId }, async () => {
    const character = findCharacter(characterId);
    const faction = locateFaction(useWorldStore.getState().countries, factionId).faction;
    const assignments = (faction.roleAssignments || []).filter(row => row.characterId === characterId);
    if (faction.ownerCharacterId === characterId || faction.controllerCharacterId === characterId
      || assignments.some(row => row.roleKind === 'owner' || row.roleKind === 'controller' || row.roleKind === 'leader')) {
      throw new Error('受保护的所有者/掌控人不能直接逐出。请先变更势力控制权。');
    }

    const now = useGameStore.getState().gameTimeInHours;
    const departure = prepareFactionMembershipDeparture({
      factionId,
      characterId,
      membershipRecords: faction.membershipRecords,
      membershipPolicy: faction.membershipPolicy,
      updatedAtHours: now,
    });
    const nonMemberRoles = assignments.filter(row => row.roleKind !== 'member');
    const duplicateName = useCharacterStore.getState().getAllCharacters()
      .filter(row => row.name.trim() === character.name.trim()).length > 1;
    const isLegacyEnrollmentMember = faction.membershipPolicy === undefined
      && (faction.enrollments || []).some(row => row.characterId === characterId);
    const isMember = (faction.memberCharacterIds || []).includes(characterId)
      || assignments.some(row => row.roleKind === 'member')
      || !!departure.terminatedMembershipId
      || isLegacyEnrollmentMember
      || (!duplicateName && (faction.members || []).includes(character.name));
    if (!isMember) throw new Error('该角色只有雇佣合同/历史记录，没有当前正式成员关系，不能按成员逐出。');

    const membershipProgramConfigured = faction.membershipPolicy !== undefined;
    const priorEnrollments = faction.enrollments || [];
    const nextCountries = updateFactionInCountries([...useWorldStore.getState().countries], factionId, current => ({
      ...current,
      memberCharacterIds: (current.memberCharacterIds || []).filter(id => id !== characterId),
      roleAssignments: (current.roleAssignments || []).filter(row =>
        !(row.characterId === characterId && row.roleKind === 'member')),
      members: duplicateName ? (current.members || [])
        : (current.members || []).filter(name => name !== character.name),
      enrollments: membershipProgramConfigured ? (current.enrollments || [])
        : (current.enrollments || []).filter(row => row.characterId !== characterId),
      ...(departure.membershipRecords !== undefined
        ? { membershipRecords: departure.membershipRecords } : {}),
      applications: (current.applications || []).map(row =>
        row.characterId === characterId && row.status === 'approved'
          ? { ...row, status: 'withdrawn' as const, decidedAtHours: now, reason: '成员已被势力管理者逐出' }
          : row),
    } as Faction));
    await useWorldStore.getState()._internal_setCountries(nextCountries);

    const committed = locateFaction(useWorldStore.getState().countries, factionId).faction;
    if ((committed.memberCharacterIds || []).includes(characterId)
      || (committed.roleAssignments || []).some(row => row.characterId === characterId && row.roleKind === 'member')
      || (!duplicateName && (committed.members || []).includes(character.name))) {
      throw new Error('逐出后的成员兼容投影核验失败，已回滚。');
    }
    if (membershipProgramConfigured) {
      if (JSON.stringify(committed.enrollments || []) !== JSON.stringify(priorEnrollments)) {
        throw new Error('管理逐出正式成员不得改变独立课程 Enrollment 或年度学习预算，已回滚。');
      }
    } else if ((committed.enrollments || []).some(row => row.characterId === characterId)) {
      throw new Error('旧版成员逐出后的课程 Enrollment 兼容清理失败，已回滚。');
    }
    const matchingRecords = (committed.membershipRecords || []).filter(row => row.characterId === characterId);
    if (matchingRecords.some(row => row.status === 'active' || row.status === 'suspended')) {
      throw new Error('逐出后仍存在有效或暂停的五级成员记录，已回滚。');
    }
    if (departure.terminatedMembershipId) {
      const terminated = matchingRecords.filter(row =>
        row.membershipId === departure.terminatedMembershipId && row.status === 'terminated');
      if (terminated.length !== 1 || terminated[0].updatedAtHours !== now) {
        throw new Error('正式成员逐出终止历史的权威回读失败，已回滚。');
      }
    }
    const nonMemberRolesAfter = (committed.roleAssignments || []).filter(row =>
      row.characterId === characterId && row.roleKind !== 'member');
    if (JSON.stringify(nonMemberRolesAfter) !== JSON.stringify(nonMemberRoles)) {
      throw new Error('管理逐出不得改变独立组织职位/任命，已回滚。');
    }
  });
}

export async function generateFactionMember(input: {
  factionId: string; name: string; gender: string; roleKind: Exclude<FactionRoleKind, 'employee'>; roleTitle?: string; contextNote?: string;
}): Promise<Character> {
  const roleKind = input.roleKind === 'leader' ? 'controller' : input.roleKind;
  const name = assertWorldTextAllowed(input.name.trim(), '势力人物姓名');
  if (!name) throw new Error('人物姓名不能为空。');
  const currentCharacters = useCharacterStore.getState().getAllCharacters();
  if (currentCharacters.some(row => row.name.trim() === name)) throw new Error('已有同名角色。请使用不同姓名，避免人物身份与旧角色混淆。');
  const initialLocated = locateFaction(useWorldStore.getState().countries, input.factionId);
  const faction = initialLocated.faction;
  if (roleKind === 'member' && faction.membershipPolicy !== undefined) {
    throw new Error('该组织启用了独立五级成员计划，不能通过 AI 添加人物绕过正式成员申请；请先完成成员准入。');
  }
  const initialCountryName = useWorldStore.getState().countries[initialLocated.countryIndex].name;
  const initialCityName = useWorldStore.getState().countries[initialLocated.countryIndex].cities[initialLocated.cityIndex].name;
  const roleTitle = assertWorldTextAllowed((input.roleTitle || '').trim() || defaultRoleTitle(roleKind), '势力人物身份');
  const gender = input.gender === '女性' ? '女性' : input.gender === '男性' ? '男性' : '';
  if (!gender) throw new Error('请选择男性或女性。');

  return withOrganizationTransaction('势力人物生成', `faction-member-generate:${input.factionId}:${stableCommandHash({ name, gender, roleKind, roleTitle, contextNote: input.contextNote || '', worldVersion: useGameStore.getState().worldVersion || 0 })}`, { factionId: input.factionId, name, gender, roleKind, roleTitle }, async () => {
    const story = useGameStore.getState().storyHistory.map(row => row.story).join('\n\n');
    const context = [
      `当前世界剧情：${story}`,
      `所属势力：${faction.name}`,
      `势力类别：${faction.organizationType || 'general'}`,
      `势力等阶：${faction.tier}`,
      `势力简介：${faction.description || '暂无'}`,
      `人物组织身份：${roleTitle}`,
      `作者补充：${input.contextNote?.trim() || '无'}`,
    ].join('\n');
    const forged = await forgeCharacter(name, gender, {
      fullStory: context,
      existingNames: useCharacterStore.getState().getAllCharacters().map(row => row.name),
    });
    if (useCharacterStore.getState().getAllCharacters().some(row => row.name.trim() === name)) {
      throw new Error('人物生成期间出现同名身份，已拒绝创建。');
    }
    const latestCountries = useWorldStore.getState().countries;
    const latestLocated = locateFaction(latestCountries, input.factionId);
    const latestFaction = latestLocated.faction;
    if (latestFaction.name !== faction.name || latestFaction.tier !== faction.tier
      || latestFaction.organizationType !== faction.organizationType
      || latestCountries[latestLocated.countryIndex].name !== initialCountryName
      || latestCountries[latestLocated.countryIndex].cities[latestLocated.cityIndex].name !== initialCityName) {
      throw new Error('人物生成期间所属组织或总部地点发生变化，请刷新组织资料后重新生成。');
    }
    useCharacterStore.getState()._internal_addOrUpdateCharacter({
      ...forged, isFollowed: true, location: { countryName: initialCountryName, cityName: initialCityName },
    });
    const created = useCharacterStore.getState().getAllCharacters().find(row => row.name === name);
    if (!created?.characterId) throw new Error('人物实体创建后未取得稳定 CharacterId。');
    const currentCountries = useWorldStore.getState().countries;
    const nextCountries = updateFactionInCountries([...currentCountries], input.factionId, current =>
      assignFactionRole(current, created, roleKind, roleTitle, useGameStore.getState().gameTimeInHours, 'manual', {
        membershipEffect: roleKind === 'member' ? 'add' : 'preserve',
      }));
    await useWorldStore.getState()._internal_setCountries(nextCountries);
    const committed = locateFaction(useWorldStore.getState().countries, input.factionId).faction;
    if ((roleKind === 'member' && !(committed.memberCharacterIds || []).includes(created.characterId!))
      || (roleKind !== 'member' && (committed.memberCharacterIds || []).includes(created.characterId!))
      || !(committed.roleAssignments || []).some(row => row.characterId === created.characterId && row.roleKind === roleKind)) {
      throw new Error('新人物实体已创建，但组织成员/身份关系未能提交，已回滚整个操作。');
    }
    return findCharacter(created.characterId);
  });
}

function defaultRoleTitle(roleKind: FactionRoleKind): string {
  const labels: Record<FactionRoleKind, string> = {
    member: '成员', leader: '掌控人', owner: '所有者', controller: '掌控人', manager: '经理',
    supervisor: '主管', executive: '管理层', custom: '组织身份', employee: '雇员',
  };
  return labels[roleKind] || '成员';
}

/**
 * Promotes a legacy character-owned Faction snapshot into the canonical world
 * registry using its existing FactionId. Names are never used to merge records.
 * The legacy asset entry is deliberately retained as a same-ID ownership mirror
 * until the P5 equity/asset-trading migration is implemented.
 */
export async function registerOwnedFactionInWorld(input: { characterId: string; ownedFactionId: string; countryId?: string; cityId?: string }): Promise<Faction> {
  if (!input.characterId?.trim() || !input.ownedFactionId?.trim()) throw new Error('角色 ID 与组织 ID 不能为空。');
  return withOrganizationTransaction('旧版公司/势力登记', `faction-register:${input.ownedFactionId}:${input.characterId}:${useGameStore.getState().worldVersion || 0}`, { factionId: input.ownedFactionId, ownerCharacterId: input.characterId, countryId: input.countryId || null, cityId: input.cityId || null }, async () => {
    const character = findCharacter(input.characterId);
    if (character.lifeStatus === 'deceased') throw new Error('已故角色不能登记或管理组织。');
    const ownedMatches = (character.assets?.ownedFactions || []).filter(row => row.id === input.ownedFactionId);
    if (ownedMatches.length !== 1) throw new Error(ownedMatches.length ? '该角色资产中的组织 ID 重复，已阻止登记。' : '找不到该角色持有的旧版组织资产。');
    const owned = ownedMatches[0];
    const currentCountries = [...useWorldStore.getState().countries];
    const idHits = allWorldFactions(currentCountries).filter(row => row.id === owned.id);
    if (idHits.length > 1) throw new Error('世界势力名录中存在重复 FactionId，已阻止自动合并。');
    let nextCountries: Country[];
    if (idHits.length === 1) {
      nextCountries = updateFactionInCountries(currentCountries, owned.id, faction => {
        let next = assignFactionRole(faction, character, 'owner', '所有者', useGameStore.getState().gameTimeInHours, 'ownership', { membershipEffect: 'preserve' });
        if (faction.leader === character.name && !faction.leaderCharacterId) next = assignFactionRole(next, character, 'controller', '掌控人', useGameStore.getState().gameTimeInHours, 'manual', { membershipEffect: 'preserve' });
        return next;
      });
    } else {
      let countryIndex = -1;
      let cityIndex = -1;
      if (input.countryId || input.cityId) {
        if (!input.countryId) throw new Error('登记旧版组织时必须指定国家/地域 ID。');
        const countryMatches = currentCountries.map((country, index) => ({ country, index })).filter(row => row.country.id === input.countryId);
        if (countryMatches.length !== 1) throw new Error('所选国家 ID 不存在或不唯一。');
        countryIndex = countryMatches[0].index;
        if (input.cityId) {
          const cityMatches = (currentCountries[countryIndex].cities || []).map((city, index) => ({ city, index })).filter(row => row.city.id === input.cityId);
          if (cityMatches.length !== 1) throw new Error('所选城市 ID 不属于该国家，或城市 ID 不唯一。');
          cityIndex = cityMatches[0].index;
        } else cityIndex = -1;
      } else {
        const location = character.location;
        const countryHits = currentCountries.map((country, index) => ({ country, index }))
          .filter(row => row.country.name.trim() === String(location?.countryName || '').trim());
        if (countryHits.length !== 1) throw new Error('旧版公司没有唯一对应的国家/地域。请在人物组织身份卡中手动选择登记地点。');
        countryIndex = countryHits[0].index;
        const cityHits = (currentCountries[countryIndex].cities || []).map((city, index) => ({ city, index })).filter(row => row.city.name.trim() === String(location?.cityName || '').trim());
        if (cityHits.length === 1) cityIndex = cityHits[0].index;
        else if (!String(location?.cityName || '').trim()) cityIndex = -1;
        else throw new Error('旧版公司没有唯一对应的城市。请在人物组织身份卡中手动选择登记地点。');
      }
      const newFaction = {
        ...owned,
        id: owned.id,
        name: assertWorldTextAllowed(String(owned.name || '').trim(), '组织名称'),
        description: assertWorldTextAllowed(String(owned.description || ''), '组织简介'),
        leader: String(owned.leader || ''),
        members: Array.isArray(owned.members) ? [...owned.members] : [],
        assets: owned.assets || {},
        diplomacy: Array.isArray(owned.diplomacy) ? [...owned.diplomacy] : [],
      } as Faction;
      if (!newFaction.id || !newFaction.name) throw new Error('旧版组织缺少有效稳定 ID 或名称，已拒绝迁移。');
      const withOwner = assignFactionRole(newFaction, character, 'owner', '所有者', useGameStore.getState().gameTimeInHours, 'ownership', { membershipEffect: 'preserve' });
      const withLeadership = newFaction.leader === character.name
        ? assignFactionRole(withOwner, character, 'controller', '掌控人', useGameStore.getState().gameTimeInHours, 'manual', { membershipEffect: 'preserve' })
        : withOwner;
      nextCountries = currentCountries.map((country, index) => index !== countryIndex ? country : cityIndex < 0
        ? { ...country, factions: [...(country.factions || []), withLeadership] }
        : { ...country, cities: country.cities.map((city, nestedIndex) => nestedIndex !== cityIndex ? city : { ...city, factions: [...(city.factions || []), withLeadership] }) });
    }
    await useWorldStore.getState()._internal_setCountries(nextCountries);
    const committedHits = allWorldFactions(useWorldStore.getState().countries).filter(row => row.id === owned.id);
    if (committedHits.length !== 1 || committedHits[0].ownerCharacterId !== character.characterId) {
      throw new Error('组织登记后未通过唯一 ID/所有者核验，已回滚。');
    }
    return committedHits[0];
  });
}



/** Move an organization's registration location while preserving its stable FactionId and all domain references. */
export async function moveFactionOrganization(input: { factionId: string; countryId: string; cityId?: string }): Promise<Faction> {
  const factionId = input.factionId?.trim();
  const countryId = input.countryId?.trim();
  const cityId = String(input.cityId || '').trim();
  if (!factionId || !countryId) throw new Error('FactionId 与目标 CountryId 均不能为空。');
  return withOrganizationTransaction('势力登记地点迁移', `faction-move:${factionId}:${countryId}:${cityId}:${useGameStore.getState().worldVersion || 0}`, {
    factionId, destinationCountryId: countryId, destinationCityId: cityId,
  }, async () => {
    const currentCountries = [...useWorldStore.getState().countries];
    const plan = moveFactionToLocation(currentCountries, { factionId, countryId, cityId });
    if (plan.countries !== currentCountries) await useWorldStore.getState()._internal_setCountries(plan.countries);
    const committedHits = findWorldFactionLocations(useWorldStore.getState().countries, factionId).map(row => ({ faction: row.faction, countryId: row.country.id, cityId: row.city?.id || '' }));
    if (committedHits.length !== 1 || committedHits[0].countryId !== countryId || committedHits[0].cityId !== cityId) {
      throw new Error('势力迁移后未能按唯一 FactionId/目标位置回读确认，已回滚。');
    }
    return committedHits[0].faction;
  });
}

/** Delete an organization only when no identity, contract, hierarchy or funds refer to it. */
export async function deleteFactionOrganization(factionId: string): Promise<void> {
  if (!factionId?.trim()) throw new Error('FactionId 不能为空。');
  return withOrganizationTransaction('势力删除', `faction-delete:${factionId}:${useGameStore.getState().worldVersion || 0}`, { factionId }, async () => {
    const countries = [...useWorldStore.getState().countries];
    const located = locateFaction(countries, factionId);
    const characters = useCharacterStore.getState().getAllCharacters();
    const roster = deriveFactionRoster(located.faction, characters);
    if (roster.length) throw new Error(`该势力仍有 ${roster.length} 条成员、管理身份或雇佣关系。请先解除身份或终止合同，再删除势力。`);
    if ((located.faction.enrollments || []).length) {
      throw new Error(`该势力仍有 ${(located.faction.enrollments || []).length} 条正式入学/加入登记。请先通过现有身份管理流程解除，再删除势力。`);
    }
    const unresolvedEmploymentApplications = (located.faction.jobApplications || []).filter(row => row.status === 'pending' || row.status === 'accepted');
    if (unresolvedEmploymentApplications.length) {
      throw new Error(`该势力仍有 ${unresolvedEmploymentApplications.length} 条待处理或已接受的求职申请。请先完成申请处理，再删除势力。`);
    }
    const ownershipMirrors = characters.filter(character => (character.assets?.ownedFactions || []).some(row => row.id === factionId));
    if (ownershipMirrors.length) {
      throw new Error(`该势力仍被 ${ownershipMirrors.length} 个角色资产镜像引用。请先完成组织所有权/资产登记处理，再删除势力。`);
    }
    const referenceBlockers = findFactionOrganizationReferenceBlockers(countries, factionId);
    if (referenceBlockers.length) {
      const summary = referenceBlockers.map(row =>
        `${row.sourceFactionName || row.sourceFactionId}（${row.relationKind}）`,
      ).join('、');
      throw new Error(`其他组织仍引用该势力（${summary}），请先解除父级、控制权、股权或关系引用后再删除。`);
    }
    const issuerRegistry = useWorldStore.getState().professionQualificationIssuerRegistry === undefined
      ? createEmptyProfessionQualificationIssuerRegistryStateV1()
      : useWorldStore.getState().professionQualificationIssuerRegistry;
    const issuerBlockers = findProfessionQualificationIssuerFactionReferenceBlockers(issuerRegistry, factionId);
    if (issuerBlockers.length) {
      throw new Error('该势力仍是职业资格签发机构注册表中的历史主体（含已吊销记录），不能删除；请保留稳定 FactionId 以维护凭证签发来源。');
    }
    const currency = located.faction.assets?.currency;
    if (currency !== undefined && currency !== null && (!Number.isFinite(Number(currency)) || Number(currency) !== 0)) {
      throw new Error('该势力仍有资金余额或资金记录无效，不能直接删除；请先完成资金清算并核实余额。');
    }
    const next = removeWorldFaction(countries, factionId);
    await useWorldStore.getState()._internal_setCountries(next);
    const remaining = allWorldFactions(useWorldStore.getState().countries).filter(row => row.id === factionId);
    if (remaining.length) throw new Error('势力删除后仍能通过 FactionId 查询到记录，已回滚。');
  });
}
