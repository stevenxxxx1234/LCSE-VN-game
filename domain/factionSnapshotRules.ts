import type { Character, Country, Faction } from '../types';
import type { InitialFactionSnapshotV1 } from './v217ModelExtensions';
import type { FactionRoleAssignment } from './factionIdentityRules';
type SnapshotFactionRoleAssignment = FactionRoleAssignment;
import { normalizeAbilityList } from './abilityCatalog';
import { isTechniqueProgressionCategory } from './techniqueProgressionRules';
import { resolveAndValidateTechniqueAbilityReference, validateTechniqueDefinitionRecord, type TechniqueDefinitionRecord } from './techniqueLibraryRules';
import { validateFactionCohortWorldGraph } from './factionCohortRules';
import { allWorldFactions } from './worldTerritory';

export const INITIAL_FACTION_SNAPSHOT_LIBRARY_KEY = 'vnSimulatorInitialFactionSnapshots_v1';
export const INITIAL_WORLD_TEMPLATE_LIBRARY_KEY = 'visualNovelSetupTemplateLibrary_v1';
export const INITIAL_WORLD_SETUP_SETTINGS_KEY = 'visualNovelSetupSettings_v3';

function clone<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    const rows = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
    return `{${rows.map(([key, entry]) => `${JSON.stringify(key)}:${stable(entry)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}
function hash(value: unknown): string {
  const source = stable(value);
  let result = 2166136261;
  for (let i = 0; i < source.length; i += 1) { result ^= source.charCodeAt(i); result = Math.imul(result, 16777619); }
  return (result >>> 0).toString(16).padStart(8, '0');
}

