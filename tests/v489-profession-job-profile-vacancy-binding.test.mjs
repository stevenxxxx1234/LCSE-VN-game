import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const binding = require('../.test-build/domain/professionJobProfileVacancyBinding.js');
const profession = require('../.test-build/domain/professionDefinitionLibrary.js');
const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
const library = require('../.test-build/domain/professionJobProfileLibrary.js');
const rules = require('../.test-build/domain/professionRules.js');

const seed = catalog.PROFESSION_DEFINITION_CATALOG_V1.find(row => row.id === 'profession.life.legal-services');
assert.ok(seed);
const professionId = 'profession.custom.v489-vacancy';
const profileId = 'job-profile.life.v489-vacancy';
const professionDefinition = {
  ...seed,
  id: professionId,
  definitionVersion: 1,
  jobProfileIds: [profileId],
  provenance: { sourceKind: 'player-authored', sourceId: professionId, createdUnderCatalogVersion: 1 },
};
const professionState = profession.createProfessionDefinitionV1(
  profession.createEmptyProfessionDefinitionLibraryStateV1(),
  { definition: professionDefinition, source: 'manual', createdAtWorldHours: 1 },
);
const owner = profession.resolveCurrentProfessionDefinitionCatalogV1(professionState)
  .find(row => row.id === professionId);
const profileDefinition = {
  schemaVersion: 1,
  definitionVersion: 1,
  id: profileId,
  displayName: '职业岗位标准',
  description: '用于专业岗位招聘与任职能力约束。',
  lifecycle: 'draft',
  professionDefinitionId: professionId,
  professionDefinitionVersion: 1,
  careerTrack: 'life',
  minimumCareerGrade: 1,
  skillRequirements: [],
  requiredQualificationIds: [],
  requiredCourseIds: [],
  requiredBookIds: [],
  requiredToolIds: [],
  requiredFacilityIds: [],
  responsibilities: ['履行专业岗位职责'],
  tags: ['岗位'],
  lockedFields: [
    'professionDefinitionId', 'professionDefinitionVersion', 'careerTrack',
    'minimumCareerGrade', 'skillRequirements', 'requiredQualificationIds',
    'requiredCourseIds', 'requiredBookIds', 'requiredToolIds', 'requiredFacilityIds',
  ],
  provenance: { sourceKind: 'player-authored', sourceId: profileId, catalogVersion: 1 },
};
const profileState = library.createProfessionJobProfileDefinitionV1(
  library.createEmptyProfessionJobProfileLibraryStateV1(),
  professionState,
  { definition: profileDefinition, source: 'manual', createdAtWorldHours: 2 },
);
const opening = {
  id: 'opening.life.v489',
  title: '高级法律服务岗位',
  description: '负责专业法律服务与合规工作。',
  requiredSkillCategory: 'life_profession',
  requiredSkillSubCategory: '法律服务',
  minimumSkillTier: 1,
  positionTier: 1,
  annualSalary: 90000,
  openingsRemaining: 1,
  active: true,
  professionJobProfileId: profileId,
  professionJobProfileVersion: 1,
};

const legacy = binding.inspectProfessionJobProfileVacancyBindingV1({ opening: { ...opening, professionJobProfileId: undefined, professionJobProfileVersion: undefined } });
assert.equal(legacy.status, 'UNBOUND');
assert.equal(legacy.gate, 'NOT_REQUIRED');
assert.equal(binding.validateProfessionJobProfileVacancyBindingV1({ opening: { ...opening, professionJobProfileId: undefined, professionJobProfileVersion: undefined } }).length, 0);

const noCatalog = binding.inspectProfessionJobProfileVacancyBindingV1({ opening });
assert.equal(noCatalog.status, 'UNKNOWN');
assert.equal(noCatalog.gate, 'UNKNOWN');

const resolvedDraft = binding.inspectProfessionJobProfileVacancyBindingV1({
  opening, professionJobProfileLibrary: profileState, professionDefinitionLibrary: professionState,
});
assert.equal(resolvedDraft.status, 'RESOLVED');
assert.equal(resolvedDraft.profileLifecycle, 'draft');
assert.equal(resolvedDraft.gate, 'BLOCKED');
assert.equal(resolvedDraft.reason, 'JOB_PROFILE_NOT_ACTIVE');
assert.deepEqual(binding.validateProfessionJobProfileVacancyBindingV1({
  opening, professionJobProfileLibrary: profileState, professionDefinitionLibrary: professionState,
}), []);

const partial = { ...opening, professionJobProfileVersion: undefined };
assert.equal(binding.inspectProfessionJobProfileVacancyBindingV1({
  opening: partial, professionJobProfileLibrary: profileState, professionDefinitionLibrary: professionState,
}).status, 'CONFLICT');
assert.ok(rules.validateFactionJobOpening(partial).length > 0);

const malformed = { ...opening, professionJobProfileId: 'x', professionJobProfileVersion: 0 };
assert.equal(binding.inspectProfessionJobProfileVacancyBindingV1({
  opening: malformed, professionJobProfileLibrary: profileState, professionDefinitionLibrary: professionState,
}).status, 'CONFLICT');
assert.ok(rules.validateFactionJobOpening(malformed).length > 0);

const missing = { ...opening, professionJobProfileId: 'job-profile.life.not-present', professionJobProfileVersion: 1 };
assert.equal(binding.inspectProfessionJobProfileVacancyBindingV1({
  opening: missing, professionJobProfileLibrary: profileState, professionDefinitionLibrary: professionState,
}).status, 'UNKNOWN');

const activeState = {
  ...profileState,
  revision: profileState.revision + 1,
  records: [...profileState.records, {
    schemaVersion: 1,
    recordId: profileId + '@2',
    changeKind: 'update',
    createdAtWorldHours: 3,
    definition: { ...profileDefinition, definitionVersion: 2, lifecycle: 'active' },
  }],
};
assert.deepEqual(library.validateProfessionJobProfileLibraryStateV1(activeState, professionState), []);
const active = binding.inspectProfessionJobProfileVacancyBindingV1({
  opening: { ...opening, professionJobProfileVersion: 2 },
  professionJobProfileLibrary: activeState,
  professionDefinitionLibrary: professionState,
});
assert.equal(active.status, 'RESOLVED');
assert.equal(active.gate, 'SATISFIED');
assert.equal(active.profileLifecycle, 'active');

const retiredState = {
  ...profileState,
  revision: profileState.revision + 1,
  records: [...profileState.records, {
    schemaVersion: 1,
    recordId: profileId + '@2',
    changeKind: 'retire',
    createdAtWorldHours: 3,
    definition: { ...profileDefinition, definitionVersion: 2, lifecycle: 'retired' },
  }],
};
assert.deepEqual(library.validateProfessionJobProfileLibraryStateV1(retiredState, professionState), []);
const retired = binding.inspectProfessionJobProfileVacancyBindingV1({
  opening: { ...opening, professionJobProfileVersion: 2 },
  professionJobProfileLibrary: retiredState,
  professionDefinitionLibrary: professionState,
});
assert.equal(retired.status, 'CONFLICT');
assert.equal(retired.reason, 'JOB_PROFILE_VERSION_RETIRED');

console.log('V489 legacy UNBOUND, exact profile RESOLVED, draft gate, UNKNOWN, malformed and retired CONFLICT — PASS');
