import type {
  Character,
  CombatStats,
  Country,
  Faction,
  NpcScheduleBlock,
  PlayerAssets,
  Skill,
} from '../types';
import {
  FemaleBodyType,
  MaleBodyType,
} from '../types';
import {
  decrementMemberCohortForMaterialization,
  type CohortAptitude,
  type CohortCombatAttribute,
  type MemberCohortCharacterSnapshotV1,
  type MemberCohortIndividualizationProfileV1,
  type MemberCohortV1,
  validateMemberCohort,
  validateMemberCohortCharacterSnapshot,
} from '../domain/factionCohortRules';
import {
  restoreFactionMembershipRecordFromCohort,
  validateFactionMembershipPolicy,
} from '../domain/factionMembershipRules';
import { assignFactionRole } from '../domain/factionIdentityRules';
import { findWorldFactionLocations, mapWorldFactions } from '../domain/worldTerritory';
import { assertUniqueCharacterDisplayName } from '../domain/characterIdentityRules';
import { createCharacterId, isValidCharacterId } from '../domain/characterIdentity';
import { calculateAptitudeDerivedEP } from '../domain/aptitudeRules';
import { getEPForTier, generateTieredStatName, calculateLifespan } from './systemCalculator';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';
import { createEmptyEroticCard, useEroticStatusStore } from '../stores/useEroticStatusStore';
import '../domain/v213ModelExtensions';
import '../domain/v416ModelExtensions';
import '../domain/v217ModelExtensions';
import '../domain/v423ModelExtensions';
import '../domain/v441ModelExtensions';
import '../domain/v444ModelExtensions';
import { normalizeInventoryItems, validateUniqueItemOwnership } from '../domain/itemOwnership';
import { normalizeAbilityList } from '../domain/abilityCatalog';
import { normalizeTechniqueLoadout } from '../domain/techniqueRules';
import { assertWorldTextAllowed } from '../domain/worldContentPolicy';
import { validateTerritorialAffiliationWorldReferences } from '../domain/territorialAffiliationRules';

export interface MaterializeMemberCohortIndividualInput {
  factionId: string;
  cohortId: string;
  profileId: string;
  actorCharacterId: string;
  displayName: string;
  requestId: string;
  /** Explicit A-layer values supplied for this one-person conversion when the joint profile lacks them. */
  characterSnapshot?: MemberCohortCharacterSnapshotV1;
}

export interface MaterializeMemberCohortIndividualResult {
  characterId: string;
  membershipId: string;
  factionId: string;
  cohortId: string;
  remainingCohortCount: number;
  readbackWorldVersion: number;
}

/**
 * PRE-07 / V444: materialize exactly one count-one MemberCohort profile.
 *
 * This operation creates a new Character and restores only the B-layer
 * membership plus an explicitly snapshotted non-authority C-layer appointment.
 * It does not create citizenship/territorial affiliation, ownership,
 * authority, employment contracts, assets, or social relationships.
 *
 * The single outer command owns the cross-store rollback snapshot. Nested
 * CharacterStore and WorldStore commands join that same transaction.
 */
