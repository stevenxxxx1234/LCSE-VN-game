import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const library = require('../.test-build/domain/techniqueLibraryRules.js');
const snapshots = require('../.test-build/domain/factionSnapshotRules.js');
const abilities = require('../.test-build/domain/abilityCatalog.js');
const generated = require('../.test-build/domain/generatedNpcTechniqueRules.js');
const { SkillType } = require('../.test-build/types.js');
function captureSnapshot(input) {
  const worldCountries = input.worldCountries || [{
    id: 'country:v510:snapshot-world', name: '初始势力快照测试世界', description: '',
    factions: [input.faction], cities: [],
  }];
  return snapshots.createInitialFactionSnapshot({ ...input, worldCountries });
}


const definition = library.buildTechniqueDefinition({
  definitionId: 'technique-definition:v510:0001',
  name: '模板携带心法',
  description: '验证势力成员快照可以携带不可变功法定义。',
  category: 'technique',
  subCategory: '主修心法',
  potentialTier: 2,
  qualityTier: 1,
  createdAtWorldHours: 0,
});
const definitionV1 = { ...definition, status: 'superseded' };
const definitionV2 = { ...definition, definitionVersion: 2, status: 'active' };
const ability = abilities.normalizeAbilityList([{
  ...definition,
  id: 'ability:v510:0001',
  type: SkillType.CULTIVATION,
  tier: 1,
  subTier: 1,
  proficiency: 0,
  currentEP: 0,
  progressionModelVersion: 2,
  source: '初始世界',
}], 0)[0];
const member = {
  characterId: 'char_v510_member',
  name: '快照成员',
  age: 27,
  gender: '男',
  skills: [ability],
};
const faction = {
  id: 'faction:v510:issuer',
  name: '模板势力',
  tier: 2,
  description: '',
  leader: member.name,
  members: [member.name],
  memberCharacterIds: [member.characterId],
  roleAssignments: [],
  applications: [],
  jobApplications: [],
  enrollments: [],
  assets: { currency: 0 },
  diplomacy: [],
};

const snapshot = captureSnapshot({
  faction,
  characters: [member],
  techniqueLibrary: [definitionV1, definitionV2],
  capturedAtHours: 120,
  capturedWorldVersion: 11,
});
assert.equal(snapshot.techniqueDefinitions.length, 2,
  'the snapshot includes the exact immutable definition referenced by a captured member skill');
assert.equal(snapshots.validateInitialFactionSnapshot(snapshot).ok, true,
  'the definition bundle is included in the snapshot hash and validates with the skill reference');

const merged = library.mergeTechniqueDefinitionSnapshotBundle([], snapshot.techniqueDefinitions);
assert.equal(merged.length, 2);
assert.equal(library.mergeTechniqueDefinitionSnapshotBundle(merged, snapshot.techniqueDefinitions).length, 2,
  'importing the same immutable bundle is idempotent');
assert.equal(
  library.mergeTechniqueDefinitionSnapshotBundle([], [definitionV1, definition])[0].status,
  'superseded',
  'duplicate snapshots captured at different world times retain the most advanced lifecycle status without treating it as content conflict',
);
assert.equal(
  library.mergeTechniqueDefinitionSnapshotBundle([definition], [definitionV1])[0].status,
  'superseded',
  'a newer snapshot advances an existing active definition to superseded',
);
assert.equal(
  library.mergeTechniqueDefinitionSnapshotBundle([definitionV1], [definition])[0].status,
  'superseded',
  'an older snapshot cannot reactivate a superseded definition',
);
assert.throws(
  () => library.mergeTechniqueDefinitionSnapshotBundle(merged, [
    { ...definitionV1, description: '冲突定义内容' },
    definitionV2,
  ]),
  /TECHNIQUE_SNAPSHOT_DEFINITION_CONTENT_CONFLICT/u,
  'an existing immutable version is never overwritten by a conflicting snapshot',
);
assert.throws(
  () => library.mergeTechniqueDefinitionSnapshotBundle(merged, [definitionV1]),
  /TECHNIQUE_SNAPSHOT_VERSION_SET_CONFLICT/u,
  'partial version histories for the same definition ID fail closed',
);

const legacyMember = {
  ...member,
  characterId: 'char_v510_legacy',
  name: '旧版成员',
  skills: [{
    id: 'ability:v510:legacy',
    type: SkillType.CULTIVATION,
    name: '旧式功法',
    description: '未携带不可变定义引用的兼容技能。',
    tier: 1,
    subTier: 1,
  }],
};
const legacyFaction = { ...faction, id: 'faction:v510:legacy', name: '旧版模板势力', leader: legacyMember.name, members: [legacyMember.name], memberCharacterIds: [legacyMember.characterId] };
const legacySnapshot = captureSnapshot({
  faction: legacyFaction,
  characters: [legacyMember],
  capturedAtHours: 120,
  capturedWorldVersion: 11,
});
assert.equal(legacySnapshot.techniqueDefinitions, undefined,
  'legacy technique rows without immutable references remain on their compatibility path');
