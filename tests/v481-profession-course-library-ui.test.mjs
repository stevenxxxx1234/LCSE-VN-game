import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const panel=readFileSync(new URL('../components/ProfessionCourseLibraryPanel.tsx',import.meta.url),'utf8');
const professionPanel=readFileSync(new URL('../components/ProfessionDefinitionLibraryPanel.tsx',import.meta.url),'utf8');
const store=readFileSync(new URL('../stores/useWorldStore.ts',import.meta.url),'utf8');
const rules=readFileSync(new URL('../domain/professionCourseCatalog.ts',import.meta.url),'utf8');

assert.ok(professionPanel.includes("import ProfessionCourseLibraryPanel from './ProfessionCourseLibraryPanel'"));
assert.ok(professionPanel.includes('setCourseLibraryVisible(true)'));
assert.ok(professionPanel.includes('<ProfessionCourseLibraryPanel onClose='));
for(const method of [
 'createProfessionCourseDefinition','createProfessionCourseDefinitionsBulk',
 'updateProfessionCourseDefinition','duplicateProfessionCourseDefinition','retireProfessionCourseDefinition',
])assert.ok(panel.includes(method),method);
assert.ok(panel.includes('MAX_PROFESSION_COURSE_BULK_CREATE_V1'));
assert.ok(panel.includes('createCoursesBulk({'));
assert.ok(panel.includes('definitions,'));
assert.ok(panel.includes('newProfession.courseIds.includes(id)'));
assert.ok(panel.includes('批量课程 ID 重复'));
assert.ok(panel.includes('批量创建（单次事务，最多 100 项）'));
for(const field of [
 'professionDefinitionId','professionDefinitionVersion','careerTrack','courseKind','minimumCareerGrade',
 'skillNodeIds','requiredQualificationIds','prerequisiteCourseIds','requiredBookIds','requiredToolIds',
 'requiredFacilityIds','durationWorldHours','enrollmentCapacity','minimumInstructorCount',
 'deliveryModes','assessmentPolicy','learningObjectives',
])assert.ok(panel.includes(field),field);
for(const label of [
 '职业课程定义库','全部课程类型','课程结构 JSON','创建课程定义（draft，不开课）',
 '尚未在该职业定义中登记此课程 ID','请先在对应职业定义的“课程 ID”列表中登记该课程 ID','复制为新课程','课程定义不执行开课、报名或技能授予',
 '现有势力 Learning Offer 的学费和学习流程保持独立',
])assert.ok(panel.includes(label),label);
assert.ok(panel.includes('validateProfessionCourseLibraryStateV1'));
assert.ok(panel.includes('Array.isArray(library.records) ? library.records.length : 0'));
assert.ok(!panel.includes('bulkCreateCourses = useWorldStore'));
assert.ok(panel.includes('resolveCurrentProfessionCourseCatalogV1'));
assert.ok(panel.includes('filterProfessionCourseCatalogV1'));
assert.ok(panel.includes('event.stopPropagation(); onClose();'));
assert.ok(store.includes('commitProfessionCourseLibraryMutation'));
assert.ok(!panel.includes('set({ professionCourseLibrary'));
assert.ok(!panel.includes('studyFactionOffer('));
assert.ok(rules.includes('ACTIVATION_REQUIRES_DELIVERY_GATE'));
assert.ok(rules.includes('PREREQUISITE_CYCLE'));
console.log('V481 profession course browser library, exact profession binding and no-direct-delivery boundary — PASS');