export async function materializeMemberCohortIndividual(
  input: MaterializeMemberCohortIndividualInput,
): Promise<MaterializeMemberCohortIndividualResult> {
  if (!input || !isValidCharacterId(input.actorCharacterId)
    || typeof input.requestId !== 'string' || !/^[A-Za-z0-9:._-]{8,120}$/.test(input.requestId)
    || typeof input.factionId !== 'string' || !input.factionId.trim()
    || typeof input.cohortId !== 'string' || !input.cohortId.trim()
    || typeof input.profileId !== 'string' || !input.profileId.trim()) {
    throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_INPUT_INVALID');
  }

  const currentWorldVersion = useGameStore.getState().worldVersion || 0;
  const worldHours = useGameStore.getState().gameTimeInHours || 0;
  const newCharacterId = createCharacterId();
  const commandId = `faction.cohort.member.materialize:${input.requestId}`;
  const eventId = `evt:faction-cohort-member-materialize:${input.requestId}`;

  return executeAuthoritativeMutation({
    mode: 'story',
    commandType: 'faction.cohort.member.materialize',
    actorId: input.actorCharacterId,
    targetId: null,
    commandId,
    eventId,
    expectedWorldVersion: currentWorldVersion,
    origin: 'faction-cohort:materialize-member-individual',
    parameters: {
      factionId: input.factionId,
      cohortId: input.cohortId,
      profileId: input.profileId,
      displayName: input.displayName,
      newCharacterId,
      characterSnapshot: input.characterSnapshot || null,
    },
    mutate: async () => {
      const world = useWorldStore.getState();
      const countries = world.countries || [];
      const locations = findWorldFactionLocations(countries, input.factionId);
      if (locations.length !== 1) throw new Error('FACTION_MEMBER_COHORT_HOST_FACTION_NOT_UNIQUE');
      const hostLocation = locations[0];
      const hostFaction = hostLocation.faction;
      const characters = useCharacterStore.getState().getAllCharacters();
      const actor = characters.find(row => row.characterId === input.actorCharacterId);
      if (!actor || actor.lifeStatus === 'deceased') {
        throw new Error('FACTION_MEMBER_COHORT_CONTROLLER_CHARACTER_NOT_LIVING');
      }
      if (hostFaction.controllerCharacterId !== input.actorCharacterId
        && hostFaction.ownerCharacterId !== input.actorCharacterId) {
        throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_OWNER_OR_CONTROLLER');
      }
      if (!hostFaction.membershipPolicy) throw new Error('FACTION_MEMBER_COHORT_MEMBERSHIP_POLICY_REQUIRED');
      const policyErrors = validateFactionMembershipPolicy(hostFaction.membershipPolicy);
      if (policyErrors.length || hostFaction.membershipPolicy.programKind === undefined) {
        throw new Error(`FACTION_MEMBER_COHORT_MEMBERSHIP_POLICY_INVALID:${policyErrors.join(';')}`);
      }
      const cohort = (hostFaction.memberCohorts || []).find(row => row.cohortId === input.cohortId);
      if (!cohort) throw new Error('FACTION_MEMBER_COHORT_NOT_FOUND');
      if (cohort.factionId !== hostFaction.id) throw new Error('FACTION_MEMBER_COHORT_HOST_FACTION_MISMATCH');
      const validation = validateMemberCohort(cohort, {
        hostFactionId: hostFaction.id,
        factionIds: new Set(findWorldFactionLocations(countries).map(row => row.faction.id)),
        membershipPolicy: hostFaction.membershipPolicy,
      });
      if (!validation.ok) throw new Error(`FACTION_MEMBER_COHORT_INVALID:${validation.errors.join(';')}`);
      const storedProfile = (cohort.individualizationProfiles || []).find(row => row.profileId === input.profileId);
      if (!storedProfile) throw new Error('FACTION_MEMBER_COHORT_INDIVIDUAL_PROFILE_NOT_FOUND');
      const profile: MemberCohortIndividualizationProfileV1 = {
        ...storedProfile,
        ...(input.characterSnapshot ? { characterSnapshot: structuredClone(input.characterSnapshot) } : {}),
      };
      if (!profile) throw new Error('FACTION_MEMBER_COHORT_INDIVIDUAL_PROFILE_NOT_FOUND');
      assertMaterializableMemberProfile(profile, cohort);
      const displayName = assertUniqueCharacterDisplayName(characters, input.displayName);
      if (!Number.isFinite(worldHours) || worldHours < cohort.updatedAtWorldHours) {
        throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_TIME_REGRESSION');
      }
      const organizationUnitFactionId = profile.organizationUnitFactionId
        || cohort.organizationUnitFactionId || cohort.factionId;
      const organizationUnitLocations = findWorldFactionLocations(countries, organizationUnitFactionId);
      if (organizationUnitLocations.length !== 1) {
        throw new Error('FACTION_MEMBER_COHORT_ORGANIZATION_UNIT_NOT_UNIQUE');
      }
      const character = buildMaterializedCharacter({
        characterId: newCharacterId,
        displayName,
        profile,
        worldHours,
        cultivationSystemMap: world.cultivationSystemMap,
      });
      const membershipSnapshot = profile.membershipSnapshot!;
      const membershipId = `membership:cohort:char-${newCharacterId.replace(/^char_/, '').replace(/[^A-Za-z0-9:-]/g, '-')}`;
      const membershipRecord = restoreFactionMembershipRecordFromCohort({
        membershipId,
        factionId: hostFaction.id,
        characterId: newCharacterId,
        programKind: cohort.programKind,
        status: profile.membershipStatus,
        currentTier: profile.membershipTier as 1 | 2 | 3 | 4 | 5,
        highestTierAttained: membershipSnapshot.highestTierAttained,
        joinedAtHours: profile.joinedAtHours,
        updatedAtHours: membershipSnapshot.updatedAtHours,
        contributionPoints: membershipSnapshot.contributionPoints,
        lifetimeSpend: membershipSnapshot.lifetimeSpend,
        serviceHours: membershipSnapshot.serviceHours,
        attendanceCount: membershipSnapshot.attendanceCount,
        qualificationEvidence: membershipSnapshot.qualificationEvidence,
        contributionReceipts: membershipSnapshot.contributionReceipts,
        policy: hostFaction.membershipPolicy,
      });

      // Sanitize/derive before the write and verify every value that is
      // represented by the cohort. The store repeats the same sanitizer at
      // the actual commit boundary; both projections must agree.
      const preview = useCharacterStore.getState().sanitizeAndCalculateStats(character, {});
      assertCharacterMatchesMemberProfile(preview, profile);
      const characterSnapshot = profile.characterSnapshot!;
      const inventoryNormalization = normalizeInventoryItems(characterSnapshot.inventoryItems);
      if (!inventoryNormalization.ok || inventoryNormalization.removedDuplicateIds.length > 0) {
        throw new Error(inventoryNormalization.error || 'FACTION_MEMBER_COHORT_INDIVIDUAL_INVENTORY_SNAPSHOT_INVALID');
      }
      const currentInventories = useCharacterInventoryStore.getState().inventories || {};
      const nextInventories = {
        ...currentInventories,
        [newCharacterId]: inventoryNormalization.items,
      };
      const ownershipCheck = validateUniqueItemOwnership(
        [],
        [...characters, preview],
        nextInventories,
        [],
      );
      if (!ownershipCheck.ok) {
        throw new Error(`FACTION_MEMBER_COHORT_INDIVIDUAL_INVENTORY_OWNERSHIP_CONFLICT:${ownershipCheck.error || 'unknown'}`);
      }
      if (hostFaction.membershipRecords?.some(row =>
        row.membershipId === membershipRecord.membershipId || row.characterId === newCharacterId)) {
        throw new Error('FACTION_MEMBER_COHORT_MEMBERSHIP_ID_COLLISION');
      }
      if ((hostFaction.enrollments || []).some(row => row.characterId === newCharacterId)) {
        throw new Error('FACTION_MEMBER_COHORT_COURSE_ENROLLMENT_ID_COLLISION');
      }
      const reduced = decrementMemberCohortForMaterialization({
        cohort,
        profileId: profile.profileId,
        factionIds: new Set(findWorldFactionLocations(countries).map(row => row.faction.id)),
        membershipPolicy: hostFaction.membershipPolicy,
        occurredAtWorldHours: worldHours,
        updatedByCharacterId: input.actorCharacterId,
        sourceEventId: eventId,
      });

      useCharacterStore.getState()._internal_addOrUpdateCharacter(preview);
      const profileCharacterReadback = useCharacterStore.getState().getAllCharacters()
        .filter(row => row.characterId === preview.characterId);
      if (profileCharacterReadback.length !== 1) {
        throw new Error('COHORT_CHARACTER_PROFILE_READBACK_MISMATCH');
      }
      assertCharacterMatchesMemberProfile(profileCharacterReadback[0], profile);

      useCharacterInventoryStore.setState({ inventories: nextInventories });
      const committedCharacter = useCharacterStore.getState().getAllCharacters()
        .find(row => row.characterId === newCharacterId);
      if (!committedCharacter) throw new Error('FACTION_MEMBER_COHORT_CHARACTER_CREATE_READBACK_MISSING');
      assertCharacterMatchesMemberProfile(committedCharacter, profile);

      if (profile.gender === '女性') {
        useEroticStatusStore.getState().upsertCard(createEmptyEroticCard(displayName, {
          appearance: '',
          personality: '',
          desireValue: 15,
        }));
      }

      const nextCountries = mapWorldFactions(countries, faction => {
        let next = faction;
        if (faction.id === hostFaction.id) {
          next = assignFactionRole(
            next,
            { characterId: newCharacterId, name: displayName },
            'member',
            '正式成员',
            profile.joinedAtHours,
            'migration',
          );
          next = {
            ...next,
            membershipRecords: [...(next.membershipRecords || []), membershipRecord],
            ...(profile.enrollmentSnapshot ? {
              enrollments: [
                ...(next.enrollments || []).filter(row => row.characterId !== newCharacterId),
                {
                  characterId: newCharacterId,
                  joinedAtHours: profile.joinedAtHours,
                  annualStudyYear: profile.enrollmentSnapshot.annualStudyYear,
                  annualStudyTierUsed: profile.enrollmentSnapshot.annualStudyTierUsed,
                },
              ],
            } : {}),
            memberCohorts: [
              ...(next.memberCohorts || []).filter(row => row.cohortId !== cohort.cohortId),
              ...(reduced.cohort ? [reduced.cohort] : []),
            ],
          };
        }
        if (profile.positionId && faction.id === organizationUnitFactionId) {
          const position = profile.positionSnapshot!;
          const roleKind = position.roleKind;
          next = assignFactionRole(
            next,
            { characterId: newCharacterId, name: displayName },
            roleKind,
            position.title,
            position.assignedAtHours,
            position.source || 'migration',
            { membershipEffect: 'preserve' },
          );
          next = preservePositionSnapshot(next, newCharacterId, position);
        }
        return next;
      });

      const afterLocations = findWorldFactionLocations(nextCountries, hostFaction.id);
      if (afterLocations.length !== 1) throw new Error('FACTION_MEMBER_COHORT_HOST_FACTION_READBACK_AMBIGUOUS');
      const afterHost = afterLocations[0].faction;
      if (!afterHost.membershipRecords?.some(row => row.membershipId === membershipId
        && row.characterId === newCharacterId && row.status === profile.membershipStatus)) {
        throw new Error('FACTION_MEMBER_COHORT_MEMBERSHIP_READBACK_MISMATCH');
      }
      if (profile.enrollmentSnapshot) {
        const enrollments = (afterHost.enrollments || []).filter(row => row.characterId === newCharacterId);
        const expectedEnrollment = {
          characterId: newCharacterId,
          joinedAtHours: profile.joinedAtHours,
          annualStudyYear: profile.enrollmentSnapshot.annualStudyYear,
          annualStudyTierUsed: profile.enrollmentSnapshot.annualStudyTierUsed,
        };
        if (enrollments.length !== 1 || JSON.stringify(enrollments[0]) !== JSON.stringify(expectedEnrollment)) {
          throw new Error('FACTION_MEMBER_COHORT_STUDENT_ENROLLMENT_READBACK_MISMATCH');
        }
      }
      if (afterHost.memberCharacterIds?.filter(id => id === newCharacterId).length !== 1) {
        throw new Error('FACTION_MEMBER_COHORT_MEMBER_ID_READBACK_MISMATCH');
      }
      const remainingCount = (afterHost.memberCohorts || []).find(row => row.cohortId === cohort.cohortId)?.count || 0;
      if (remainingCount !== cohort.count - 1) throw new Error('FACTION_MEMBER_COHORT_COUNT_READBACK_MISMATCH');
      if (profile.positionId) {
        const afterBranch = findWorldFactionLocations(nextCountries, organizationUnitFactionId);
        if (afterBranch.length !== 1 || !afterBranch[0].faction.roleAssignments?.some(row =>
          row.characterId === newCharacterId && row.roleKind === profile.positionSnapshot?.roleKind
            && row.title === profile.positionSnapshot?.title)) {
          throw new Error('FACTION_MEMBER_COHORT_POSITION_READBACK_MISMATCH');
        }
      }

      await useWorldStore.getState()._internal_setCountries(nextCountries);
      // Read back from the committed store, not the pre-sanitized candidate.
      const persistedCountries = useWorldStore.getState().countries;
      const persistedHost = findWorldFactionLocations(persistedCountries, hostFaction.id);
      const persistedCharacter = useCharacterStore.getState().getAllCharacters()
        .find(row => row.characterId === newCharacterId);
      if (!persistedCharacter || persistedHost.length !== 1
        || !persistedHost[0].faction.membershipRecords?.some(row => row.membershipId === membershipId)
        || persistedHost[0].faction.memberCharacterIds?.filter(id => id === newCharacterId).length !== 1) {
        throw new Error('FACTION_MEMBER_COHORT_CROSS_STORE_READBACK_MISMATCH');
      }
      if (profile.enrollmentSnapshot) {
        const persistedEnrollments = (persistedHost[0].faction.enrollments || []).filter(row => row.characterId === newCharacterId);
        if (persistedEnrollments.length !== 1
          || persistedEnrollments[0].joinedAtHours !== profile.joinedAtHours
          || persistedEnrollments[0].annualStudyYear !== profile.enrollmentSnapshot.annualStudyYear
          || persistedEnrollments[0].annualStudyTierUsed !== profile.enrollmentSnapshot.annualStudyTierUsed) {
          throw new Error('FACTION_MEMBER_COHORT_STUDENT_ENROLLMENT_PERSISTED_READBACK_MISMATCH');
        }
      }
      assertCharacterMatchesMemberProfile(persistedCharacter, profile);
      const persistedInventory = useCharacterInventoryStore.getState().inventories?.[newCharacterId];
      if (!persistedInventory || JSON.stringify(persistedInventory) !== JSON.stringify(inventoryNormalization.items)) {
        throw new Error('FACTION_MEMBER_COHORT_INDIVIDUAL_INVENTORY_READBACK_MISMATCH');
      }
      return {
        characterId: newCharacterId,
        membershipId,
        factionId: hostFaction.id,
        cohortId: cohort.cohortId,
        remainingCohortCount: persistedHost[0].faction.memberCohorts?.find(row => row.cohortId === cohort.cohortId)?.count || 0,
        readbackWorldVersion: useGameStore.getState().worldVersion || 0,
      };
    },
  });
}

