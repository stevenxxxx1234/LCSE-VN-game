import { allWorldFactions, findWorldFactionLocations } from './worldTerritory';
/** Stable organization identity graph. Additive only: keep legacy display-name and member arrays intact. */
import type { Character, Country, Faction } from '../types';
import type { Profession } from '../types';
import './v213ModelExtensions';
import './v215ModelExtensions';
import { validateFactionMembershipPolicy, validateFactionMembershipRecord, type FactionMembershipRecord } from './factionMembershipRules';
import { resolveFactionPositionAssignment, validateFactionPositionPolicy, type FactionPositionTier, type FactionPositionRoleKind } from './factionPositionRules';
import './v427ModelExtensions';
import './v416ModelExtensions';

export type FactionRoleKind = 'member' | 'leader' | 'owner' | 'controller' | 'manager' | 'supervisor' | 'executive' | 'custom' | 'employee';
export interface FactionRoleAssignment {
  characterId: string;
  characterName: string;
  roleKind: Exclude<FactionRoleKind, 'employee'>;
  title: string;
  assignedAtHours?: number;
  source?: 'manual' | 'admission' | 'employment' | 'ownership' | 'migration';
  /** C-layer organizational rank; independent from B-layer membership tier and skill tier. */
  organizationPositionTier?: FactionPositionTier;
  highestOrganizationPositionTier?: FactionPositionTier;
  organizationPositionPolicyVersion?: 1;
  organizationPositionContributionPoints?: number;
  organizationPositionServiceHours?: number;
  organizationPositionAttendanceCount?: number;
  /** Per-appointment grades; one character may hold multiple independent C-layer positions. */
  organizationPositionAssignments?: Array<{
    roleKind: FactionPositionRoleKind;
    title: string;
    tier: FactionPositionTier;
    highestTierAttained: FactionPositionTier;
    tierLabel: string;
    contributionPoints: number;
    serviceHours: number;
    attendanceCount: number;
  }>;
}
export interface FactionRosterEntry {
  characterId: string | null;
  characterName: string;
  character: Character | null;
  roleTitles: string[];
  sourceKinds: string[];
  unresolvedLegacy: boolean;
  /** Valid current B-layer record; absent on legacy name/ID-only projections. */
  membershipRecord?: FactionMembershipRecord;
  organizationPositionTier?: FactionPositionTier;
  organizationPositionTierLabel?: string;
  highestOrganizationPositionTier?: FactionPositionTier;
  organizationPositionContributionPoints?: number;
  organizationPositionServiceHours?: number;
  organizationPositionAttendanceCount?: number;
  /** Per-appointment grades; one character may hold multiple independent C-layer positions. */
  organizationPositionAssignments?: Array<{
    roleKind: FactionPositionRoleKind;
    title: string;
    tier: FactionPositionTier;
    highestTierAttained: FactionPositionTier;
    tierLabel: string;
    contributionPoints: number;
    serviceHours: number;
    attendanceCount: number;
  }>;
}
export interface FactionEmployeeRosterEntry {
  characterId: string;
  characterName: string;
  character: Character;
  professionContracts: Profession[];
  activeContracts: Profession[];
  formerContracts: Profession[];
}

export interface FactionRosterLayers {
  /** B-layer formal membership. Does not infer membership from employment contracts. */
  members: FactionRosterEntry[];
  /** Non-member organizational appointments/leadership; can overlap with members. */
  positions: FactionRosterEntry[];
  /** C-layer employment contracts. Can overlap with membership, but never implies it. */
  employees: FactionEmployeeRosterEntry[];
}

export interface CharacterFactionAffiliation {
  factionId: string;
  factionName: string;
  organizationType?: string;
  tier: number;
  countryName: string;
  cityName: string;
  roleTitles: string[];
  professionTitles: string[];
  status: 'active' | 'asset-unlinked';
}

declare module '../types' {
  interface Faction {
    /** Stable character identity references. Names remain compatibility/display projections only. */
    leaderCharacterId?: string;
    ownerCharacterId?: string;
    controllerCharacterId?: string;
    roleAssignments?: FactionRoleAssignment[];
  }
}

const ROLE_LABELS: Record<FactionRoleKind, string> = {
  member: '成员', leader: '掌控人', owner: '所有者', controller: '掌控人',
  manager: '主管/经理', supervisor: '主管', executive: '管理层', custom: '组织身份', employee: '雇员',
};