export function createInitialFactionSnapshot(input: {
  faction: Faction; characters: readonly Character[]; worldCountries: readonly Country[];
  capturedAtHours: number; capturedWorldVersion: number;
  techniqueLibrary?: readonly TechniqueDefinitionRecord[];
}): InitialFactionSnapshotV1 {
  if (!input.faction?.id?.trim()) throw new Error('初始势力快照缺少稳定 FactionId。');
  if (!Array.isArray(input.worldCountries)) throw new Error('初始势力快照缺少完整世界势力图谱。');
  const cohortGraph = validateFactionCohortWorldGraph(input.worldCountries);
  if (!cohortGraph.ok) throw new Error('初始势力 Cohort 图谱无效，快照未创建：' + cohortGraph.errors.join('；'));
  const faction = allWorldFactions(input.worldCountries).find(row => row.id === input.faction.id);
  if (!faction) throw new Error('初始势力 ' + input.faction.id + ' 不存在于当前世界，快照未创建。');
  const characters = input.characters;
  if (!Number.isSafeInteger(input.capturedAtHours) || input.capturedAtHours < 0
    || !Number.isSafeInteger(input.capturedWorldVersion) || input.capturedWorldVersion < 0) throw new Error('初始势力快照的世界时间或版本无效。');
  const organizationStructure = (faction as Faction & { organizationStructure?: { equityHoldings?: unknown } }).organizationStructure;
  if (organizationStructure?.equityHoldings !== undefined && !Array.isArray(organizationStructure.equityHoldings)) {
    throw new Error('势力股权持有人结构无效，初始快照未创建。');
  }
  const rawCharacterEquityHoldings = organizationStructure?.equityHoldings;
  const characterEquityHolderIds = Array.isArray(rawCharacterEquityHoldings)
    ? rawCharacterEquityHoldings.flatMap((holding: any) => {
      if (holding?.holderKind !== 'character') return [];
      if (typeof holding.holderId !== 'string' || !holding.holderId.trim()) {
        throw new Error('势力角色股权持有人缺少稳定 CharacterId，初始快照未创建。');
      }
      return [holding.holderId];
    })
    : [];
  const refs = new Set<string>([
    ...characterEquityHolderIds,
    ...(Array.isArray(faction.memberCharacterIds) ? faction.memberCharacterIds : []),
    ...(Array.isArray(faction.roleAssignments) ? faction.roleAssignments.map(row => row.characterId) : []),
    ...(Array.isArray(faction.applications) ? faction.applications.map(row => row.characterId) : []),
    ...((faction as any).jobApplications || []).map((row: any) => row.characterId),
    ...(Array.isArray(faction.enrollments) ? faction.enrollments.map(row => row.characterId) : []),
    ...[faction.leaderCharacterId, faction.ownerCharacterId, faction.controllerCharacterId].filter((id): id is string => typeof id === 'string' && !!id.trim()),
  ]);
  const byId = new Map(characters.filter(row => row.characterId).map(row => [row.characterId!, row]));
  const nameToId = new Map<string, string>();
  for (const name of faction.members || []) {
    const matches = characters.filter(row => row.name.trim() === name.trim());
    if (matches.length !== 1) throw new Error(`势力成员「${name}」无法唯一解析，不能锁定包含不完整成员状态的初始快照。`);
    if (matches[0].characterId) { refs.add(matches[0].characterId); nameToId.set(name.trim(), matches[0].characterId); }
  }
  const legacyIdentity = (value: unknown): string | undefined => {
    if (typeof value !== 'string' || !value.trim()) return undefined;
    const matches = characters.filter(row => row.name.trim() === value.trim());
    if (matches.length !== 1 || !matches[0].characterId) throw new Error(`势力管理身份「${value}」无法唯一解析，快照未创建。`);
    refs.add(matches[0].characterId);
    return matches[0].characterId;
  };
  const resolvedLeaderId = faction.leaderCharacterId || legacyIdentity(faction.leader);
  const resolvedOwnerId = faction.ownerCharacterId || legacyIdentity((faction as any).owner);
  const resolvedControllerId = faction.controllerCharacterId || legacyIdentity((faction as any).controller);
  const memberCharacterSnapshots: Character[] = [];
  if (refs.size > 500) throw new Error('单个初始势力快照最多包含 500 名可解析成员；请先精简成员范围。');
  for (const ref of [...refs].sort()) {
    const character = byId.get(ref);
    if (!character) throw new Error(`势力成员或管理身份引用 ${ref} 无法解析，快照未创建。`);
    memberCharacterSnapshots.push(clone(character));
  }
  const snapshotNameOwners = new Map<string, string>();
  for (const character of memberCharacterSnapshots) {
    const normalizedName = character.name.trim();
    const existingId = snapshotNameOwners.get(normalizedName);
    if (existingId && existingId !== character.characterId) {
      throw new Error(`初始势力快照引用角色姓名「${normalizedName}」不唯一，无法安全重绑定到新世界。`);
    }
    snapshotNameOwners.set(normalizedName, character.characterId!);
  }
  const techniqueLibrary = Array.isArray(input.techniqueLibrary) ? input.techniqueLibrary : [];
  const referencedTechniqueDefinitionIds = new Set<string>();
  for (const character of memberCharacterSnapshots) {
    const rawSkills = Array.isArray(character.skills) ? character.skills as unknown[] : [];
    let abilities: ReturnType<typeof normalizeAbilityList>;
    try {
      abilities = normalizeAbilityList(rawSkills, 0);
    } catch {
      throw new Error('初始势力成员功法定义引用格式无效，快照未创建。');
    }
    const normalizedById = new Map(abilities.map(ability => [ability.id, ability] as const));
    for (const rawValue of rawSkills) {
      if (!rawValue || typeof rawValue !== 'object' || Array.isArray(rawValue)) continue;
      const raw = rawValue as Record<string, unknown>;
      const hasRawReference = raw.definitionId !== undefined || raw.definitionVersion !== undefined;
      if (!hasRawReference) continue;
      const normalized = typeof raw.id === 'string' ? normalizedById.get(raw.id) : undefined;
      if (typeof raw.definitionId !== 'string' || !raw.definitionId.trim()
        || typeof raw.definitionVersion !== 'number' || !Number.isSafeInteger(raw.definitionVersion) || raw.definitionVersion < 1
        || !normalized || !isTechniqueProgressionCategory(normalized.category)) {
        throw new Error('初始势力成员功法定义引用格式无效，快照未创建。');
      }
    }
    for (const ability of abilities) {
      if (!isTechniqueProgressionCategory(ability.category)) continue;
      const hasReference = ability.definitionId !== undefined || ability.definitionVersion !== undefined;
      if (!hasReference) continue; // legacy technique rows remain on their existing compatibility path.
      let definition: TechniqueDefinitionRecord | null = null;
      try {
        definition = resolveAndValidateTechniqueAbilityReference(techniqueLibrary, ability);
      } catch {
        throw new Error('初始势力成员功法缺少可解析的权威定义引用，快照未创建。');
      }
      if (!definition) throw new Error('初始势力成员功法缺少可解析的权威定义引用，快照未创建。');
      referencedTechniqueDefinitionIds.add(definition.definitionId);
    }
  }
  const techniqueDefinitions = techniqueLibrary
    .filter(definition => referencedTechniqueDefinitionIds.has(definition.definitionId))
    .sort((a, b) => a.definitionId.localeCompare(b.definitionId) || a.definitionVersion - b.definitionVersion)
    .map(definition => clone(definition));
  if (techniqueDefinitions.length > 5_000) {
    throw new Error('初始势力快照功法定义版本数量超过安全上限。');
  }
  const capturedDefinitionKeys = new Set<string>();
  for (const definition of techniqueDefinitions) {
    const key = `${definition.definitionId}@${definition.definitionVersion}`;
    if (capturedDefinitionKeys.has(key)) throw new Error('初始势力快照功法定义存在重复版本。');
    capturedDefinitionKeys.add(key);
  }
  for (const definitionId of referencedTechniqueDefinitionIds) {
    if (!techniqueDefinitions.some(definition => definition.definitionId === definitionId)) {
      throw new Error(`初始势力成员功法定义 ${definitionId} 缺少完整版本历史，快照未创建。`);
    }
  }
  for (const definition of techniqueDefinitions) {
    const errors = validateTechniqueDefinitionRecord(definition);
    if (errors.length) throw new Error(`初始势力功法定义无效：${errors.join('；')}`);
  }
  const factionData = clone(faction) as Faction & { roleAssignments?: SnapshotFactionRoleAssignment[]; initialSnapshot?: unknown };
  delete factionData.initialSnapshot;
  factionData.memberCharacterIds = [...new Set([...(factionData.memberCharacterIds || []), ...nameToId.values()])].sort();
  factionData.leaderCharacterId = resolvedLeaderId;
  factionData.ownerCharacterId = resolvedOwnerId;
  factionData.controllerCharacterId = resolvedControllerId;
  const payload = {
    schemaVersion: 1 as const,
    sourceFactionId: faction.id,
    capturedAtHours: input.capturedAtHours,
    capturedWorldVersion: input.capturedWorldVersion,
    faction: factionData as Omit<Faction, 'initialSnapshot'>,
    memberCharacterSnapshots,
    ...(techniqueDefinitions.length ? { techniqueDefinitions } : {}),
  };
  const snapshotHash = hash(payload);
  return { ...payload, snapshotId: `initial-faction:${faction.id}:${input.capturedAtHours}:${snapshotHash}`, snapshotHash };
}