function assertMaterializableMemberProfile(
  profile: MemberCohortIndividualizationProfileV1,
  cohort: MemberCohortV1,
): void {
  if (profile.count !== 1) throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_COUNT_ONE_PROFILE');
  if (!profile.membershipSnapshot) throw new Error('FACTION_MEMBER_COHORT_MEMBERSHIP_LEDGER_SNAPSHOT_REQUIRED');
  if (!profile.characterSnapshot) throw new Error('FACTION_MEMBER_COHORT_COMPLETE_CHARACTER_VALUE_SNAPSHOT_REQUIRED');
  if (profile.employmentContractsAssessed !== true || !Array.isArray(profile.employmentContracts)) {
    throw new Error('FACTION_MEMBER_COHORT_EMPLOYMENT_CONTRACT_SNAPSHOT_REQUIRED');
  }
  if (cohort.memberKind === 'student' && !profile.enrollmentSnapshot) {
    throw new Error('FACTION_MEMBER_COHORT_STUDENT_ENROLLMENT_SNAPSHOT_REQUIRED');
  }
  if (cohort.memberKind !== 'student' && profile.enrollmentSnapshot) {
    throw new Error('FACTION_MEMBER_COHORT_NON_STUDENT_HAS_COURSE_ENROLLMENT_SNAPSHOT');
  }
  if (profile.enrollmentSnapshot
    && (!Number.isSafeInteger(profile.enrollmentSnapshot.annualStudyYear)
      || profile.enrollmentSnapshot.annualStudyYear < 0
      || !Number.isSafeInteger(profile.enrollmentSnapshot.annualStudyTierUsed)
      || profile.enrollmentSnapshot.annualStudyTierUsed < 0
      || profile.enrollmentSnapshot.annualStudyTierUsed > 12)) {
    throw new Error('FACTION_MEMBER_COHORT_STUDENT_ENROLLMENT_SNAPSHOT_INVALID');
  }
  const snapshotValidation = validateMemberCohortCharacterSnapshot(
    profile.characterSnapshot,
    profile.ageInDays,
    profile.skills,
  );
  if (!snapshotValidation.ok) {
    throw new Error(`FACTION_MEMBER_COHORT_CHARACTER_SNAPSHOT_INVALID:${snapshotValidation.errors.join(';')}`);
  }
  const affiliationValidation = validateTerritorialAffiliationWorldReferences(
    profile.characterSnapshot.territorialAffiliations ?? [],
    useWorldStore.getState().countries || [],
  );
  if (!affiliationValidation.ok) {
    throw new Error(`FACTION_MEMBER_COHORT_TERRITORIAL_AFFILIATIONS_INVALID:${affiliationValidation.errors.join(';')}`);
  }
  if (profile.charmValue === null) throw new Error('FACTION_MEMBER_COHORT_CHARM_VALUE_UNASSESSED');
  if (profile.gender !== '男性' && profile.gender !== '女性') {
    throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_KNOWN_BINARY_SEX');
  }
  if (!profile.bodyType) throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_BODY_TYPE_SNAPSHOT');
  if (profile.ageInDays === null) throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_KNOWN_AGE');
  if (profile.cultivationSubTier === undefined || profile.spiritSubTier === undefined) {
    throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_PROGRESS_SUB_TIERS');
  }
  if (profile.cultivationTier < 1 || profile.spiritTier < 1) {
    throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_ASSESSED_PROGRESSION_TIERS');
  }
  if (!profile.combatStats || Object.values(profile.combatStats).some(stat => !stat || stat.tier < 1)) {
    throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_ASSESSED_COMBAT_STATS');
  }
  if (profile.gender === '男性' && !Object.values(MaleBodyType).includes(profile.bodyType as MaleBodyType)
    || profile.gender === '女性' && !Object.values(FemaleBodyType).includes(profile.bodyType as FemaleBodyType)) {
    throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_GENDER_COMPATIBLE_BODY_TYPE');
  }
  if (!profile.skillsAssessed || !profile.professionsAssessed) {
    throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_ASSESSED_SKILL_AND_PROFESSION_PROFILES');
  }
  const canonicalAbilities = normalizeAbilityList(profile.skills, 0);
  if (canonicalAbilities.length !== profile.skills.length
    || JSON.stringify(canonicalAbilities) !== JSON.stringify(profile.skills)) {
    throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_CANONICAL_ABILITY_RECORD_SNAPSHOTS');
  }
  if (Object.values(profile.aptitudes).some(tier => tier === null)) {
    throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_COMPLETE_APTITUDES');
  }
  if (profile.positionId !== null && !profile.positionSnapshot) {
    throw new Error('FACTION_MEMBER_COHORT_POSITION_SNAPSHOT_REQUIRED');
  }
  if (profile.positionSnapshot
    && !['manager', 'supervisor', 'executive', 'custom'].includes(profile.positionSnapshot.roleKind)) {
    throw new Error('FACTION_MEMBER_COHORT_POSITION_SNAPSHOT_ROLE_NOT_MATERIALIZABLE');
  }
  if (profile.positionSnapshot && profile.positionId === null) {
    throw new Error('FACTION_MEMBER_COHORT_POSITION_SNAPSHOT_WITHOUT_POSITION');
  }
  if (cohort.professionProfileDistribution === undefined
    || !Number.isSafeInteger(cohort.unassessedProfessionProfileCount)) {
    throw new Error('FACTION_MEMBER_COHORT_PROFESSION_AGGREGATE_REQUIRED');
  }
}