export function defaultFactionRoleTitle(roleKind: FactionRoleKind): string {
  return ROLE_LABELS[roleKind] || '组织身份';
}

function cleanRoleAssignments(faction: Faction): FactionRoleAssignment[] {
  const rows = Array.isArray(faction.roleAssignments) ? faction.roleAssignments : [];
  return rows.filter((row): row is FactionRoleAssignment => !!row
    && typeof row.characterId === 'string' && !!row.characterId.trim()
    && typeof row.characterName === 'string' && !!row.characterName.trim()
    && ['member', 'leader', 'owner', 'controller', 'manager', 'supervisor', 'executive', 'custom'].includes(row.roleKind)
    && typeof row.title === 'string' && !!row.title.trim());
}

/** Assigns a stable-ID appointment. Legacy callers default to synchronized member/name projections; PRE-07 service callers explicitly preserve B-layer membership for non-member positions. */
export function assignFactionRole(
  faction: Faction,
  character: Pick<Character, 'characterId' | 'name'>,
  roleKind: Exclude<FactionRoleKind, 'employee'>,
  title = defaultFactionRoleTitle(roleKind),
  assignedAtHours?: number,
  source: FactionRoleAssignment['source'] = 'manual',
  options: { membershipEffect?: 'add' | 'preserve' } = {},
): Faction {
  if (!character.characterId?.trim()) throw new Error('组织身份分配必须使用稳定 CharacterId。');
  if (!character.name?.trim()) throw new Error('组织身份分配缺少角色姓名。');
  if (!title.trim()) throw new Error('组织身份名称不能为空。');
  const singletonField = roleKind === 'leader' ? 'leaderCharacterId'
    : roleKind === 'owner' ? 'ownerCharacterId'
      : roleKind === 'controller' ? 'controllerCharacterId' : null;
  let assignments = cleanRoleAssignments(faction);
  if (singletonField) assignments = assignments.filter(row => row.roleKind !== roleKind || row.characterId === character.characterId);
  const existingIndex = assignments.findIndex(row => row.characterId === character.characterId && row.roleKind === roleKind);
  const priorAssignment = existingIndex >= 0 ? assignments[existingIndex] : undefined;
  let positionFields: Pick<FactionRoleAssignment,
    'organizationPositionTier' | 'highestOrganizationPositionTier' | 'organizationPositionPolicyVersion'
    | 'organizationPositionContributionPoints' | 'organizationPositionServiceHours' | 'organizationPositionAttendanceCount'> = {};
  if (roleKind !== 'member' && faction.positionPolicy) {
    const policyErrors = validateFactionPositionPolicy(faction.positionPolicy);
    if (policyErrors.length) throw new Error(`组织五阶职位策略无效：${policyErrors.join('；')}`);
    if (faction.positionPolicy.enabled) {
      positionFields = resolveFactionPositionAssignment({
        policy: faction.positionPolicy,
        roleKind: roleKind as FactionPositionRoleKind,
        existing: priorAssignment,
      });
    } else if (priorAssignment?.organizationPositionTier !== undefined) {
      // Disabling a policy is not a deletion/migration command. Preserve existing grade facts.
      positionFields = {
        organizationPositionTier: priorAssignment.organizationPositionTier,
        highestOrganizationPositionTier: priorAssignment.highestOrganizationPositionTier,
        organizationPositionPolicyVersion: priorAssignment.organizationPositionPolicyVersion,
        organizationPositionContributionPoints: priorAssignment.organizationPositionContributionPoints,
        organizationPositionServiceHours: priorAssignment.organizationPositionServiceHours,
        organizationPositionAttendanceCount: priorAssignment.organizationPositionAttendanceCount,
      };
    }
  } else if (roleKind !== 'member' && priorAssignment?.organizationPositionTier !== undefined) {
    // Legacy organizations without a five-tier policy preserve existing explicit data,
    // but do not infer or backfill a grade from title, roleKind or employee skill tier.
    positionFields = {
      organizationPositionTier: priorAssignment.organizationPositionTier,
      highestOrganizationPositionTier: priorAssignment.highestOrganizationPositionTier,
      organizationPositionPolicyVersion: priorAssignment.organizationPositionPolicyVersion,
      organizationPositionContributionPoints: priorAssignment.organizationPositionContributionPoints,
      organizationPositionServiceHours: priorAssignment.organizationPositionServiceHours,
      organizationPositionAttendanceCount: priorAssignment.organizationPositionAttendanceCount,
    };
  }
  const nextAssignment: FactionRoleAssignment = {
    characterId: character.characterId,
    characterName: character.name,
    roleKind,
    title: title.trim(),
    ...(assignedAtHours !== undefined ? { assignedAtHours } : {}),
    source,
    ...positionFields,
  };
  if (existingIndex >= 0) assignments[existingIndex] = nextAssignment;
  else assignments.push(nextAssignment);

  // Legacy callers keep the historical implicit-membership projection by
  // default. New PRE-07 entry flows explicitly pass membershipEffect='preserve'
  // for appointments/ownership so a C/position fact does not create B membership.
  const addMembership = roleKind === 'member' || options.membershipEffect !== 'preserve';
  const ids = addMembership
    ? [...new Set([...(faction.memberCharacterIds || []), character.characterId])]
    : [...(faction.memberCharacterIds || [])];
  const names = addMembership
    ? [...new Set([...(faction.members || []), character.name])]
    : [...(faction.members || [])];
  return {
    ...faction,
    members: names,
    memberCharacterIds: ids,
    roleAssignments: assignments,
    ...(singletonField ? { [singletonField]: character.characterId } : {}),
    ...(roleKind === 'leader' ? { leader: character.name } : {}),
  } as Faction;
}

