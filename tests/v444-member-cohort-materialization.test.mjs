import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import Module from 'node:module';

const require = createRequire(import.meta.url);
const cohortRules = require('../.test-build/domain/factionCohortRules.js');
const membershipRules = require('../.test-build/domain/factionMembershipRules.js');
const { SkillType, MaleBodyType } = require('../.test-build/types.js');
const { CHARM_RULES_V1, LIFESPAN_RULES_V1 } = require('../.test-build/domain/numericRulePack.js');

const factionId = 'faction:v444:north-government';
const countryId = 'country:v444:north';
const actorId = 'char_controller_v444_0001';
const positionId = 'position:v444:supervisor';
const worldEventId = 'evt:v444:member-cohort-created';
const aptitudeKeys = [
  'cultivation', 'spirit', 'enlightenment', 'strength', 'agility', 'constitution', 'charm',
  'goldAffinity', 'woodAffinity', 'waterAffinity', 'fireAffinity', 'earthAffinity', 'windAffinity', 'thunderAffinity',
];
const combatKeys = [
  'enlightenment', 'strength', 'agility', 'constitution',
  'goldControl', 'woodControl', 'waterControl', 'fireControl', 'earthControl', 'windControl', 'thunderControl',
];
const membershipPolicy = membershipRules.createDefaultFactionMembershipPolicy({
  programKind: 'generic-member',
});
const aptitudeDistribution = Object.fromEntries(aptitudeKeys.map(key => [
  key, Object.fromEntries(Array.from({ length: 6 }, (_, tier) => [String(tier), tier === 1 ? 1 : 0])),
]));
const combatDistribution = Object.fromEntries(combatKeys.map(key => [key, { '1:0': 1 }]));
const skills = [];
const professions = [];
const profile = {
  profileId: 'member-profile:v444:001',
  count: 1,
  sourceEventId: 'evt:v444:member-profile-source',
  createdAtWorldHours: 1,
  gender: '男性',
  ageInDays: 7200,
  charmValue: 32,
  bodyType: MaleBodyType.NORMAL,
  cultivationTier: 1,
  cultivationSubTier: 0,
  spiritTier: 1,
  spiritSubTier: 0,
  combatStats: Object.fromEntries(combatKeys.map(key => [key, { tier: 1, subTier: 0 }])),
  aptitudes: Object.fromEntries(aptitudeKeys.map(key => [key, 1])),
  skillsAssessed: true,
  skills,
  professionsAssessed: true,
  professions,
  employmentContractsAssessed: true,
  employmentContracts: [{
    id: 'profession:v444:employment:001',
    name: '档案管理员',
    description: '负责整理组织的公共档案。',
    type: SkillType.LIFE,
    tier: 2,
    annualSalary: 36_000,
    employerName: '北境政府',
    employerFactionId: factionId,
    jobOpeningId: 'job-opening:v444:archives',
    contractStatus: 'active',
    salaryLastSettledAtHours: 10,
    salaryFractionalRemainder: 0.25,
    schedule: {
      priority: 3,
      blocks: [{
        daysOfWeek: [0, 2, 4],
        startHour: 9,
        endHour: 17,
        activity: '整理行政档案',
        location: { countryName: '北境共和国', cityName: '未登记' },
      }],
    },
  }],
  membershipTier: 1,
  membershipStatus: 'active',
  joinedAtHours: 10,
  membershipSnapshot: {
    highestTierAttained: 1,
    updatedAtHours: 10,
    contributionPoints: 10,
    lifetimeSpend: 0,
    serviceHours: 0,
    attendanceCount: 0,
    qualificationEvidence: {},
    contributionReceipts: [{
      receiptId: 'member-receipt:v444:001',
      kind: 'manual',
      contributionPoints: 10,
      currencyAmount: 0,
      serviceHours: 0,
      attendanceCount: 0,
      occurredAtHours: 10,
      sourceId: 'evt:v444:contribution:001',
      description: '已核验的成员服务贡献记录。',
    }],
    cohortContributionReceiptIds: ['member-receipt:v444:001'],
  },
  positionId,
  positionSnapshot: {
    roleKind: 'supervisor',
    title: '北境事务主管',
    assignedAtHours: 10,
    source: 'migration',
    organizationPositionTier: 2,
    highestOrganizationPositionTier: 2,
    organizationPositionPolicyVersion: 1,
    organizationPositionContributionPoints: 0,
    organizationPositionServiceHours: 0,
    organizationPositionAttendanceCount: 0,
  },
  organizationUnitFactionId: factionId,
  characterSnapshot: {
    description: '在北境边境长大的组织成员，长期参与城防与行政工作。',
    personalityTraitsText: '谨慎、守信、务实。',
    motivation: '希望通过组织服务改善边境居民生活。',
    preferences: {
      text: '偏好安静的居住环境与规律作息。',
      isLocked: true,
    },
    lifespanBonusDays: 7_300,
    lifeSupportHistory: [{
      id: 'life-support:v444:001',
      occurredAtHours: 10,
      action: 'cultivation',
      description: '依据已记录的延寿修炼记录。',
    }],
    activeTechniqueLoadout: {
      schemaVersion: 1, killing: [], movement: [], defense: [], auxiliary: [], secretArt: [],
    },
    territorialAffiliations: [],
    height: '175cm',
    location: { countryName: '北境共和国', cityName: '未登记' },
    assets: {
      currency: 0, realEstate: [], businesses: [], stocks: [], vehicles: [],
      specialVehicles: [], ownedFactions: [], knowledgeReserve: [],
    },
    equipment: {},
    inventoryItems: [],
  },
};
const cohort = {
  schemaVersion: 1,
  rulesetId: cohortRules.FACTION_COHORT_RULESET_V1.id,
  cohortId: 'member-cohort:v444:north:001',
  factionId,
  organizationUnitFactionId: factionId,
  programKind: 'generic-member',
  memberKind: 'ordinary',
  count: 1,
  genderDistribution: { 男性: 1, 女性: 0, 未知: 0 },
  membershipTierDistribution: { '1': 1, '2': 0, '3': 0, '4': 0, '5': 0 },
  membershipStatusDistribution: { active: 1, suspended: 0 },
  joinedAtHoursDistribution: { '10': 1 },
  unassessedJoinedAtCount: 0,
  cultivationTierDistribution: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [String(i), i === 1 ? 1 : 0])),
  spiritTierDistribution: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [String(i), i === 1 ? 1 : 0])),
  combatStatDistribution: combatDistribution,
  ageInDaysDistribution: { '7200': 1 },
  unassessedAgeCount: 0,
  charmValueDistribution: { '32': 1 },
  unassessedCharmCount: 0,
  skillProfileDistribution: [{ profileId: 'skill-profile:v444:empty', count: 1, skills }],
  unassessedSkillProfileCount: 0,
  professionProfileDistribution: [{ profileId: 'profession-profile:v444:empty', count: 1, professions }],
  unassessedProfessionProfileCount: 0,
  individualizationProfiles: [profile],
  unprofiledIndividualizationCount: 0,
  aptitudeTierDistribution: aptitudeDistribution,
  positionDistribution: [{
    positionId,
    titleSnapshot: '北境事务主管',
    organizationUnitFactionId: factionId,
    count: 1,
  }],
  unassignedPositionCount: 0,
  contributionPointsTotal: 10,
  contributionReceipts: [{
    receiptId: 'member-receipt:v444:001',
    sourceEventId: 'evt:v444:contribution:001',
    contributionPoints: 10,
    occurredAtWorldHours: 10,
    description: '已核验的成员服务贡献记录。',
  }],
  startedAtWorldHours: 1,
  updatedAtWorldHours: 10,
  updatedByCharacterId: actorId,
  sourceEventId: worldEventId,
  revision: 1,
};
const worldErrors = cohortRules.validateMemberCohort(cohort, {
  hostFactionId: factionId,
  factionIds: new Set([factionId]),
  membershipPolicy,
});
assert.equal(worldErrors.ok, true, worldErrors.errors.join(';'));
const reduced = cohortRules.decrementMemberCohortForMaterialization({
  cohort,
  profileId: profile.profileId,
  factionIds: new Set([factionId]),
  membershipPolicy,
  occurredAtWorldHours: 20,
  updatedByCharacterId: actorId,
  sourceEventId: 'evt:v444:decrement-check',
});
assert.equal(reduced.cohort, null, 'materializing the sole member removes the empty cohort');
assert.equal(reduced.removedCount, 1);

