import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const panel = readFileSync(new URL('../components/ProfessionQualificationLibraryPanel.tsx', import.meta.url), 'utf8');
const professionPanel = readFileSync(new URL('../components/ProfessionDefinitionLibraryPanel.tsx', import.meta.url), 'utf8');
const store = readFileSync(new URL('../stores/useWorldStore.ts', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../domain/professionQualificationRules.ts', import.meta.url), 'utf8');
const library = readFileSync(new URL('../domain/professionQualificationLibrary.ts', import.meta.url), 'utf8');

assert.ok(professionPanel.includes("import ProfessionQualificationLibraryPanel from './ProfessionQualificationLibraryPanel'"));
assert.ok(professionPanel.includes('setQualificationLibraryVisible(true)'));
assert.ok(professionPanel.includes('<ProfessionQualificationLibraryPanel onClose='));
assert.ok(panel.includes('resolveCurrentProfessionDefinitionCatalogV1'));
assert.ok(panel.includes('resolveCurrentProfessionQualificationCatalogV1'));
assert.ok(panel.includes('filterProfessionQualificationCatalogV1'));
assert.ok(panel.includes('validateProfessionQualificationLibraryStateV1'));
assert.ok(panel.includes('getProfessionQualificationReferencesV1'));
for (const method of [
  'createProfessionQualificationDefinition',
  'updateProfessionQualificationDefinition',
  'duplicateProfessionQualificationDefinition',
  'retireProfessionQualificationDefinition',
]) assert.ok(panel.includes(method), method);
for (const field of [
  'professionDefinitionId', 'minimumCareerTier', 'skillRequirements',
  'prerequisiteQualificationIds', 'requiredCourseIds', 'requiredBookIds',
  'minimumPracticeHours', 'assessmentPolicy', 'issuerPolicy', 'validityPolicy',
  'renewalPolicy', 'provenance',
]) assert.ok(panel.includes(field), field);
assert.ok(panel.includes('职业资格库校验失败'));
assert.ok(panel.includes('创建资格定义（draft，不签发）'));
assert.ok(panel.includes('不会签发、续期或吊销角色凭证'));
assert.ok(panel.includes('incomingReferences'));
assert.ok(panel.includes('definitionVersion: selected.definitionVersion + 1'));
assert.ok(panel.includes('source: \'manual\''));
assert.ok(panel.includes('event.stopPropagation(); onClose();'));
assert.ok(store.includes('commitProfessionQualificationLibraryMutation'));
assert.ok(store.includes('PROFESSION_QUALIFICATION_LIBRARY_READBACK_MISMATCH'));
assert.ok(rules.includes('evaluateProfessionQualificationEvidenceV1'));
assert.ok(rules.includes('createProfessionQualificationCredentialV1'));
assert.ok(library.includes('createProfessionQualificationDefinitionsBulkV1'));
assert.ok(!panel.includes('set({ professionQualificationLibrary'));
assert.ok(!panel.includes('createProfessionQualificationCredentialV1('));
console.log('V478 Profession Qualification browser library, versioned writes, fail-closed validation and non-issuance boundary — PASS');