type MemberCohortProfileSnapshot = NonNullable<MemberCohortIndividualizationProfileV1['characterSnapshot']>;

/** Keep candidate construction and independent readback on the same canonical text projection. */
function normalizeMemberProfilePreferences(snapshot: MemberCohortProfileSnapshot) {
  return {
    ...snapshot.preferences,
    text: assertWorldTextAllowed(snapshot.preferences.text, '人物偏好'),
  };
}

function normalizeMemberProfileLocation(snapshot: MemberCohortProfileSnapshot): Character['location'] {
  const location = snapshot.location || { countryName: '未知国度', cityName: '未登记' };
  return {
    ...location,
    countryName: assertWorldTextAllowed(location.countryName || '未知国度', '角色国家/区域'),
    cityName: assertWorldTextAllowed(location.cityName || '未登记', '角色城市'),
  };
}

function normalizeMemberProfileProfessionQualifications(profile: MemberCohortIndividualizationProfileV1) {
  return profile.professions.map(row => ({
    ...row,
    name: assertWorldTextAllowed(row.name, '职业资格名称'),
    description: assertWorldTextAllowed(row.description, '职业资格说明'),
    employerName: assertWorldTextAllowed(row.employerName, '职业资格来源组织'),
  }));
}

function normalizeMemberProfileEmploymentContracts(profile: MemberCohortIndividualizationProfileV1) {
  return (profile.employmentContracts || []).map(row => ({
    ...row,
    name: assertWorldTextAllowed(row.name, '职业名称'),
    description: assertWorldTextAllowed(row.description, '职业说明'),
    employerName: assertWorldTextAllowed(row.employerName, '雇主名称'),
    ...(row.schedule ? {
      schedule: {
        ...row.schedule,
        blocks: ((row.schedule.blocks || []) as NpcScheduleBlock[]).slice(0, 64).map((block: NpcScheduleBlock) => ({
          ...block,
          activity: assertWorldTextAllowed(String(block.activity || ''), '职业日程'),
          ...(block.location ? {
            location: {
              countryName: assertWorldTextAllowed(String(block.location.countryName || ''), '日程国家/区域'),
              cityName: assertWorldTextAllowed(String(block.location.cityName || ''), '日程城市'),
            },
          } : {}),
        })),
      },
    } : {}),
  }));
}