export function validateInitialFactionSnapshot(value: unknown): { ok: boolean; snapshot?: InitialFactionSnapshotV1; error?: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, error: '初始势力快照结构无效。' };
  const row = value as InitialFactionSnapshotV1;
  if (row.schemaVersion !== 1 || typeof row.snapshotId !== 'string' || !row.snapshotId.trim()
    || typeof row.sourceFactionId !== 'string' || !row.sourceFactionId.trim()
    || !Number.isSafeInteger(row.capturedAtHours) || row.capturedAtHours < 0
    || !Number.isSafeInteger(row.capturedWorldVersion) || row.capturedWorldVersion < 0
    || !row.faction || typeof row.faction !== 'object' || row.faction.id !== row.sourceFactionId
    || !Array.isArray(row.memberCharacterSnapshots) || row.memberCharacterSnapshots.length > 500
    || typeof row.snapshotHash !== 'string' || !/^[a-f0-9]{8}$/u.test(row.snapshotHash)) {
    return { ok: false, error: '初始势力快照字段或版本无效。' };
  }
  if (row.techniqueDefinitions !== undefined) {
    if (!Array.isArray(row.techniqueDefinitions) || row.techniqueDefinitions.length > 5_000) {
      return { ok: false, error: '初始势力快照功法定义库无效。' };
    }
    const definitionKeys = new Set<string>();
    for (const definition of row.techniqueDefinitions) {
      const errors = validateTechniqueDefinitionRecord(definition);
      const key = `${definition.definitionId}@${definition.definitionVersion}`;
      if (errors.length || definitionKeys.has(key)) {
        return { ok: false, error: '初始势力快照功法定义存在无效或重复版本。' };
      }
      definitionKeys.add(key);
    }
    for (const character of row.memberCharacterSnapshots) {
      const rawSkills = Array.isArray(character.skills) ? character.skills as unknown[] : [];
      let abilities: ReturnType<typeof normalizeAbilityList>;
      try {
        abilities = normalizeAbilityList(rawSkills, 0);
      } catch {
        return { ok: false, error: '初始势力成员功法定义引用格式无效。' };
      }
      const normalizedById = new Map(abilities.map(ability => [ability.id, ability] as const));
      for (const rawValue of rawSkills) {
        if (!rawValue || typeof rawValue !== 'object' || Array.isArray(rawValue)) continue;
        const raw = rawValue as Record<string, unknown>;
        const hasRawReference = raw.definitionId !== undefined || raw.definitionVersion !== undefined;
        if (!hasRawReference) continue;
        const normalized = typeof raw.id === 'string' ? normalizedById.get(raw.id) : undefined;
        if (typeof raw.definitionId !== 'string' || !raw.definitionId.trim()
          || typeof raw.definitionVersion !== 'number' || !Number.isSafeInteger(raw.definitionVersion) || raw.definitionVersion < 1
          || !normalized || !isTechniqueProgressionCategory(normalized.category)) {
          return { ok: false, error: '初始势力成员功法定义引用格式无效。' };
        }
      }
      for (const ability of abilities) {
        if (!isTechniqueProgressionCategory(ability.category)) continue;
        if (ability.definitionId === undefined && ability.definitionVersion === undefined) continue;
        try {
          if (!resolveAndValidateTechniqueAbilityReference(row.techniqueDefinitions, ability)) {
            return { ok: false, error: '初始势力成员功法定义引用缺失。' };
          }
        } catch {
          return { ok: false, error: '初始势力成员功法定义引用无效。' };
        }
      }
    }
  }
  const payload = {
    schemaVersion: 1 as const, sourceFactionId: row.sourceFactionId, capturedAtHours: row.capturedAtHours,
    capturedWorldVersion: row.capturedWorldVersion, faction: row.faction, memberCharacterSnapshots: row.memberCharacterSnapshots,
    ...(row.techniqueDefinitions !== undefined ? { techniqueDefinitions: row.techniqueDefinitions } : {}),
  };
  if (hash(payload) !== row.snapshotHash || row.snapshotId !== `initial-faction:${row.sourceFactionId}:${row.capturedAtHours}:${row.snapshotHash}`) {
    return { ok: false, error: '初始势力快照哈希不匹配，拒绝使用已变化的数据。' };
  }
  const ids = new Set<string>();
  const names = new Map<string, string>();
  for (const character of row.memberCharacterSnapshots) {
    if (!character || typeof character.characterId !== 'string' || !character.characterId.trim()
      || typeof character.name !== 'string' || !character.name.trim() || ids.has(character.characterId)) {
      return { ok: false, error: '初始势力成员快照存在缺失或重复身份。' };
    }
    const normalizedName = character.name.trim();
    const existingId = names.get(normalizedName);
    if (existingId && existingId !== character.characterId) {
      return { ok: false, error: '初始势力快照引用角色姓名不唯一，无法安全重绑定。' };
    }
    ids.add(character.characterId);
    names.set(normalizedName, character.characterId);
  }
  const snapshotOrganizationStructure = (row.faction as Faction & { organizationStructure?: { equityHoldings?: unknown } }).organizationStructure;
  if (snapshotOrganizationStructure?.equityHoldings !== undefined && !Array.isArray(snapshotOrganizationStructure.equityHoldings)) {
    return { ok: false, error: '初始势力快照股权持有人结构无效。' };
  }
  const rawSnapshotCharacterEquityHoldings = snapshotOrganizationStructure?.equityHoldings;
  const characterEquityHolderIds = Array.isArray(rawSnapshotCharacterEquityHoldings)
    ? rawSnapshotCharacterEquityHoldings.flatMap((holding: any) => {
      if (holding?.holderKind !== 'character') return [];
      return typeof holding.holderId === 'string' && holding.holderId.trim() ? [holding.holderId] : [''];
    })
    : [];
  if (characterEquityHolderIds.some(id => !id)) {
    return { ok: false, error: '初始势力快照含有无效的角色股权持有人身份。' };
  }
  const referenced = new Set<string>([
    ...characterEquityHolderIds,
    ...(row.faction.memberCharacterIds || []),
    ...((row.faction.roleAssignments || []).map(role => role.characterId)),
    ...((row.faction.applications || []).map(application => application.characterId)),
    ...(((row.faction as any).jobApplications || []).map((application: any) => application.characterId)),
    ...((row.faction.enrollments || []).map(enrollment => enrollment.characterId)),
    ...[row.faction.leaderCharacterId, row.faction.ownerCharacterId, row.faction.controllerCharacterId].filter((id): id is string => typeof id === 'string' && !!id),
  ]);
  if ([...referenced].some(id => !ids.has(id))) return { ok: false, error: '初始势力快照含有未捕获的成员身份引用。' };
  return { ok: true, snapshot: clone(row) };
}