export function clearFactionRole(
  faction: Faction,
  roleKind: 'leader' | 'owner' | 'controller',
): Faction {
  const field = roleKind === 'leader' ? 'leaderCharacterId' : roleKind === 'owner' ? 'ownerCharacterId' : 'controllerCharacterId';
  return {
    ...faction,
    [field]: undefined,
    ...(roleKind === 'leader' ? { leader: '' } : {}),
    roleAssignments: cleanRoleAssignments(faction).filter(row => row.roleKind !== roleKind),
  } as Faction;
}

function uniqueCharacterByName(name: string, characters: readonly Character[]): Character | null {
  const normalized = name.trim();
  if (!normalized) return null;
  const hits = characters.filter(character => character.name.trim() === normalized);
  return hits.length === 1 ? hits[0] : null;
}

function pushRole(map: Map<string, FactionRosterEntry>, character: Character | null, characterId: string | null,
  characterName: string, role: string, source: string, unresolvedLegacy = false): void {
  const key = characterId || `legacy:${characterName}`;
  const existing = map.get(key) || {
    characterId, characterName, character, roleTitles: [], sourceKinds: [], unresolvedLegacy,
  };
  if (!existing.roleTitles.includes(role)) existing.roleTitles.push(role);
  if (!existing.sourceKinds.includes(source)) existing.sourceKinds.push(source);
  existing.character = existing.character || character;
  existing.characterId = existing.characterId || characterId;
  existing.unresolvedLegacy = existing.unresolvedLegacy && unresolvedLegacy;
  map.set(key, existing);
}

/** Convert legacy leader semantics into the canonical controller role without losing the referenced person. */
export function normalizeLegacyFactionLeadership<T extends Faction>(faction: T): T {
  const legacyId = (faction as any).leaderCharacterId as string | undefined;
  const legacyName = typeof faction.leader === 'string' ? faction.leader.trim() : '';
  const controllerId = (faction as any).controllerCharacterId as string | undefined;
  const assignments = cleanRoleAssignments(faction).map(row => row.roleKind === 'leader'
    ? { ...row, roleKind: 'controller' as const, title: '掌控人', source: row.source || 'migration' as const } : row);
  const legacyAssignmentId = assignments.find(row => row.roleKind === 'controller')?.characterId;
  const migratedId = controllerId || legacyId || legacyAssignmentId;
  if (migratedId && !assignments.some(row => row.roleKind === 'controller' && row.characterId === migratedId)) {
    assignments.push({ characterId: migratedId, characterName: legacyName || migratedId, roleKind: 'controller', title: '掌控人', source: 'migration' });
  }
  return { ...faction, leader: migratedId ? '' : legacyName, leaderCharacterId: undefined, controllerCharacterId: migratedId, roleAssignments: assignments } as T;
}

/**
 * Builds a roster from canonical IDs, explicit roles and profession contracts.
 * Legacy names are resolved only when unique; name collisions are never merged.
 */
