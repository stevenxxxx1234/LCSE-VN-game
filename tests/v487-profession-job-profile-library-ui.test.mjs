import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const panel=readFileSync(new URL('../components/ProfessionJobProfileLibraryPanel.tsx',import.meta.url),'utf8');
const parent=readFileSync(new URL('../components/ProfessionDefinitionLibraryPanel.tsx',import.meta.url),'utf8');
const store=readFileSync(new URL('../stores/useWorldStore.ts',import.meta.url),'utf8');
const domain=readFileSync(new URL('../domain/professionJobProfileLibrary.ts',import.meta.url),'utf8');
for(const method of ['createProfessionJobProfileDefinition','updateProfessionJobProfileDefinition','duplicateProfessionJobProfileDefinition','retireProfessionJobProfileDefinition'])assert.ok(panel.includes(method),method);
for(const field of ['professionDefinitionId','professionDefinitionVersion','careerTrack','minimumCareerGrade','skillRequirements',
 'requiredQualificationIds','requiredCourseIds','requiredBookIds','requiredToolIds','requiredFacilityIds'])assert.ok(panel.includes(field),field);
assert.ok(panel.includes('newProfession.jobProfileIds.includes(newId.trim())'));
assert.ok(panel.includes("selectedProfession?.jobProfileIds.includes(duplicateId.trim())"));
assert.ok(panel.includes('创建岗位标准（draft，不发布招聘）'));
assert.ok(panel.includes('不会创建招聘空缺、雇佣角色、工资合同或组织职位'));
assert.ok(panel.includes('resolveCurrentProfessionJobProfileCatalogV1'));
assert.ok(panel.includes('validateProfessionJobProfileLibraryStateV1'));
// V491 supersedes the earlier activation sentinel: generic editor updates cannot
// change lifecycle, while activation is a separate vacancy-scoped domain operation.
assert.ok(domain.includes('LIFECYCLE_CHANGE_REQUIRES_EXPLICIT_TRANSITION'));
assert.ok(domain.includes('ACTIVE_PROFILE_IMMUTABLE'));
assert.ok(domain.includes('export function activateProfessionJobProfileForVacancyV1('));
assert.ok(domain.includes('ACTIVATION_REQUIRES_DRAFT_OR_PROPOSED'));
assert.ok(!panel.includes('activateProfessionJobProfileForVacancyV1'));
assert.ok(parent.includes("import ProfessionJobProfileLibraryPanel from './ProfessionJobProfileLibraryPanel'"));
assert.ok(parent.includes('setJobProfileLibraryVisible(true)'));
assert.ok(parent.includes('<ProfessionJobProfileLibraryPanel onClose='));
assert.ok(store.includes('commitProfessionJobProfileLibraryMutation'));
assert.ok(!panel.includes('set({professionJobProfileLibrary'));
console.log('V487 Profession Job Profile browser editor, pre-registration gate and separation from vacancy/employment — PASS');