function buildMaterializedCharacter(input: {
  characterId: string;
  displayName: string;
  profile: MemberCohortIndividualizationProfileV1;
  worldHours: number;
  cultivationSystemMap?: Record<string, number>;
}): Character {
  const { profile } = input;
  const characterSnapshot = profile.characterSnapshot;
  if (!characterSnapshot) throw new Error('COHORT_CHARACTER_SNAPSHOT_REQUIRED');
  if (profile.ageInDays === null) throw new Error('COHORT_CHARACTER_AGE_UNASSESSED');
  if (profile.charmValue === null) throw new Error('COHORT_CHARACTER_CHARM_VALUE_UNASSESSED');
  if (profile.cultivationTier === 0 || profile.spiritTier === 0) {
    throw new Error('COHORT_CHARACTER_PROGRESSION_UNASSESSED');
  }
  if (profile.cultivationSubTier === undefined || profile.spiritSubTier === undefined) {
    throw new Error('COHORT_CHARACTER_PROGRESSION_SUB_TIER_UNASSESSED');
  }
  if (!profile.skillsAssessed || !profile.professionsAssessed) {
    throw new Error('COHORT_CHARACTER_SKILLS_OR_PROFESSIONS_UNASSESSED');
  }
  if (!profile.aptitudes || Object.values(profile.aptitudes).some(value => value === null || value === undefined)) {
    throw new Error('COHORT_CHARACTER_APTITUDE_UNASSESSED');
  }
  if (!profile.combatStats || Object.values(profile.combatStats).some(stat => !stat || stat.tier === 0)) {
    throw new Error('COHORT_CHARACTER_COMBAT_STATS_UNASSESSED');
  }
  const ageInDays = profile.ageInDays;
  const cultivationSubTier = profile.cultivationSubTier;
  const spiritSubTier = profile.spiritSubTier;
  const cultivationEP = getEPForTier(profile.cultivationTier, cultivationSubTier);
  const spiritEP = getEPForTier(profile.spiritTier, spiritSubTier);
  const spiritAptitudeTier = profile.aptitudes.spirit!;
  const spiritEPProgressionOffset = spiritEP
    - calculateAptitudeDerivedEP(cultivationEP, spiritAptitudeTier);
  const makeTiered = (tier: number, subTier: number) => ({
    name: generateTieredStatName(tier, subTier, input.cultivationSystemMap),
    tier,
    subTier,
  });
  const makeAptitude = (tier: number) => ({ name: '', tier });
  const derivedMap: Record<CohortCombatAttribute, { tier: number; subTier: number }> = profile.combatStats;
  const derivedAttributeEPs = Object.fromEntries(Object.entries(derivedMap).map(([attribute, stat]) => [
    attribute, getEPForTier(stat.tier, stat.subTier),
  ]));
  const aptitudes = profile.aptitudes;
  const combatStats = {
    cultivationLevel: makeTiered(profile.cultivationTier, cultivationSubTier),
    spirit: makeTiered(profile.spiritTier, spiritSubTier),
    enlightenment: makeTiered(derivedMap.enlightenment.tier, derivedMap.enlightenment.subTier),
    strength: makeTiered(derivedMap.strength.tier, derivedMap.strength.subTier),
    agility: makeTiered(derivedMap.agility.tier, derivedMap.agility.subTier),
    constitution: makeTiered(derivedMap.constitution.tier, derivedMap.constitution.subTier),
    goldControl: makeTiered(derivedMap.goldControl.tier, derivedMap.goldControl.subTier),
    woodControl: makeTiered(derivedMap.woodControl.tier, derivedMap.woodControl.subTier),
    waterControl: makeTiered(derivedMap.waterControl.tier, derivedMap.waterControl.subTier),
    fireControl: makeTiered(derivedMap.fireControl.tier, derivedMap.fireControl.subTier),
    earthControl: makeTiered(derivedMap.earthControl.tier, derivedMap.earthControl.subTier),
    windControl: makeTiered(derivedMap.windControl.tier, derivedMap.windControl.subTier),
    thunderControl: makeTiered(derivedMap.thunderControl.tier, derivedMap.thunderControl.subTier),
    cultivationAptitude: makeAptitude(aptitudes.cultivation!),
    spiritAptitude: makeAptitude(aptitudes.spirit!),
    enlightenmentAptitude: makeAptitude(aptitudes.enlightenment!),
    strengthAptitude: makeAptitude(aptitudes.strength!),
    agilityAptitude: makeAptitude(aptitudes.agility!),
    constitutionAptitude: makeAptitude(aptitudes.constitution!),
    charmAptitude: makeAptitude(aptitudes.charm!),
    goldAffinityAptitude: makeAptitude(aptitudes.goldAffinity!),
    woodAffinityAptitude: makeAptitude(aptitudes.woodAffinity!),
    waterAffinityAptitude: makeAptitude(aptitudes.waterAffinity!),
    fireAffinityAptitude: makeAptitude(aptitudes.fireAffinity!),
    earthAffinityAptitude: makeAptitude(aptitudes.earthAffinity!),
    windAffinityAptitude: makeAptitude(aptitudes.windAffinity!),
    thunderAffinityAptitude: makeAptitude(aptitudes.thunderAffinity!),
    cultivationEP,
    spiritEP,
    spiritEPProgressionOffset,
    enlightenmentEP: derivedAttributeEPs.enlightenment,
    strengthEP: derivedAttributeEPs.strength,
    agilityEP: derivedAttributeEPs.agility,
    constitutionEP: derivedAttributeEPs.constitution,
    derivedAttributeEPs,
  } as Partial<CombatStats>;
  const candidate: Character = {
    characterId: input.characterId,
    name: input.displayName,
    gender: profile.gender,
    age: Math.floor(ageInDays / 365),
    ageInDays,
    lifespanDays: 0,
    lifespanBonusDays: characterSnapshot.lifespanBonusDays,
    lifeSupportHistory: structuredClone(characterSnapshot.lifeSupportHistory),
    ...(characterSnapshot.activeCultivationMethodId ? { activeCultivationMethodId: characterSnapshot.activeCultivationMethodId } : {}),
    ...(characterSnapshot.activeSpiritMethodId ? { activeSpiritMethodId: characterSnapshot.activeSpiritMethodId } : {}),
    ...(characterSnapshot.activeDefenseTechniqueId ? { activeDefenseTechniqueId: characterSnapshot.activeDefenseTechniqueId } : {}),
    ...(characterSnapshot.activeMovementTechniqueId ? { activeMovementTechniqueId: characterSnapshot.activeMovementTechniqueId } : {}),
    activeTechniqueLoadout: normalizeTechniqueLoadout(characterSnapshot.activeTechniqueLoadout, profile.skills, {
      activeCultivationMethodId: characterSnapshot.activeCultivationMethodId,
      activeDefenseTechniqueId: characterSnapshot.activeDefenseTechniqueId,
      activeMovementTechniqueId: characterSnapshot.activeMovementTechniqueId,
    }),
    ...(characterSnapshot.territorialAffiliations
      ? { territorialAffiliations: structuredClone(characterSnapshot.territorialAffiliations) } : {}),
    description: assertWorldTextAllowed(characterSnapshot.description, '角色简介'),
    height: characterSnapshot.height,
    bodyType: profile.bodyType as Character['bodyType'],
    location: normalizeMemberProfileLocation(characterSnapshot),
    personalityTraitsText: assertWorldTextAllowed(characterSnapshot.personalityTraitsText, '人物性格'),
    motivation: assertWorldTextAllowed(characterSnapshot.motivation, '人物动机'),
    charm: profile.charmValue,
    stats: [],
    attributes: [],
    assets: structuredClone(characterSnapshot.assets) as PlayerAssets,
    skills: profile.skills.map(skill => ({ ...skill })) as Skill[],
    professions: normalizeMemberProfileEmploymentContracts(profile),
    professionQualifications: normalizeMemberProfileProfessionQualifications(profile),
    combatStats,
    affinities: [],
    preferences: normalizeMemberProfilePreferences(characterSnapshot),
    relationships: [],
    equipment: structuredClone(characterSnapshot.equipment),
    isFollowed: false,
    lifeStatus: 'alive',
    combatStatus: 'active',
  } as Character;
  // The total lifespan is derived by the existing game numeric rule pack from
  // cultivation, lifespanBonusDays and the existing technique/equipment inputs.
  candidate.lifespanDays = calculateLifespan(candidate);
  if (candidate.lifespanDays <= ageInDays) {
    throw new Error('FACTION_MEMBER_COHORT_DERIVED_LIFESPAN_NOT_ABOVE_CURRENT_AGE');
  }
  return candidate;
}

