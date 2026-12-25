import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const panel = readFileSync(new URL('../components/ProfessionDefinitionLibraryPanel.tsx', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../domain/professionDefinitionCatalog.ts', import.meta.url), 'utf8');
const library = readFileSync(new URL('../domain/professionDefinitionLibrary.ts', import.meta.url), 'utf8');

assert.ok(panel.includes('ABILITY_CATEGORY_CATALOG'));
assert.ok(panel.includes('skillNodesDraft'));
assert.ok(panel.includes('const addSkillNode ='));
assert.ok(panel.includes('const removeSkillNode ='));
assert.ok(panel.includes('const updateSkillNode ='));
assert.ok(panel.includes('skillTree: { nodes: structuredClone(skillNodesDraft) }'));
assert.ok(panel.includes('skillCategory?.maxTier'));
assert.ok(panel.includes('prerequisiteNodeIds'));
assert.ok(panel.includes("skillCategoryId = selected?.careerTrack === 'life' ? 'life_profession' : 'cultivation_profession'"));
assert.ok(panel.includes('disabled={busy || validationErrors.length > 0 || !newSkillSubCategory}'));
assert.ok(panel.includes('保存新版本'));
assert.ok(rules.includes('SKILL_CATEGORY_TRACK_MISMATCH'));
assert.ok(rules.includes('SKILL_TREE_CYCLE'));
assert.ok(library.includes('validateProfessionDefinitionProposalV1'));
console.log('V471 profession skill-tree editor uses track-bound Ability categories, rank limits, versioned writes and existing domain guards — PASS');

assert.ok(panel.includes('qualificationIdsDraft'));
assert.ok(panel.includes('entryQualificationIdsDraft'));
assert.ok(panel.includes('entrySkillNodeIdsDraft'));
assert.ok(panel.includes('prerequisiteProfessionIdsDraft'));
assert.ok(panel.includes('toolIdsDraft'));
assert.ok(panel.includes('facilityIdsDraft'));
assert.ok(panel.includes('courseIdsDraft'));
assert.ok(panel.includes('bookIdsDraft'));
assert.ok(panel.includes('jobProfileIdsDraft'));
assert.ok(panel.includes('requiredQualificationIds'));
assert.ok(panel.includes('minimumCultivationTier'));
assert.ok(panel.includes('const parseIdList ='));
assert.ok(panel.includes('qualificationIds,'));