export function deriveFactionRoster(faction: Faction, characters: readonly Character[]): FactionRosterEntry[] {
  faction = normalizeLegacyFactionLeadership(faction);
  const result = new Map<string, FactionRosterEntry>();
  const byId = new Map(characters.filter(row => row.characterId).map(row => [row.characterId!, row]));

  for (const assignment of cleanRoleAssignments(faction)) {
    const character = byId.get(assignment.characterId) || null;
    pushRole(result, character, assignment.characterId, character?.name || assignment.characterName,
      assignment.title, 'role-assignment', !character);
  }
  for (const id of faction.memberCharacterIds || []) {
    const character = byId.get(id) || null;
    pushRole(result, character, id, character?.name || id, defaultFactionRoleTitle('member'), 'member-id', !character);
  }
  for (const [roleKind, id] of [
    ['controller', faction.controllerCharacterId], ['owner', faction.ownerCharacterId],
  ] as const) {
    if (!id) continue;
    const character = byId.get(id) || null;
    pushRole(result, character, id, character?.name || id, defaultFactionRoleTitle(roleKind), roleKind, !character);
  }
  for (const character of characters) {
    for (const profession of character.professions || []) {
      if (profession.employerFactionId !== faction.id || profession.contractStatus === 'terminated') continue;
      pushRole(result, character, character.characterId || null, character.name,
        `${profession.name}（在职）`, 'profession-contract');
    }
  }
  for (const legacyName of faction.members || []) {
    const resolved = uniqueCharacterByName(legacyName, characters);
    pushRole(result, resolved, resolved?.characterId || null, resolved?.name || legacyName,
      defaultFactionRoleTitle('member'), 'legacy-name', !resolved);
  }
  if (faction.leader && !faction.leaderCharacterId && !faction.controllerCharacterId) {
    const resolved = uniqueCharacterByName(faction.leader, characters);
    pushRole(result, resolved, resolved?.characterId || null, resolved?.name || faction.leader,
      defaultFactionRoleTitle('controller'), 'legacy-leader-migrated', !resolved);
  }
  return [...result.values()].sort((a, b) => a.characterName.localeCompare(b.characterName, 'zh-Hans'));
}

/**
 * Additive A/B/C-oriented read model. The legacy deriveFactionRoster remains
 * unchanged for old callers. This projection keeps employment (C) separate
 * from formal membership (B), while allowing one CharacterId to appear in
 * both when both facts independently exist.
 */