/**
 * CharacterStore performs declared normalization (for example, derives
 * equipment EP bonuses and fills legacy asset display fields). Verify that
 * every value supplied by the cohort snapshot survives that projection,
 * without requiring the input to pre-populate derived/default-only fields.
 */
function assertSnapshotValuesPreserved(
  expected: unknown,
  actual: unknown,
  path: string,
): void {
  if (expected === undefined) return;
  if (typeof expected === 'string') {
    const normalizedAssetCollections = [
      'realEstate', 'businesses', 'vehicles', 'specialVehicles',
      'knowledgeReserve', 'stocks', 'ownedFactions',
    ];
    const assetCollection = normalizedAssetCollections.find(collection => path.startsWith(`assets.${collection}[`));
    const normalizedAssetTextField = assetCollection !== undefined && (
      path.endsWith('.name') || path.endsWith('.description')
      || assetCollection === 'stocks' && path.endsWith('.companyInfo')
      || assetCollection === 'ownedFactions' && path.endsWith('.leader')
      || assetCollection === 'ownedFactions' && path.includes('.members[')
    );
    const normalizedEquipmentTextField = path.startsWith('equipment.')
      && (path.endsWith('.name') || path.endsWith('.description'));
    const sanitizerNormalizes = normalizedAssetTextField || normalizedEquipmentTextField;
    const projected = sanitizerNormalizes ? assertWorldTextAllowed(expected, path) : expected;
    if (!Object.is(projected, actual)) throw new Error(`FACTION_MEMBER_COHORT_SNAPSHOT_VALUE_LOST:${path}`);
    return;
  }
  if (expected === null || typeof expected !== 'object') {
    if (!Object.is(expected, actual)) {
      throw new Error(`FACTION_MEMBER_COHORT_SNAPSHOT_VALUE_LOST:${path}`);
    }
    return;
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || actual.length !== expected.length) {
      throw new Error(`FACTION_MEMBER_COHORT_SNAPSHOT_COLLECTION_CHANGED:${path}`);
    }
    expected.forEach((value, index) => assertSnapshotValuesPreserved(value, actual[index], `${path}[${index}]`));
    return;
  }
  if (!actual || typeof actual !== 'object' || Array.isArray(actual)) {
    throw new Error(`FACTION_MEMBER_COHORT_SNAPSHOT_OBJECT_LOST:${path}`);
  }
  for (const [key, value] of Object.entries(expected as Record<string, unknown>)) {
    if (value === undefined || key === 'derivedEPBonuses') continue;
    assertSnapshotValuesPreserved(value, (actual as Record<string, unknown>)[key], `${path}.${key}`);
  }
}