export function remapInitialFactionSnapshotReferences(snapshot: InitialFactionSnapshotV1, characters: readonly Character[]): Omit<Faction, 'initialSnapshot'> {
  const validation = validateInitialFactionSnapshot(snapshot);
  if (!validation.ok || !validation.snapshot) throw new Error(validation.error || '初始势力快照无效。');
  const mapping = new Map<string, string>();
  for (const source of validation.snapshot.memberCharacterSnapshots) {
    const matches = characters.filter(row => row.name.trim() === source.name.trim() && !!row.characterId);
    if (matches.length !== 1) throw new Error(`初始势力成员「${source.name}」在新世界模板中无法唯一绑定，拒绝生成错误成员关系。`);
    mapping.set(source.characterId!, matches[0].characterId!);
  }
  const faction = clone(validation.snapshot.faction) as Faction;
  const remap = (id: string | undefined): string | undefined => id ? mapping.get(id) : undefined;
  const sourceIds = Array.isArray(faction.memberCharacterIds) ? faction.memberCharacterIds : [];
  faction.memberCharacterIds = sourceIds.map(id => remap(id)).filter((id): id is string => !!id);
  faction.roleAssignments = (faction.roleAssignments || []).map(row => {
    const characterId = remap(row.characterId);
    if (!characterId) throw new Error(`势力职位「${row.title}」无法绑定到新世界角色。`);
    return { ...row, characterId };
  });
  faction.applications = (faction.applications || []).map(row => {
    const characterId = remap(row.characterId);
    if (!characterId) throw new Error(`势力申请记录无法绑定到新世界角色。`);
    return { ...row, characterId };
  });
  (faction as any).jobApplications = ((faction as any).jobApplications || []).map((row: any) => {
    const characterId = remap(row.characterId);
    if (!characterId) throw new Error('求职申请记录无法绑定到新世界角色。');
    // Employer review evidence is bound to the source world's Character/Faction
    // identities and world version. A copied template must re-review the remapped
    // application instead of inheriting a stale invitation or eligibility verdict.
    return { ...row, characterId, factionId: faction.id, employerReview: undefined, interviewInvitation: undefined };
  });
  faction.enrollments = (faction.enrollments || []).map(row => {
    const characterId = remap(row.characterId);
    if (!characterId) throw new Error(`势力学员记录无法绑定到新世界角色。`);
    return { ...row, characterId };
  });
  faction.leaderCharacterId = remap(faction.leaderCharacterId);
  faction.ownerCharacterId = remap(faction.ownerCharacterId);
  faction.controllerCharacterId = remap(faction.controllerCharacterId);
  const organizationStructure = (faction as Faction & { organizationStructure?: { equityHoldings?: unknown } }).organizationStructure;
  if (Array.isArray(organizationStructure?.equityHoldings)) {
    (faction as Faction & { organizationStructure?: unknown }).organizationStructure = {
      ...organizationStructure,
      equityHoldings: organizationStructure.equityHoldings.map((holding: any) => {
        if (holding?.holderKind !== 'character') return holding;
        const holderId = remap(holding.holderId);
        if (!holderId) throw new Error('势力角色股权持有人无法绑定到新世界角色。');
        return { ...holding, holderId };
      }),
    };
  }
  return faction as Omit<Faction, 'initialSnapshot'>;
}