export function deriveFactionRosterLayers(
  faction: Faction,
  characters: readonly Character[],
): FactionRosterLayers {
  const normalized = normalizeLegacyFactionLeadership(faction);
  const legacyRows = deriveFactionRoster(normalized, characters);
  const byId = new Map(characters.filter(row => row.characterId).map(row => [row.characterId!, row]));
  // Membership is grounded in explicit member IDs, the member role, or a
  // uniquely-resolved legacy name. A manager/owner/controller assignment by
  // itself is an appointment, not an inferred member admission.
  const memberIds = new Set<string>(normalized.memberCharacterIds || []);
  for (const assignment of cleanRoleAssignments(normalized)) {
    if (assignment.roleKind === 'member') memberIds.add(assignment.characterId);
  }
  const legacyMemberKeys = new Set<string>();
  for (const name of normalized.members || []) {
    const resolved = uniqueCharacterByName(name, characters);
    if (resolved?.characterId) memberIds.add(resolved.characterId);
    else legacyMemberKeys.add(`legacy:${name}`);
  }
  const memberRows = legacyRows.map(row => ({
    ...row,
    roleTitles: row.roleTitles.filter(title => !title.endsWith('（在职）')),
    sourceKinds: row.sourceKinds.filter(source => source !== 'profession-contract'),
  })).filter(row => row.characterId
    ? memberIds.has(row.characterId)
    : legacyMemberKeys.has(`legacy:${row.characterName}`));
  const memberRowsByKey = new Map<string, FactionRosterEntry>();
  for (const row of memberRows) memberRowsByKey.set(row.characterId || `legacy:${row.characterName}`, row);

  const positionPolicy = normalized.positionPolicy;
  if (positionPolicy && validateFactionPositionPolicy(positionPolicy).length) {
    throw new Error('FACTION_POSITION_ROSTER_POLICY_INVALID');
  }
  const membershipPolicy = normalized.membershipPolicy;
  if (membershipPolicy && validateFactionMembershipPolicy(membershipPolicy).length === 0) {
    const currentRecords = (normalized.membershipRecords || []).filter(record =>
      !!record && typeof record === 'object'
        && (record.status === 'active' || record.status === 'suspended'));
    const recordCounts = new Map<string, number>();
    for (const record of currentRecords) {
      recordCounts.set(record.characterId, (recordCounts.get(record.characterId) || 0) + 1);
    }
    for (const record of currentRecords) {
      // Ambiguous or malformed records do not become authoritative roster rows.
      if (recordCounts.get(record.characterId) !== 1
        || validateFactionMembershipRecord(record, membershipPolicy).length) continue;
      const character = byId.get(record.characterId) || null;
      const tierRule = membershipPolicy.tiers.find(row => row.tier === record.currentTier);
      const statusLabel = record.status === 'suspended' ? '（暂停）' : '';
      const title = `${tierRule?.label || `第${record.currentTier}级`}正式成员${statusLabel}`;
      pushRole(memberRowsByKey, character, record.characterId,
        character?.name || record.characterId, title, 'membership-record', !character);
      const projectedRecord = memberRowsByKey.get(record.characterId);
      if (!projectedRecord) throw new Error('FACTION_MEMBERSHIP_ROSTER_PROJECTION_FAILED');
      projectedRecord.membershipRecord = record;
    }
  }

  const positions = new Map<string, FactionRosterEntry>();
  for (const assignment of cleanRoleAssignments(normalized)) {
    if (assignment.roleKind === 'member') continue;
    const character = byId.get(assignment.characterId) || null;
    pushRole(positions, character, assignment.characterId, character?.name || assignment.characterName,
      assignment.title, 'role-assignment', !character);
    const projectedPosition = positions.get(assignment.characterId);
    if (!projectedPosition) throw new Error('FACTION_POSITION_ROSTER_PROJECTION_FAILED');
    if (assignment.organizationPositionTier !== undefined) {
      if (!positionPolicy || !positionPolicy.enabled
        || !Number.isInteger(assignment.organizationPositionTier)
        || assignment.organizationPositionTier < 1 || assignment.organizationPositionTier > 5
        || !Number.isInteger(assignment.highestOrganizationPositionTier)
        || (assignment.highestOrganizationPositionTier || 0) < assignment.organizationPositionTier
        || assignment.organizationPositionPolicyVersion !== 1
        || !Number.isInteger(assignment.organizationPositionContributionPoints || 0)
        || (assignment.organizationPositionContributionPoints || 0) < 0
        || !Number.isFinite(assignment.organizationPositionServiceHours || 0)
        || (assignment.organizationPositionServiceHours || 0) < 0
        || !Number.isInteger(assignment.organizationPositionAttendanceCount || 0)
        || (assignment.organizationPositionAttendanceCount || 0) < 0) {
        throw new Error('FACTION_POSITION_ASSIGNMENT_INVALID');
      }
      const grade = {
        roleKind: assignment.roleKind as FactionPositionRoleKind,
        title: assignment.title,
        tier: assignment.organizationPositionTier,
        highestTierAttained: assignment.highestOrganizationPositionTier,
        tierLabel: positionPolicy.tiers.find(row => row.tier === assignment.organizationPositionTier)?.label || `第${assignment.organizationPositionTier}阶`,
        contributionPoints: assignment.organizationPositionContributionPoints || 0,
        serviceHours: assignment.organizationPositionServiceHours || 0,
        attendanceCount: assignment.organizationPositionAttendanceCount || 0,
      };
      const gradeRows = projectedPosition.organizationPositionAssignments || [];
      if (gradeRows.some(row => row.roleKind === grade.roleKind && row.title === grade.title)) {
        throw new Error('FACTION_POSITION_ROSTER_DUPLICATE_ASSIGNMENT');
      }
      projectedPosition.organizationPositionAssignments = [...gradeRows, grade]
        .sort((a, b) => a.roleKind.localeCompare(b.roleKind) || a.title.localeCompare(b.title, 'zh-Hans'));
      // Scalar compatibility projection is only populated for a single position;
      // multi-position characters must consume organizationPositionAssignments.
      if (projectedPosition.organizationPositionAssignments.length === 1) {
        projectedPosition.organizationPositionTier = grade.tier;
        projectedPosition.highestOrganizationPositionTier = grade.highestTierAttained;
        projectedPosition.organizationPositionTierLabel = grade.tierLabel;
        projectedPosition.organizationPositionContributionPoints = grade.contributionPoints;
        projectedPosition.organizationPositionServiceHours = grade.serviceHours;
        projectedPosition.organizationPositionAttendanceCount = grade.attendanceCount;
      } else {
        projectedPosition.organizationPositionTier = undefined;
        projectedPosition.highestOrganizationPositionTier = undefined;
        projectedPosition.organizationPositionTierLabel = undefined;
        projectedPosition.organizationPositionContributionPoints = undefined;
        projectedPosition.organizationPositionServiceHours = undefined;
        projectedPosition.organizationPositionAttendanceCount = undefined;
      }
    }
  }
  for (const [roleKind, id] of [
    ['controller', normalized.controllerCharacterId], ['owner', normalized.ownerCharacterId],
  ] as const) {
    if (!id) continue;
    const character = byId.get(id) || null;
    pushRole(positions, character, id, character?.name || id, defaultFactionRoleTitle(roleKind), roleKind, !character);
  }
  if (normalized.leader && !normalized.leaderCharacterId && !normalized.controllerCharacterId) {
    const resolved = uniqueCharacterByName(normalized.leader, characters);
    pushRole(positions, resolved, resolved?.characterId || null, resolved?.name || normalized.leader,
      defaultFactionRoleTitle('controller'), 'legacy-leader-migrated', !resolved);
  }

  const employees = new Map<string, FactionEmployeeRosterEntry>();
  for (const character of characters) {
    const contracts = (character.professions || []).filter(profession => profession.employerFactionId === normalized.id);
    if (!contracts.length || !character.characterId) continue;
    const existing = employees.get(character.characterId) || {
      characterId: character.characterId,
      characterName: character.name,
      character,
      professionContracts: [],
      activeContracts: [],
      formerContracts: [],
    };
    existing.professionContracts.push(...contracts);
    existing.activeContracts.push(...contracts.filter(row => row.contractStatus !== 'terminated'));
    existing.formerContracts.push(...contracts.filter(row => row.contractStatus === 'terminated'));
    employees.set(character.characterId, existing);
  }
  return {
    members: [...memberRowsByKey.values()].sort((a, b) => a.characterName.localeCompare(b.characterName, 'zh-Hans')),
    positions: [...positions.values()].sort((a, b) => a.characterName.localeCompare(b.characterName, 'zh-Hans')),
    employees: [...employees.values()].sort((a, b) => a.characterName.localeCompare(b.characterName, 'zh-Hans')),
  };
}