assert.equal(snapshots.validateInitialFactionSnapshot(legacySnapshot).ok, true);
assert.deepEqual(
  generated.canonicalizeGeneratedNpcTechniqueReferences([legacyMember], [], { requireReferences: false }).errors,
  [],
  'template restore preserves unreferenced legacy technique rows instead of falsely rejecting old saves',
);
assert.throws(
  () => captureSnapshot({
    faction,
    characters: [member],
    capturedAtHours: 120,
    capturedWorldVersion: 11,
  }),
  /权威定义引用/u,
  'a snapshot with a referenced technique cannot be captured without its authoritative library',
);
assert.throws(
  () => captureSnapshot({
    faction: {
      ...faction,
      id: 'faction:v510:partial-ref',
      leader: '部分引用成员',
      members: ['部分引用成员'],
      memberCharacterIds: ['char_v510_partial'],
    },
    characters: [{ ...member, characterId: 'char_v510_partial', name: '部分引用成员', skills: [{ ...ability, definitionVersion: undefined }] }],
    techniqueLibrary: [definitionV1, definitionV2],
    capturedAtHours: 120,
    capturedWorldVersion: 11,
  }),
  /定义引用格式无效/u,
  'a partial immutable definition reference cannot be downgraded into a legacy skill row',
);


const cohortFaction = {
  ...faction,
  id: 'faction:v533:cohort-snapshot',
  name: '含 Cohort 的模板势力',
  memberCohorts: [],
  unitTemplates: [],
  unitCohorts: [],
};
const cohortSnapshot = captureSnapshot({
  faction: cohortFaction,
  characters: [member],
  techniqueLibrary: [definitionV1, definitionV2],
  capturedAtHours: 121,
  capturedWorldVersion: 12,
});
assert.deepEqual(cohortSnapshot.faction.memberCohorts, []);
assert.deepEqual(cohortSnapshot.faction.unitTemplates, []);
assert.deepEqual(cohortSnapshot.faction.unitCohorts, []);
assert.equal(snapshots.validateInitialFactionSnapshot(cohortSnapshot).ok, true,
  'the immutable faction snapshot preserves the existing aggregate cohort fields without generating soldier Characters');
assert.throws(() => captureSnapshot({
  faction: { ...cohortFaction, unitCohorts: [null] },
  characters: [member],
  techniqueLibrary: [definitionV1, definitionV2],
  capturedAtHours: 121,
  capturedWorldVersion: 12,
}), /Cohort 图谱无效/u, 'malformed UnitCohort data fails before snapshot locking');
assert.throws(() => captureSnapshot({
  faction: { ...cohortFaction, memberCohorts: null },
  characters: [member],
  techniqueLibrary: [definitionV1, definitionV2],
  capturedAtHours: 121,
  capturedWorldVersion: 12,
}), /Cohort 图谱无效/u, 'malformed MemberCohort collections fail before snapshot locking');
const factionScreen = readFileSync('components/FactionScreen.tsx', 'utf8');
assert.ok(factionScreen.includes('worldCountries: next'),
  'snapshot capture validates the complete edited world graph');
assert.ok(factionScreen.includes('techniqueLibrary: useWorldStore.getState().techniqueLibrary || []'),
  'snapshot capture receives the authoritative current technique library');
const templateApplier = readFileSync('services/templateApplier.ts', 'utf8');
const mergeAt = templateApplier.indexOf('mergeTechniqueDefinitionSnapshotBundle(');
const importAt = templateApplier.indexOf('importTechniqueDefinitionSnapshots(');
const countriesWriteAt = templateApplier.indexOf('_internal_setCountries(reconciledCountries)');
assert.ok(mergeAt >= 0 && importAt > mergeAt && countriesWriteAt > importAt,
  'template apply preflights and imports the definition bundle before mutating world countries');
assert.ok(templateApplier.includes("import { validateFactionCohortWorldGraph } from '../domain/factionCohortRules';"));
assert.ok(templateApplier.includes('function assertInitialTemplateCohortGraph('));
assert.ok(templateApplier.includes('return assertInitialTemplateCohortGraph([root]);'));
assert.ok(templateApplier.includes('return assertInitialTemplateCohortGraph(placedCountries);'));
const cohortGateAt = templateApplier.indexOf('return assertInitialTemplateCohortGraph(placedCountries);');
assert.ok(cohortGateAt >= 0 && cohortGateAt < mergeAt,
  'template Cohort graph validation runs before immutable library merge and world-store writes');
assert.ok(templateApplier.includes('canonicalizeGeneratedNpcTechniqueReferences('),
  'captured member skill snapshots are hydrated from immutable definitions before character writes');

const worldStore = readFileSync('stores/useWorldStore.ts', 'utf8');
assert.ok(worldStore.includes('importTechniqueDefinitionSnapshots: async definitions'),
  'WorldStore exposes an authoritative idempotent snapshot import action');
const commandSource = readFileSync('domain/gameCommand.ts', 'utf8');
assert.ok(commandSource.includes("'world.technique-library.snapshot-import'"),
  'the immutable library import is recorded as a typed world command');

console.log('PRE-03/V510 immutable technique snapshot bundle + PRE-07/V533 Cohort snapshot graph integrity and legacy compatibility — PASS');