export function templateCharacterFromSnapshot(character: Character): {
  name: string; gender: string; age: number; height: string; bodyType: string; charm: number;
  cultivationLevelName: string; description: string; personalityTraitsText: string; motivation: string;
  isProtagonist: false; identity: string; relationships: []; characterSnapshot: Character;
} {
  return {
    name: character.name, gender: character.gender, age: Math.max(1, Math.round(character.age || 18)),
    height: character.height || '175cm', bodyType: character.bodyType || '普通', charm: character.charm || 40,
    cultivationLevelName: character.combatStats?.cultivationLevel?.name || '凡人',
    description: character.description || '', personalityTraitsText: character.personalityTraitsText || '',
    motivation: character.motivation || '', isProtagonist: false, identity: '初始势力成员快照', relationships: [],
    characterSnapshot: clone(character),
  };
}

/** Removes a revoked snapshot binding from saved template records without touching unrelated template content. */
export function revokeInitialFactionSnapshotBinding<T>(value: T, snapshotId: string): T {
  const copy = clone(value);
  const stripTemplate = (template: any) => {
    if (!template || typeof template !== 'object' || !Array.isArray(template.factions)) return;
    template.factions = template.factions.map((faction: any) => {
      if (!faction || faction.initialSnapshot?.snapshotId !== snapshotId) return faction;
      const next = { ...faction };
      delete next.initialSnapshot;
      return next;
    });
  };
  if (copy && typeof copy === 'object' && 'template' in (copy as any)) stripTemplate((copy as any).template);
  else stripTemplate(copy as any);
  return copy;
}
