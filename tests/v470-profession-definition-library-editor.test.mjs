import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const panel = readFileSync(new URL('../components/ProfessionDefinitionLibraryPanel.tsx', import.meta.url), 'utf8');
const screen = readFileSync(new URL('../components/FactionScreen.tsx', import.meta.url), 'utf8');
const store = readFileSync(new URL('../stores/useWorldStore.ts', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../domain/professionDefinitionLibrary.ts', import.meta.url), 'utf8');

assert.ok(screen.includes("import ProfessionDefinitionLibraryPanel from './ProfessionDefinitionLibraryPanel'"));
assert.ok(screen.includes('setProfessionLibraryVisible(true)'));
assert.ok(screen.includes('<ProfessionDefinitionLibraryPanel onClose='));
assert.ok(panel.includes('resolveCurrentProfessionDefinitionCatalogV1'));
assert.ok(panel.includes('filterProfessionDefinitionCatalogV1'));
assert.ok(panel.includes("setTrackFilter('life')"));
assert.ok(panel.includes("setTrackFilter('cultivation')"));
assert.ok(panel.includes("femaleFilter === 'female'"));
assert.ok(panel.includes('showRetired'));
assert.ok(panel.includes('createProfessionDefinitionsBulk') || panel.includes('bulkCreate({'));
assert.ok(panel.includes('原子批量创建模板'));
assert.ok(panel.includes('duplicateDefinition({'));
assert.ok(panel.includes('updateDefinition({'));
assert.ok(panel.includes('retireDefinition({'));
assert.ok(panel.includes('退役（保留历史）'));
assert.ok(panel.includes('definitionVersion: selected.definitionVersion + 1'));
assert.ok(panel.includes("source: 'manual'"));
assert.ok(panel.includes('professionDefinitionLibrary'));
assert.ok(panel.includes('careerTierCap'));
assert.ok(panel.includes('privateServicePolicy'));
assert.ok(panel.includes('AI 生成/完善提案入口尚未接入'));
assert.ok(!panel.includes('setProfessionDefinitionLibrary'));
assert.ok(!panel.includes('_internal_setCountries'));
assert.ok(rules.includes('createProfessionDefinitionsBulkV1'));
console.log('V470 Profession Definition Library editor navigation, filters, versioned edits and atomic batch UI contract — PASS');

assert.ok(panel.includes('validateProfessionDefinitionLibraryStateV1'));
assert.ok(panel.includes('validationErrors.length > 0'));
assert.ok(panel.includes('try {\n      const base = filterProfessionDefinitionCatalogV1'));

assert.ok(panel.includes('ProfessionSkillNodeV1'));
assert.ok(panel.includes('ABILITY_CATEGORY_CATALOG'));
assert.ok(panel.includes('skillNodesDraft'));
assert.ok(panel.includes('const addSkillNode ='));
assert.ok(panel.includes('const removeSkillNode ='));
assert.ok(panel.includes('const updateSkillNode ='));
assert.ok(panel.includes('skillTree: { nodes: structuredClone(skillNodesDraft) }'));
assert.ok(panel.includes('skillCategory?.maxTier'));
assert.ok(panel.includes('prerequisiteNodeIds'));
assert.ok(panel.includes("skillCategoryId = selected?.careerTrack === 'life' ? 'life_profession' : 'cultivation_profession'"));
