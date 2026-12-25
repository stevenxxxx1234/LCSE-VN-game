import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const panel=readFileSync(new URL('../components/ProfessionDefinitionLibraryPanel.tsx',import.meta.url),'utf8');
const rules=readFileSync(new URL('../domain/professionDefinitionCatalog.ts',import.meta.url),'utf8');
for(const key of [
 'qualificationIdsDraft','entryQualificationIdsDraft','entrySkillNodeIdsDraft',
 'prerequisiteProfessionIdsDraft','toolIdsDraft','facilityIdsDraft','courseIdsDraft',
 'bookIdsDraft','jobProfileIdsDraft','minimumAptitudeTierDraft','minimumCultivationTierDraft',
]) assert.ok(panel.includes(key),key);
for(const key of [
 'qualificationIds,','requiredQualificationIds,','requiredSkillNodeIds: [...entrySkillNodeIdsDraft]',
 'prerequisiteProfessionDefinitionIds: parseIdList(prerequisiteProfessionIdsDraft)',
 'toolIds: parseIdList(toolIdsDraft)','facilityIds: parseIdList(facilityIdsDraft)',
 'courseIds: parseIdList(courseIdsDraft)','bookIds: parseIdList(bookIdsDraft)',
 'jobProfileIds: parseIdList(jobProfileIdsDraft)',
]) assert.ok(panel.includes(key),key);
assert.ok(panel.includes('function parseIdList(value: string): string[]'));
assert.ok(panel.includes('职业定义关联的资格 ID'));
assert.ok(panel.includes('准入所需资格 ID'));
assert.ok(panel.includes('准入所需技能节点'));
assert.ok(panel.includes('最低资质阶位'));
assert.ok(panel.includes('最低修为阶位'));
assert.ok(panel.includes('validateProfessionDefinitionLibraryStateV1'));
assert.ok(rules.includes('ENTRY_QUALIFICATION_UNBOUND'));
assert.ok(rules.includes('ENTRY_SKILL_UNBOUND'));
assert.ok(rules.includes('MINIMUM_APTITUDE'));
assert.ok(rules.includes('MINIMUM_CULTIVATION_TIER'));
console.log('V472 profession admission qualification, prerequisite, aptitude and resource reference editing — PASS');

assert.ok(panel.includes(String.raw`/[\\n、,，;；]+/u`) === false,
  'the parser must split real newlines rather than the literal backslash+n characters');
assert.ok(panel.includes(String.raw`/[\n、,，;；]+/u`));
assert.ok(panel.includes('setEntrySkillNodeIdsDraft(ids => ids.filter(id => id !== nodeId))'));