const faction = {
  id: factionId,
  name: '北境政府',
  tier: 2,
  description: '北境根法域治理机关。',
  leader: '',
  controllerCharacterId: actorId,
  ownerCharacterId: actorId,
  members: [],
  memberCharacterIds: [],
  roleAssignments: [],
  membershipPolicy,
  membershipRecords: [],
  memberCohorts: [structuredClone(cohort)],
  assets: {},
  diplomacy: [],
};
const countriesFixture = [{
  id: countryId,
  name: '北境共和国',
  description: '',
  factions: [faction],
  cities: [],
}];
const actor = {
  characterId: actorId,
  name: '北境授权掌控者',
  gender: '男性',
  lifeStatus: 'alive',
};
let countries = structuredClone(countriesFixture);
let characters = [actor];
let cards = {};
let worldVersion = 4;
let gameTimeInHours = 20;
let failWorldSet = false;
const completed = new Map();
let commandTypes = [];
let characterWrites = 0;
let inventories = {};

const useWorldStore = {
  getState: () => ({
    countries,
    cultivationSystemMap: undefined,
    async _internal_setCountries(next) {
      if (failWorldSet) throw new Error('MOCK_WORLD_WRITE_FAILED');
      countries = structuredClone(next);
      worldVersion += 1;
    },
  }),
};
const useGameStore = {
  getState: () => ({ worldVersion, gameTimeInHours }),
};
const useCharacterStore = {
  getState: () => ({
    getAllCharacters: () => characters,
    sanitizeAndCalculateStats(input) {
      return {
        ...input,
        charm: Math.round(
          CHARM_RULES_V1.maleBaseByAptitude[input.combatStats?.charmAptitude?.tier || 1]
          + Math.min(CHARM_RULES_V1.maleCultivationCap,
            (input.combatStats?.cultivationLevel?.tier || 0) * CHARM_RULES_V1.maleCultivationPerTier)
          + (CHARM_RULES_V1.maleBodyBonus[input.bodyType] || 0)),
        lifespanDays: Math.floor(LIFESPAN_RULES_V1.baseDays
          + ((input.combatStats?.cultivationLevel?.tier || 0) >= 2
            ? (LIFESPAN_RULES_V1.bonusYearsByCultivationTier[input.combatStats.cultivationLevel.tier] || 0) * LIFESPAN_RULES_V1.daysPerYear : 0)
          + (input.lifespanBonusDays || 0)),
        combatStats: input.combatStats,
      };
    },
    _internal_addOrUpdateCharacter(input) {
      const row = this.sanitizeAndCalculateStats(input, {});
      if (characters.some(character => character.name === row.name || character.characterId === row.characterId)) {
        throw new Error('MOCK_DUPLICATE_CHARACTER');
      }
      characters = [...characters, row];
      characterWrites += 1;
    },
  }),
};
const useCharacterInventoryStore = {
  getState: () => ({ inventories }),
  setState(next) { inventories = next.inventories; },
};
const useEroticStatusStore = {
  getState: () => ({
    upsertCard(card) { cards = { ...cards, [card.name]: card }; },
  }),
};
const findWorldFactionLocations = (inputWorld, factionKey) => {
  const results = [];
  for (const country of inputWorld) {
    for (const row of country.factions || []) {
      if (!factionKey || row.id === factionKey) results.push({ faction: row, country, isRootRegion: true });
    }
    for (const city of country.cities || []) for (const row of city.factions || []) {
      if (!factionKey || row.id === factionKey) results.push({ faction: row, country, city, isRootRegion: false });
    }
  }
  return results;
};
const mapWorldFactions = (inputWorld, mapper) => inputWorld.map(country => ({
  ...country,
  factions: (country.factions || []).map(faction => mapper(faction, { faction, country, isRootRegion: true })),
  cities: (country.cities || []).map(city => ({
    ...city,
    factions: (city.factions || []).map(faction => mapper(faction, { faction, country, city, isRootRegion: false })),
  })),
}));
const assignFactionRole = (current, character, roleKind, title, assignedAtHours, source, options = {}) => {
  const roleAssignments = [...(current.roleAssignments || [])];
  const next = {
    characterId: character.characterId,
    characterName: character.name,
    roleKind,
    title,
    ...(assignedAtHours !== undefined ? { assignedAtHours } : {}),
    source,
  };
  const index = roleAssignments.findIndex(row => row.characterId === character.characterId && row.roleKind === roleKind);
  if (index >= 0) roleAssignments[index] = next;
  else roleAssignments.push(next);
  const membership = roleKind === 'member' || options.membershipEffect !== 'preserve';
  return {
    ...current,
    roleAssignments,
    members: membership ? [...new Set([...(current.members || []), character.name])] : [...(current.members || [])],
    memberCharacterIds: membership ? [...new Set([...(current.memberCharacterIds || []), character.characterId])] : [...(current.memberCharacterIds || [])],
  };
};
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === '../stores/useCharacterStore') return { useCharacterStore };
  if (request === '../stores/useCharacterInventoryStore') return { useCharacterInventoryStore };
  if (request === '../stores/useWorldStore') return { useWorldStore };
  if (request === '../stores/useGameStore') return { useGameStore };
  if (request === '../stores/useEroticStatusStore') return {
    useEroticStatusStore,
    createEmptyEroticCard: (name, values = {}) => ({ name, ...values }),
  };
  if (request === '../domain/worldTerritory') return { findWorldFactionLocations, mapWorldFactions };
  if (request === '../domain/factionIdentityRules') return { assignFactionRole };
  if (request === '../domain/characterIdentityRules') return {
    assertUniqueCharacterDisplayName(rows, name) {
      const normalized = String(name).trim().toLocaleLowerCase();
      if (!normalized || rows.some(row => row.name.trim().toLocaleLowerCase() === normalized)) {
        throw new Error('MOCK_DUPLICATE_DISPLAY_NAME');
      }
      return String(name).trim();
    },
  };
  if (request === '../domain/characterIdentity') return {
    createCharacterId: () => 'char_materialized_v444_0001',
    isValidCharacterId: value => typeof value === 'string' && /^char_[A-Za-z0-9_-]{8,80}$/.test(value),
  };
  if (request === '../domain/aptitudeRules') return { calculateAptitudeDerivedEP: () => 0 };
  if (request === './systemCalculator') return {
    calculateLifespan: character => Math.floor(LIFESPAN_RULES_V1.baseDays + (character.lifespanBonusDays || 0)),
    getEPForTier: (tier, subTier) => tier * 100 + subTier * 10,
    generateTieredStatName: (tier, subTier) => tier === 0 ? '未入阶' : `${tier}阶${subTier}`,
  };
  if (request === './authoritativeMutation') return {
    async executeAuthoritativeMutation(input) {
      commandTypes.push(input.commandType);
      const prior = completed.get(input.commandId);
      if (prior) return structuredClone(prior);
      assert.equal(input.actorId, actorId);
      assert.equal(input.expectedWorldVersion, worldVersion);
      assert.equal(input.commandType, 'faction.cohort.member.materialize');
      const before = {
        countries: structuredClone(countries),
        characters: structuredClone(characters),
        cards: structuredClone(cards),
        inventories: structuredClone(inventories),
        worldVersion,
        characterWrites,
      };
      try {
        const value = await input.mutate();
        completed.set(input.commandId, structuredClone(value));
        return structuredClone(value);
      } catch (error) {
        countries = before.countries;
        characters = before.characters;
        cards = before.cards;
        inventories = before.inventories;
        worldVersion = before.worldVersion;
        characterWrites = before.characterWrites;
        throw error;
      }
    },
  };
  return originalLoad.call(this, request, parent, isMain);
};