function assertCharacterMatchesMemberProfile(
  character: Character,
  profile: MemberCohortIndividualizationProfileV1,
): void {
  const combat = character.combatStats;
  const expected = profile.combatStats;
  if (character.gender !== profile.gender || character.ageInDays !== profile.ageInDays
    || character.bodyType !== profile.bodyType) {
    throw new Error('FACTION_MEMBER_COHORT_CHARACTER_IDENTITY_READBACK_MISMATCH');
  }
  if (combat.cultivationLevel.tier !== profile.cultivationTier
    || combat.cultivationLevel.subTier !== profile.cultivationSubTier
    || combat.spirit.tier !== profile.spiritTier
    || combat.spirit.subTier !== profile.spiritSubTier) {
    throw new Error('FACTION_MEMBER_COHORT_CHARACTER_PROGRESSION_READBACK_MISMATCH');
  }
  for (const [key, value] of Object.entries(expected)) {
    const actual = combat[key as keyof CombatStats] as unknown as { tier?: number; subTier?: number };
    if (!actual || actual.tier !== value.tier || actual.subTier !== value.subTier) {
      throw new Error(`FACTION_MEMBER_COHORT_CHARACTER_COMBAT_READBACK_MISMATCH:${key}`);
    }
  }
  const aptitudePairs: Array<[CohortAptitude,
    keyof Pick<CombatStats,
      'cultivationAptitude' | 'spiritAptitude' | 'enlightenmentAptitude' | 'strengthAptitude'
      | 'agilityAptitude' | 'constitutionAptitude' | 'charmAptitude'
      | 'goldAffinityAptitude' | 'woodAffinityAptitude' | 'waterAffinityAptitude'
      | 'fireAffinityAptitude' | 'earthAffinityAptitude' | 'windAffinityAptitude' | 'thunderAffinityAptitude'
    >
  ]> = [
    ['cultivation', 'cultivationAptitude'], ['spirit', 'spiritAptitude'],
    ['enlightenment', 'enlightenmentAptitude'], ['strength', 'strengthAptitude'],
    ['agility', 'agilityAptitude'], ['constitution', 'constitutionAptitude'],
    ['charm', 'charmAptitude'], ['goldAffinity', 'goldAffinityAptitude'],
    ['woodAffinity', 'woodAffinityAptitude'], ['waterAffinity', 'waterAffinityAptitude'],
    ['fireAffinity', 'fireAffinityAptitude'], ['earthAffinity', 'earthAffinityAptitude'],
    ['windAffinity', 'windAffinityAptitude'], ['thunderAffinity', 'thunderAffinityAptitude'],
  ];
  for (const [profileKey, characterKey] of aptitudePairs) {
    const aptitude = character.combatStats[characterKey] as unknown as { tier?: number } | undefined;
    if (!aptitude || aptitude.tier !== profile.aptitudes[profileKey]) {
      throw new Error(`FACTION_MEMBER_COHORT_CHARACTER_APTITUDE_READBACK_MISMATCH:${profileKey}`);
    }
  }
  if (profile.charmValue === null || character.charm !== profile.charmValue) {
    throw new Error('FACTION_MEMBER_COHORT_CHARACTER_CHARM_READBACK_MISMATCH');
  }
  const snapshot = profile.characterSnapshot;
  const normalizedProfessionQualifications = normalizeMemberProfileProfessionQualifications(profile);
  const expectedPreferences = snapshot ? normalizeMemberProfilePreferences(snapshot) : undefined;
  const normalizedEmploymentContracts = normalizeMemberProfileEmploymentContracts(profile);
  const expectedLocation = snapshot ? normalizeMemberProfileLocation(snapshot) : undefined;
  if (!snapshot
    || character.description !== assertWorldTextAllowed(snapshot.description, '角色简介')
    || character.personalityTraitsText !== assertWorldTextAllowed(snapshot.personalityTraitsText, '人物性格')
    || character.motivation !== assertWorldTextAllowed(snapshot.motivation, '人物动机')
    || JSON.stringify(character.preferences) !== JSON.stringify(expectedPreferences)
    || character.height !== snapshot.height
    || character.lifespanDays <= character.ageInDays
    || (character as Character & { lifespanBonusDays?: number }).lifespanBonusDays !== snapshot.lifespanBonusDays
    || JSON.stringify((character as Character & { lifeSupportHistory?: unknown }).lifeSupportHistory) !== JSON.stringify(snapshot.lifeSupportHistory)
    || character.activeCultivationMethodId !== snapshot.activeCultivationMethodId
    || character.activeSpiritMethodId !== snapshot.activeSpiritMethodId
    || character.activeDefenseTechniqueId !== snapshot.activeDefenseTechniqueId
    || character.activeMovementTechniqueId !== snapshot.activeMovementTechniqueId
    || JSON.stringify(character.activeTechniqueLoadout) !== JSON.stringify(normalizeTechniqueLoadout(
      snapshot.activeTechniqueLoadout,
      profile.skills,
      {
        activeCultivationMethodId: snapshot.activeCultivationMethodId,
        activeDefenseTechniqueId: snapshot.activeDefenseTechniqueId,
        activeMovementTechniqueId: snapshot.activeMovementTechniqueId,
      },
    ))
    || snapshot.territorialAffiliations !== undefined
      && JSON.stringify(character.territorialAffiliations || []) !== JSON.stringify(snapshot.territorialAffiliations)
    || character.location.countryName !== expectedLocation?.countryName
    || character.location.cityName !== expectedLocation?.cityName
    || JSON.stringify(character.professionQualifications || []) !== JSON.stringify(normalizedProfessionQualifications)
    || JSON.stringify(character.professions || []) !== JSON.stringify(normalizedEmploymentContracts)) {
    throw new Error('FACTION_MEMBER_COHORT_CHARACTER_VALUE_SNAPSHOT_READBACK_MISMATCH');
  }
  assertSnapshotValuesPreserved(snapshot.assets, character.assets, 'assets');
  assertSnapshotValuesPreserved(snapshot.equipment, character.equipment, 'equipment');
  if (JSON.stringify(character.skills) !== JSON.stringify(profile.skills)) {
    throw new Error('FACTION_MEMBER_COHORT_CHARACTER_SKILL_READBACK_MISMATCH');
  }
}