export function deriveCharacterFactionAffiliations(
  countries: readonly Country[], character: Character, allCharacters: readonly Character[],
): CharacterFactionAffiliation[] {
  const result = new Map<string, CharacterFactionAffiliation>();
  const characterId = character.characterId;
  const add = (faction: Faction, countryName: string, cityName: string, role: string, profession?: Profession) => {
    const current = result.get(faction.id) || {
      factionId: faction.id, factionName: faction.name, organizationType: faction.organizationType,
      tier: faction.tier, countryName, cityName, roleTitles: [], professionTitles: [], status: 'active' as const,
    };
    if (role && !current.roleTitles.includes(role)) current.roleTitles.push(role);
    if (profession && !current.professionTitles.includes(`${profession.name}（${profession.contractStatus === 'terminated' ? '已离职' : '在职'}）`)) {
      current.professionTitles.push(`${profession.name}（${profession.contractStatus === 'terminated' ? '已离职' : '在职'}）`);
    }
    result.set(faction.id, current);
  };
  for (const location of findWorldFactionLocations(countries)) {
    const faction = location.faction;
    const countryName = location.country.name;
    const cityName = location.city?.name || location.country.name;
    const assigned = cleanRoleAssignments(faction).filter(row => row.characterId === characterId);
    assigned.forEach(row => add(faction, countryName, cityName, row.title));
    if (characterId && (faction.memberCharacterIds || []).includes(characterId)) add(faction, countryName, cityName, defaultFactionRoleTitle('member'));
    if (characterId && faction.membershipPolicy
      && validateFactionMembershipPolicy(faction.membershipPolicy).length === 0) {
      const matchingRecords = (faction.membershipRecords || []).filter(record =>
        !!record && typeof record === 'object' && record.characterId === characterId
          && (record.status === 'active' || record.status === 'suspended'));
      if (matchingRecords.length === 1
        && validateFactionMembershipRecord(matchingRecords[0], faction.membershipPolicy).length === 0) {
        const record = matchingRecords[0];
        const tierRule = faction.membershipPolicy.tiers.find(row => row.tier === record.currentTier);
        add(faction, countryName, cityName,
          `${tierRule?.label || `第${record.currentTier}级`}正式成员${record.status === 'suspended' ? '（暂停）' : ''}`);
      }
    }
    if (characterId && (faction.controllerCharacterId === characterId || faction.leaderCharacterId === characterId)) add(faction, countryName, cityName, defaultFactionRoleTitle('controller'));
    if (characterId && faction.ownerCharacterId === characterId) add(faction, countryName, cityName, defaultFactionRoleTitle('owner'));
    if (characterId && faction.controllerCharacterId === characterId) add(faction, countryName, cityName, defaultFactionRoleTitle('controller'));
    // Safe legacy display-name fallback is allowed only when the name maps to
    // exactly one live identity; stable ID data always takes precedence.
    if (allCharacters.filter(row => row.name.trim() === character.name.trim()).length === 1) {
      if ((faction.members || []).some(name => name.trim() === character.name.trim())) add(faction, countryName, cityName, defaultFactionRoleTitle('member'));
      if (faction.leader === character.name && (!faction.leaderCharacterId || faction.leaderCharacterId === characterId)) {
        add(faction, countryName, cityName, defaultFactionRoleTitle('controller'));
      }
    }
    for (const profession of character.professions || []) {
      if (profession.employerFactionId === faction.id) add(faction, countryName, cityName,
        profession.contractStatus === 'terminated' ? '曾任职' : '雇员', profession);
      else if (!profession.employerFactionId && profession.employerName === faction.name) {
        const sameNameEmployers = allWorldFactions(countries)
          .filter(row => row.name === profession.employerName);
        if (sameNameEmployers.length === 1) add(faction, countryName, cityName, '雇员（旧合同名称匹配）', profession);
      }
    }
  }
  for (const owned of character.assets?.ownedFactions || []) {
    if (result.has(owned.id)) {
      const canonical = allWorldFactions(countries)
        .find(faction => faction.id === owned.id);
      // The world registry is authoritative once the same FactionId is linked.
      // An old embedded asset mirror must not keep showing a former owner after
      // the canonical owner has changed.
      if (!canonical?.ownerCharacterId || canonical.ownerCharacterId === characterId) {
        add({ ...owned, ownerCharacterId: characterId }, '', '', defaultFactionRoleTitle('owner'));
      }
      continue;
    }
    const legacyRoles = new Set<string>(['资产所有者（尚未挂接世界势力名录）']);
    if (characterId && (owned.controllerCharacterId === characterId || owned.leaderCharacterId === characterId)) legacyRoles.add(defaultFactionRoleTitle('controller'));
    if (characterId && owned.ownerCharacterId === characterId) legacyRoles.add(defaultFactionRoleTitle('owner'));
    if (characterId && owned.controllerCharacterId === characterId) legacyRoles.add(defaultFactionRoleTitle('controller'));
    for (const assignment of cleanRoleAssignments(owned)) {
      if (assignment.characterId === characterId) legacyRoles.add(assignment.title);
    }
    if (owned.leader === character.name
      && allCharacters.filter(row => row.name.trim() === character.name.trim()).length === 1
      && !owned.leaderCharacterId && !owned.controllerCharacterId) legacyRoles.add(defaultFactionRoleTitle('controller'));
    result.set(`legacy-owned:${owned.id}`, {
      factionId: owned.id, factionName: owned.name, tier: owned.tier,
      countryName: '', cityName: '', roleTitles: [...legacyRoles],
      professionTitles: [], status: 'asset-unlinked',
    });
  }
  return [...result.values()].sort((a, b) => a.factionName.localeCompare(b.factionName, 'zh-Hans'));
}

export function updateFactionLeaderDisplay(faction: Faction, characters: readonly Character[]): Faction {
  const owner = faction.controllerCharacterId || faction.leaderCharacterId;
  const controller = owner ? characters.find(row => row.characterId === owner) : null;
  return { ...faction, leader: controller?.name || '' };
}