try {
  const source = readFileSync(new URL('../services/factionCohortMaterializationService.ts', import.meta.url), 'utf8');
  const cohortPanel = readFileSync(new URL('../components/FactionMemberCohortPanel.tsx', import.meta.url), 'utf8');
  const factionScreen = readFileSync(new URL('../components/FactionScreen.tsx', import.meta.url), 'utf8');
  for (const selector of [
    'selectMemberCohortIndividuals', 'minimumAgeInDays', 'minimumCharmValueByGender',
    'minimumCharmAptitudeByGender', 'minimumAptitudes', 'minimumCombatStats',
    'requiredSkills', 'requiredProfessions', 'membershipStatuses', 'minimumJoinedAtHours',
    'positionIds', 'organizationUnitFactionIds',
  ]) assert.ok(cohortPanel.includes(selector), `V444 member screen missing selection field ${selector}`);
  assert.ok(cohortPanel.includes('materializeMemberCohortIndividual'));
  assert.ok(cohortPanel.includes('profile.count !== 1'));
  assert.ok(factionScreen.includes('<FactionMemberCohortPanel'));
  const ts = require('typescript');
  const mismatchMarker = "throw new Error('FACTION_MEMBER_COHORT_CHARACTER_VALUE_SNAPSHOT_READBACK_MISMATCH');";
  const diagnosticSource = source.replace(mismatchMarker, `console.error('V444 snapshot mismatch fields', {
    description: [character.description, snapshot?.description],
    personalityTraitsText: [character.personalityTraitsText, snapshot?.personalityTraitsText],
    motivation: [character.motivation, snapshot?.motivation],
    preferences: [character.preferences, expectedPreferences],
    height: [character.height, snapshot?.height],
    lifespanDays: [character.lifespanDays, character.ageInDays],
    lifespanBonusDays: [character.lifespanBonusDays, snapshot?.lifespanBonusDays],
    lifeSupportHistory: [character.lifeSupportHistory, snapshot?.lifeSupportHistory],
    activeMethodIds: [
      character.activeCultivationMethodId, snapshot?.activeCultivationMethodId,
      character.activeSpiritMethodId, snapshot?.activeSpiritMethodId,
      character.activeDefenseTechniqueId, snapshot?.activeDefenseTechniqueId,
      character.activeMovementTechniqueId, snapshot?.activeMovementTechniqueId,
    ],
    activeTechniqueLoadout: [character.activeTechniqueLoadout, snapshot?.activeTechniqueLoadout],
    territorialAffiliations: [character.territorialAffiliations, snapshot?.territorialAffiliations],
    location: [character.location, snapshot?.location],
    professionQualifications: [character.professionQualifications, normalizedProfessionQualifications],
    professions: [character.professions, normalizedEmploymentContracts],
    objectEquality: {
      preferences: JSON.stringify(character.preferences) === JSON.stringify(expectedPreferences),
      lifeSupportHistory: JSON.stringify(character.lifeSupportHistory) === JSON.stringify(snapshot?.lifeSupportHistory),
      activeTechniqueLoadout: JSON.stringify(character.activeTechniqueLoadout) === JSON.stringify(normalizeTechniqueLoadout(snapshot?.activeTechniqueLoadout, profile.skills, {
        activeCultivationMethodId: snapshot?.activeCultivationMethodId,
        activeDefenseTechniqueId: snapshot?.activeDefenseTechniqueId,
        activeMovementTechniqueId: snapshot?.activeMovementTechniqueId,
      })),
      territorialAffiliations: JSON.stringify(character.territorialAffiliations || []) === JSON.stringify(snapshot?.territorialAffiliations),
      professionQualifications: JSON.stringify(character.professionQualifications || []) === JSON.stringify(normalizedProfessionQualifications),
      professions: JSON.stringify(character.professions || []) === JSON.stringify(normalizedEmploymentContracts),
    },
    conditionFlags: {
      snapshotMissing: !snapshot,
      description: character.description !== assertWorldTextAllowed(snapshot?.description || '', '角色简介'),
      personalityTraitsText: character.personalityTraitsText !== assertWorldTextAllowed(snapshot?.personalityTraitsText || '', '人物性格'),
      motivation: character.motivation !== assertWorldTextAllowed(snapshot?.motivation || '', '人物动机'),
      preferences: JSON.stringify(character.preferences) !== JSON.stringify(expectedPreferences),
      height: character.height !== snapshot?.height,
      lifespanNotAboveAge: character.lifespanDays <= character.ageInDays,
      lifespanBonusDays: character.lifespanBonusDays !== snapshot?.lifespanBonusDays,
      lifeSupportHistory: JSON.stringify(character.lifeSupportHistory) !== JSON.stringify(snapshot?.lifeSupportHistory),
      activeCultivationMethodId: character.activeCultivationMethodId !== snapshot?.activeCultivationMethodId,
      activeSpiritMethodId: character.activeSpiritMethodId !== snapshot?.activeSpiritMethodId,
      activeDefenseTechniqueId: character.activeDefenseTechniqueId !== snapshot?.activeDefenseTechniqueId,
      activeMovementTechniqueId: character.activeMovementTechniqueId !== snapshot?.activeMovementTechniqueId,
      activeTechniqueLoadout: JSON.stringify(character.activeTechniqueLoadout) !== JSON.stringify(normalizeTechniqueLoadout(snapshot?.activeTechniqueLoadout, profile.skills, {
        activeCultivationMethodId: snapshot?.activeCultivationMethodId,
        activeDefenseTechniqueId: snapshot?.activeDefenseTechniqueId,
        activeMovementTechniqueId: snapshot?.activeMovementTechniqueId,
      })),
      territorialAffiliations: snapshot?.territorialAffiliations !== undefined && JSON.stringify(character.territorialAffiliations || []) !== JSON.stringify(snapshot.territorialAffiliations),
      locationCountry: character.location.countryName !== assertWorldTextAllowed(snapshot?.location?.countryName || '未知国度', '角色国家/区域'),
      locationCity: character.location.cityName !== assertWorldTextAllowed(snapshot?.location?.cityName || '未登记', '角色城市'),
      professionQualifications: JSON.stringify(character.professionQualifications || []) !== JSON.stringify(normalizedProfessionQualifications),
      professions: JSON.stringify(character.professions || []) !== JSON.stringify(normalizedEmploymentContracts),
    },
    normalizedText: {
      description: [snapshot?.description, snapshot ? assertWorldTextAllowed(snapshot.description, '角色简介') : undefined],
      personalityTraitsText: [snapshot?.personalityTraitsText, snapshot ? assertWorldTextAllowed(snapshot.personalityTraitsText, '人物性格') : undefined],
      motivation: [snapshot?.motivation, snapshot ? assertWorldTextAllowed(snapshot.motivation, '人物动机') : undefined],
      locationCountry: [snapshot?.location?.countryName, snapshot ? assertWorldTextAllowed(snapshot.location?.countryName || '未知国度', '角色国家/区域') : undefined],
      locationCity: [snapshot?.location?.cityName, snapshot ? assertWorldTextAllowed(snapshot.location?.cityName || '未登记', '角色城市') : undefined],
    },
    professionsJson: {
      actual: JSON.stringify(character.professions),
      expected: JSON.stringify(normalizedEmploymentContracts),
    },
    lifeSupportHistoryJson: {
      actual: JSON.stringify(character.lifeSupportHistory),
      expected: JSON.stringify(snapshot?.lifeSupportHistory),
    },
  });
  throw new Error('FACTION_MEMBER_COHORT_CHARACTER_VALUE_SNAPSHOT_READBACK_MISMATCH');`);
  assert.ok(diagnosticSource !== source, 'test diagnostic must instrument the snapshot readback assertion');
  const javascript = ts.transpileModule(diagnosticSource, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const filename = path.resolve(new URL('../.test-build/services/factionCohortMaterializationService.js', import.meta.url).pathname);
  const serviceModule = new Module(filename);
  serviceModule.filename = filename;
  serviceModule.paths = Module._nodeModulePaths(path.dirname(filename));
  serviceModule._compile(javascript, filename);
  const service = serviceModule.exports;
  assert.equal(cohortRules.validateMemberCohortCharacterSnapshot(profile.characterSnapshot, profile.ageInDays).ok, true);
  assert.ok(cohortRules.validateMemberCohortCharacterSnapshot({
    ...profile.characterSnapshot,
    inventoryItems: [{
      id: 'item:v444:forbidden',
      name: '克鲁苏禁用内容',
      description: '不允许进入世界数据。',
    }],
  }, profile.ageInDays).errors.includes('CHARACTER_SNAPSHOT_INVENTORY_ITEM_TEXT_FORBIDDEN'));
  assert.ok(cohortRules.validateMemberCohortCharacterSnapshot({
    ...profile.characterSnapshot,
    assets: {
      ...profile.characterSnapshot.assets,
      businesses: [{
        id: 'asset:v444:forbidden', name: '克鲁苏禁用内容',
        description: '禁用资产描述', tier: 1, rarityTier: 1, value: 0, annualIncome: 0,
      }],
    },
  }, profile.ageInDays).errors.includes('CHARACTER_SNAPSHOT_ASSET_TEXT_FORBIDDEN'));
  assert.ok(cohortRules.validateMemberCohortCharacterSnapshot({
    ...profile.characterSnapshot,
    inventoryItems: [{
      id: 'item:v444:effect-forbidden',
      name: '正常物品名称',
      description: '正常物品说明。',
      effects: { sceneText: '该物品带有克鲁苏相关的禁用描写。' },
    }],
  }, profile.ageInDays).errors.includes('CHARACTER_SNAPSHOT_CONTENT_FORBIDDEN'),
  'nested Item effects and metadata must not bypass the global world-content scanner');

  const output = await service.materializeMemberCohortIndividual({
    factionId,
    cohortId: cohort.cohortId,
    profileId: profile.profileId,
    actorCharacterId: actorId,
    displayName: '北境事务主管甲',
    requestId: 'request:v444:materialize:001',
  });
  const materializedProfileCharacter = characters.find(row =>
    row.characterId === (output.characterId || output.character?.characterId));
  assert.ok(materializedProfileCharacter, 'materialization must insert exactly one Character through the existing CharacterStore path');
  assert.equal(materializedProfileCharacter.description, '在北境边境长大的组织成员，长期参与城防与行政工作。');
  assert.equal(materializedProfileCharacter.personalityTraitsText, '谨慎、守信、务实。');
  assert.equal(materializedProfileCharacter.motivation, '希望通过组织服务改善边境居民生活。');
  assert.equal(materializedProfileCharacter.charm, 32);
  assert.equal(materializedProfileCharacter.height, '175cm');
  assert.deepEqual(materializedProfileCharacter.activeTechniqueLoadout, profile.characterSnapshot.activeTechniqueLoadout);
  assert.deepEqual(materializedProfileCharacter.territorialAffiliations, []);
  assert.deepEqual(materializedProfileCharacter.preferences, {
    text: '偏好安静的居住环境与规律作息。',
    isLocked: true,
  });
  assert.equal(materializedProfileCharacter.lifespanDays, 43_800,
    'total lifespan is derived by the existing numeric lifespan rule, not supplied as a new formula');
  assert.equal(materializedProfileCharacter.lifespanBonusDays, 7_300);
  assert.deepEqual(materializedProfileCharacter.lifeSupportHistory, profile.characterSnapshot.lifeSupportHistory);

  assert.equal(output.characterId, 'char_materialized_v444_0001');
  assert.equal(output.membershipId, 'membership:cohort:char-materialized-v444-0001');
  assert.equal(output.remainingCohortCount, 0);
  assert.equal(characterWrites, 1);
  assert.equal(characters.length, 2);
  assert.deepEqual(inventories[output.characterId], []);
  assert.ok(characters.some(row => row.characterId === output.characterId));
  const hostAfter = findWorldFactionLocations(countries, factionId)[0].faction;
  assert.equal(hostAfter.memberCohorts.length, 0);
  assert.equal(hostAfter.membershipRecords.length, 1);
  assert.equal(hostAfter.membershipRecords[0].characterId, output.characterId);
  assert.equal(hostAfter.membershipRecords[0].status, 'active');
  assert.equal(hostAfter.membershipRecords[0].contributionPoints, 10);
  assert.equal(hostAfter.membershipRecords[0].contributionReceipts.length, 1);
  assert.equal(hostAfter.memberCohorts.length, 0,
    'the selected individual must no longer remain in a cohort');
  assert.equal(hostAfter.membershipRecords[0].contributionPoints, 10);
  assert.equal(countries[0].factions[0].memberCohorts?.length || 0, 0);
  assert.ok(hostAfter.roleAssignments.some(row => row.characterId === output.characterId && row.roleKind === 'member'));
  assert.ok(hostAfter.roleAssignments.some(row => row.characterId === output.characterId
    && row.roleKind === 'supervisor' && row.title === '北境事务主管'));
  assert.equal(hostAfter.memberCohorts.reduce((sum, row) => sum + row.contributionPointsTotal, 0), 0,
    'a migrated member receipt cannot remain in the Cohort aggregate after its B-layer ledger is restored');
  assert.equal(hostAfter.memberCohorts.flatMap(row => row.contributionReceipts)
    .some(row => row.receiptId === 'member-receipt:v444:001'), false);
  const created = characters.find(row => row.characterId === output.characterId);
  assert.deepEqual(created.professions, profile.employmentContracts,
    'the active C-layer employment contract, salary settlement cursor and work schedule must survive B-layer materialization');
  assert.equal(created.professions[0].contractStatus, 'active');
  assert.equal(created.professions[0].employerFactionId, factionId);
  assert.equal(created.professions[0].salaryFractionalRemainder, 0.25);
  assert.equal(created.professionQualifications.length, 0);
  assert.deepEqual(created.relationships, [],
    'materialization must not invent interpersonal relationships from aggregate demographics');
  assert.deepEqual(created.affinities, []);
  assert.equal(created.location.countryName, '北境共和国');
  assert.equal(created.location.cityName, '未登记');
  assert.equal(commandTypes.length, 1);

  // Idempotent replay must not create a second Character or decrement the cohort again.
  const replay = await service.materializeMemberCohortIndividual({
    factionId,
    cohortId: cohort.cohortId,
    profileId: profile.profileId,
    actorCharacterId: actorId,
    displayName: '北境事务主管甲',
    requestId: 'request:v444:materialize:001',
  });
  assert.deepEqual(replay, output);
  assert.equal(characterWrites, 1);
  assert.equal(characters.length, 2);
  assert.equal(commandTypes.length, 2,
    'the command boundary may be reached again, but its durable idempotency projection prevents writes');

  const unassessedEmploymentProfile = { ...profile, employmentContractsAssessed: undefined, employmentContracts: undefined };
  const unassessedEmploymentCohort = {
    ...cohort,
    individualizationProfiles: [unassessedEmploymentProfile],
  };
  countries = [{
    ...countriesFixture[0],
    factions: [{ ...faction, memberCohorts: [unassessedEmploymentCohort] }],
  }];
  characters = [actor];
  inventories = {};
  cards = {};
  worldVersion = 15;
  characterWrites = 0;
  await assert.rejects(service.materializeMemberCohortIndividual({
    factionId,
    cohortId: unassessedEmploymentCohort.cohortId,
    profileId: unassessedEmploymentProfile.profileId,
    actorCharacterId: actorId,
    displayName: '未核实雇佣关系成员',
    requestId: 'request:v444:employment-unassessed',
  }), /EMPLOYMENT_CONTRACT_SNAPSHOT_REQUIRED/);
  assert.equal(characters.length, 1);
  assert.equal(characterWrites, 0);
  assert.deepEqual(inventories, {});
  assert.equal(findWorldFactionLocations(countries, factionId)[0].faction.memberCohorts[0].count, 1);

  // Student members have a separate Faction.enrollments record and annual
  // study quota. The conversion must migrate that exact record, not reset it
  // or infer it from B-layer membership.
  const schoolPolicy = membershipRules.createDefaultFactionMembershipPolicy({
    programKind: 'school-student',
  });
  const studentProfileBase = {
    ...profile,
    profileId: 'member-profile:v444:student:001',
    sourceEventId: 'evt:v444:student-profile-source',
    positionId: null,
    positionSnapshot: undefined,
    organizationUnitFactionId: factionId,
  };
  const studentCohort = {
    ...cohort,
    cohortId: 'member-cohort:v444:student:001',
    programKind: 'school-student',
    memberKind: 'student',
    individualizationProfiles: [studentProfileBase],
    positionDistribution: [],
    unassignedPositionCount: 1,
  };
  const studentFaction = {
    ...faction,
    membershipPolicy: schoolPolicy,
    memberCohorts: [studentCohort],
    membershipRecords: [],
    enrollments: [],
  };
  countries = [{ ...countriesFixture[0], factions: [studentFaction] }];
  characters = [actor];
  inventories = {};
  cards = {};
  worldVersion = 20;
  characterWrites = 0;
  const beforeMissingStudentEnrollment = {
    countries: structuredClone(countries),
    characters: structuredClone(characters),
    inventories: structuredClone(inventories),
    worldVersion,
    characterWrites,
  };
  await assert.rejects(service.materializeMemberCohortIndividual({
    factionId,
    cohortId: studentCohort.cohortId,
    profileId: studentProfileBase.profileId,
    actorCharacterId: actorId,
    displayName: '缺少课程档案的学员',
    requestId: 'request:v444:student-enrollment-missing',
  }), /STUDENT_ENROLLMENT_SNAPSHOT_REQUIRED/);
  assert.deepEqual(countries, beforeMissingStudentEnrollment.countries);
  assert.deepEqual(characters, beforeMissingStudentEnrollment.characters);
  assert.deepEqual(inventories, beforeMissingStudentEnrollment.inventories);
  assert.equal(worldVersion, beforeMissingStudentEnrollment.worldVersion);
  assert.equal(characterWrites, beforeMissingStudentEnrollment.characterWrites);

  const studentProfile = {
    ...studentProfileBase,
    enrollmentSnapshot: { annualStudyYear: 0, annualStudyTierUsed: 12 },
  };
  const studentCohortWithEnrollment = {
    ...studentCohort,
    individualizationProfiles: [studentProfile],
  };
  countries = [{
    ...countriesFixture[0],
    factions: [{ ...studentFaction, memberCohorts: [studentCohortWithEnrollment] }],
  }];
  const studentOutput = await service.materializeMemberCohortIndividual({
    factionId,
    cohortId: studentCohortWithEnrollment.cohortId,
    profileId: studentProfile.profileId,
    actorCharacterId: actorId,
    displayName: '课程额度保留学员',
    requestId: 'request:v444:student-enrollment-preserved',
  });
  const studentHostAfter = findWorldFactionLocations(countries, factionId)[0].faction;
  assert.deepEqual(studentHostAfter.enrollments, [{
    characterId: studentOutput.characterId,
    joinedAtHours: studentProfile.joinedAtHours,
    annualStudyYear: 0,
    annualStudyTierUsed: 12,
  }], 'school enrollment and consumed study quota must be migrated exactly');
  assert.equal(studentHostAfter.memberCohorts.length, 0);
  assert.ok(studentHostAfter.membershipRecords.some(row => row.characterId === studentOutput.characterId));

  // Missing snapshots fail closed before either store is changed.
  const beforeFailure = {
    countries: structuredClone(countries),
    characters: structuredClone(characters),
    inventories: structuredClone(inventories),
    worldVersion,
    characterWrites,
  };
  const invalidProfile = { ...profile, bodyType: undefined };
  countries = [{
    ...countries[0],
    factions: [{
      ...hostAfter,
      memberCohorts: [{
        ...cohort,
        count: 1,
        individualizationProfiles: [invalidProfile],
      }],
    }],
  }];
  const invalidSnapshotError = await assert.rejects(service.materializeMemberCohortIndividual({
    factionId,
    cohortId: cohort.cohortId,
    profileId: profile.profileId,
    actorCharacterId: actorId,
    displayName: '缺失体型快照者',
    requestId: 'request:v444:missing-snapshot',
  }));
  assert.match(String(invalidSnapshotError), /BODY_TYPE_SNAPSHOT_REQUIRED/);
  assert.equal(characters.length, beforeFailure.characters.length);
  assert.equal(characterWrites, beforeFailure.characterWrites);

  // A partial base Skill must not be silently widened into a different
  // AbilityRecord during CharacterStore normalization. The aggregate can
  // retain it for query/legacy purposes, but materialization fails closed.
  const partialTechniqueSkill = {
    id: 'ability:v444:partial-technique',
    name: '北境基础心法',
    description: '用于测试完整 AbilityRecord 的规范化边界。',
    type: SkillType.CULTIVATION,
    tier: 1,
    subTier: 0,
    currentEP: 100,
    category: 'technique',
    subCategory: '主修心法',
  };
  const partialProfile = { ...profile, skills: [partialTechniqueSkill] };
  const partialCohort = {
    ...cohort,
    skillProfileDistribution: [{
      profileId: 'skill-profile:v444:partial-technique',
      count: 1,
      skills: [partialTechniqueSkill],
    }],
    unassessedSkillProfileCount: 0,
    individualizationProfiles: [partialProfile],
  };
  const factionWithPartialSkill = {
    ...faction,
    memberCohorts: [partialCohort],
  };
  countries = [{ ...countriesFixture[0], factions: [factionWithPartialSkill] }];
  const beforeNonCanonicalAbility = {
    characters: structuredClone(characters),
    inventories: structuredClone(inventories),
    countries: structuredClone(countries),
    worldVersion,
    characterWrites,
  };
  await assert.rejects(service.materializeMemberCohortIndividual({
    factionId,
    cohortId: partialCohort.cohortId,
    profileId: partialProfile.profileId,
    actorCharacterId: actorId,
    displayName: '非规范功法快照者',
    requestId: 'request:v444:noncanonical-ability',
  }), /CANONICAL_ABILITY_RECORD_SNAPSHOTS/);
  assert.deepEqual(characters, beforeNonCanonicalAbility.characters);
  assert.deepEqual(inventories, beforeNonCanonicalAbility.inventories);
  assert.deepEqual(countries, beforeNonCanonicalAbility.countries);
  assert.equal(worldVersion, beforeNonCanonicalAbility.worldVersion);
  assert.equal(characterWrites, beforeNonCanonicalAbility.characterWrites);

  // A late world-store failure rolls back the previously written Character and
  // any other stores under the same outer transaction.
  countries = structuredClone(countriesFixture);
  characters = [actor];
  worldVersion = 10;
  characterWrites = 0;
  cards = {};
  inventories = {};
  failWorldSet = true;
  await assert.rejects(service.materializeMemberCohortIndividual({
    factionId,
    cohortId: cohort.cohortId,
    profileId: profile.profileId,
    actorCharacterId: actorId,
    displayName: '回滚验证者',
    requestId: 'request:v444:rollback-check',
  }), /MOCK_WORLD_WRITE_FAILED/);
  assert.equal(characters.length, 1);
  assert.equal(characterWrites, 0);
  assert.deepEqual(inventories, {});
  assert.equal(findWorldFactionLocations(countries, factionId)[0].faction.memberCohorts[0].count, 1);
  assert.equal(worldVersion, 10);
  failWorldSet = false;

  const serviceSource = readFileSync(new URL('../services/factionCohortMaterializationService.ts', import.meta.url), 'utf8');
  const panelSource = readFileSync(new URL('../components/FactionMemberCohortPanel.tsx', import.meta.url), 'utf8');
  assert.ok(/description:\s*[\w$.]+\.description/.test(serviceSource));
  assert.ok(/personalityTraitsText:\s*[\w$.]+\.personalityTraitsText/.test(serviceSource));
  assert.ok(/motivation:\s*[\w$.]+\.motivation/.test(serviceSource));
  assert.ok(/preferences:\s*\{\s*\.\.\.[\w$.]+\.preferences/.test(serviceSource));
  assert.ok(serviceSource.includes('calculateLifespan(candidate)'),
    'the existing numeric rule pack must derive total lifespan from the preserved inputs');
  assert.ok(/lifeSupportHistory:\s*(?:structuredClone\()?[\w$.]+\.lifeSupportHistory/.test(serviceSource));
  assert.ok(serviceSource.includes('COHORT_CHARACTER_SNAPSHOT_REQUIRED'));
  assert.ok(serviceSource.includes('COHORT_CHARACTER_CHARM_VALUE_UNASSESSED'));
  for (const guard of [
    'COHORT_CHARACTER_AGE_UNASSESSED',
    'COHORT_CHARACTER_PROGRESSION_UNASSESSED',
    'COHORT_CHARACTER_SKILLS_OR_PROFESSIONS_UNASSESSED',
    'COHORT_CHARACTER_APTITUDE_UNASSESSED',
    'COHORT_CHARACTER_COMBAT_STATS_UNASSESSED',
  ]) assert.ok(serviceSource.includes(guard), `materializer missing fail-closed guard ${guard}`);
  assert.ok(serviceSource.includes('COHORT_CHARACTER_PROFILE_READBACK_MISMATCH'));
  assert.ok(serviceSource.includes('profile.employmentContractsAssessed !== true'));
  assert.ok(serviceSource.includes('normalizedEmploymentContracts'));
  assert.ok(serviceSource.includes('FACTION_MEMBER_COHORT_STUDENT_ENROLLMENT_SNAPSHOT_REQUIRED'));
  assert.ok(serviceSource.includes('annualStudyTierUsed'));
  assert.ok(panelSource.includes('employmentContractsAssessed'));
  assert.ok(panelSource.includes('学员课程额度'));
  assert.ok(panelSource.includes('独立雇佣合同'));
  assert.ok(serviceSource.includes('normalizeAbilityList(profile.skills'),
    'the Character conversion must preserve complete canonical AbilityRecord data or fail closed');
  assert.ok(serviceSource.includes('CANONICAL_ABILITY_RECORD_SNAPSHOTS'));
  assert.ok(serviceSource.includes('validateTerritorialAffiliationWorldReferences'),
    'A-layer territorial identity must reference real world territories/Factions');
  assert.ok(serviceSource.includes('activeTechniqueLoadout')
    && serviceSource.includes('territorialAffiliations'),
    'active technique selections and A-layer identity must be restored and read back');
  assert.ok(!serviceSource.includes('lifespanDays: 36500'),
    'materialization must not invent a fixed Character lifespan');
  assert.ok(!serviceSource.includes('charm: profile.charmValue ?? 0'),
    'unassessed Charm must not be silently converted into real zero Charm');
  for (const required of [
    '人物背景说明', '性格特征', '人生动机', '偏好设置',
    '寿命/延寿历史', '寿命按现有数值规则计算',
  ]) assert.ok(panelSource.includes(required), `materialization UI missing ${required}`);
  assert.ok(panelSource.includes('preferencesIsLocked'));
  assert.ok(panelSource.includes('保留人物偏好锁定状态'));
  assert.ok(panelSource.includes('isLocked: draft.preferencesIsLocked'),
    'the existing Character preference lock flag must not be reset during materialization');
  assert.ok(panelSource.includes('characterProfileDraft'));
  for (const required of [
    'activeTechniqueLoadoutJson', 'territorialAffiliationsJson',
    'activeCultivationMethodId', 'activeSpiritMethodId',
    'activeDefenseTechniqueId', 'activeMovementTechniqueId',
  ]) assert.ok(panelSource.includes(required), `materialization UI missing runtime snapshot field ${required}`);
  assert.ok(panelSource.includes('characterSnapshot = {') && panelSource.includes('characterSnapshot,'),
    'the submitted snapshot must include the authored profile fields rather than display-only inputs');
  console.log('V444 MemberCohort single-person materialization, B membership restoration, C appointment readback, one-person decrement, idempotency and cross-store rollback — PASS');
} finally {
  Module._load = originalLoad;
}