function preservePositionSnapshot<T extends Faction>(
  faction: T,
  characterId: string,
  snapshot: NonNullable<MemberCohortIndividualizationProfileV1['positionSnapshot']>,
): T {
  const assignments = [...(faction.roleAssignments || [])];
  const index = assignments.findIndex(row => row.characterId === characterId && row.roleKind === snapshot.roleKind);
  if (index < 0) throw new Error('FACTION_MEMBER_COHORT_POSITION_ASSIGNMENT_NOT_WRITTEN');
  const current = assignments[index];
  assignments[index] = {
    ...current,
    ...(snapshot.organizationPositionTier !== undefined ? { organizationPositionTier: snapshot.organizationPositionTier } : {}),
    ...(snapshot.highestOrganizationPositionTier !== undefined ? { highestOrganizationPositionTier: snapshot.highestOrganizationPositionTier } : {}),
    ...(snapshot.organizationPositionPolicyVersion !== undefined ? { organizationPositionPolicyVersion: snapshot.organizationPositionPolicyVersion } : {}),
    ...(snapshot.organizationPositionContributionPoints !== undefined ? { organizationPositionContributionPoints: snapshot.organizationPositionContributionPoints } : {}),
    ...(snapshot.organizationPositionServiceHours !== undefined ? { organizationPositionServiceHours: snapshot.organizationPositionServiceHours } : {}),
    ...(snapshot.organizationPositionAttendanceCount !== undefined ? { organizationPositionAttendanceCount: snapshot.organizationPositionAttendanceCount } : {}),
  };
  for (const key of [
    'organizationPositionTier', 'highestOrganizationPositionTier', 'organizationPositionPolicyVersion',
    'organizationPositionContributionPoints', 'organizationPositionServiceHours', 'organizationPositionAttendanceCount',
  ] as const) {
    if (snapshot[key] === undefined) delete (assignments[index] as unknown as Record<string, unknown>)[key];
  }
  return { ...faction, roleAssignments: assignments } as T;
}
