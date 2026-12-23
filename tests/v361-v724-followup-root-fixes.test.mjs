import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const world = require(path.resolve('.test-build/domain/worldTerritory.js'));
const graph = require(path.resolve('.test-build/domain/worldGraphRules.js'));

const legacy = [{ id: 'legacy-country', name: '旧国', description: '', cities: [{ id: 'legacy-city', name: '旧城', description: '', population: 1, factions: [] }] }];
assert.deepEqual(world.allWorldFactions(legacy), [], 'legacy Country without root factions remains valid');
assert.ok(!Object.hasOwn(world.mapWorldFactions(legacy, row => row)[0], 'factions'), 'legacy Country does not gain an empty root-faction field');

const rootFaction = { id: 'gov-root', name: '华夏共和国', tier: 12, description: '国家政权', leader: '', members: [], assets: {}, diplomacy: [] };
const provinceFaction = { id: 'gov-province', name: '华夏省政务厅', tier: 4, description: '', leader: '', members: [], assets: {}, diplomacy: [] };
const graphInput = [{ id: 'cn-root', name: '华夏地域国家地域', description: '', level: '国家', factions: [rootFaction], cities: [
  { id: 'province', name: '华夏省', description: '', population: 1, factions: [provinceFaction], parentRegionId: 'cn-root', level: '省', depth: 1 },
  { id: 'city', name: '华夏市', description: '', population: 1, factions: [], parentRegionId: 'province', level: '城市', depth: 2 },
  { id: 'district', name: '华夏区', description: '', population: 1, factions: [], parentRegionId: 'city', level: '地区', depth: 3 },
]}];
const normalized = graph.normalizeWorldGraphIds(graphInput);
assert.equal(normalized[0].id, 'cn-root');
assert.equal(normalized[0].factions[0].id, 'gov-root', 'root-level government remains on the actual highest region');
assert.deepEqual(normalized[0].cities.map(row => [row.id, row.parentRegionId, row.depth]), [['province','cn-root',1],['city','province',2],['district','city',3]], 'all geographic descendants and parent links survive normalization');
assert.deepEqual(world.allWorldFactions(normalized).map(row => row.id).sort(), ['gov-province','gov-root'].sort());
const updated = world.mapWorldFactions(normalized, faction => ({ ...faction, description: `${faction.description}|updated` }));
assert.equal(updated[0].factions[0].description, '国家政权|updated');
assert.equal(updated[0].cities[0].factions[0].description, '|updated');
const removed = world.removeWorldFaction(updated, 'gov-root');
assert.equal(removed[0].factions.length, 0);
assert.equal(removed[0].cities[0].factions.length, 1, 'root removal leaves child organizations untouched');
assert.throws(() => graph.normalizeWorldGraphIds([{ id: 'bad-root', name: '坏地域', description: '', cities: [{ id: 'a', name: '甲', description: '', population: 1, factions: [], parentRegionId: 'b' }, { id: 'b', name: '乙', description: '', population: 1, factions: [], parentRegionId: 'a' }] }]), /循环引用/);
assert.throws(() => graph.normalizeWorldGraphIds([{ id: 'bad-root', name: '坏地域', description: '', cities: [{ id: 'orphan', name: '孤立地区', description: '', population: 1, factions: [], parentRegionId: 'missing-parent' }] }]), /不属于当前最高地域/);

const movedWithinRoot = world.moveWorldRegionSubtree(normalized, { regionId: 'city', targetCountryId: 'cn-root', targetParentRegionId: 'cn-root' });
assert.equal(movedWithinRoot[0].cities.find(row => row.id === 'city').parentRegionId, 'cn-root', 'a descendant can be reparented to the root within the same Country');
assert.equal(movedWithinRoot[0].cities.find(row => row.id === 'district').parentRegionId, 'city', 'reparenting preserves the moved subtree');
assert.equal(movedWithinRoot[0].cities.find(row => row.id === 'district').depth, 2, 'descendant depths are recalculated after reparenting');
assert.throws(() => world.moveWorldRegionSubtree(normalized, { regionId: 'province', targetCountryId: 'cn-root', targetParentRegionId: 'district' }), /自身或自己的下属/);
const movedToBranch = world.moveWorldRegionSubtree(normalized, { regionId: 'district', targetCountryId: 'cn-root', targetParentRegionId: 'province' });
assert.equal(movedToBranch[0].cities.find(row => row.id === 'district').parentRegionId, 'province');
const renamed = world.renameWorldRegion(normalized, 'province', '新省名', '新描述');
assert.equal(renamed[0].cities.find(row => row.id === 'province').name, '新省名');
assert.equal(renamed[0].cities.find(row => row.id === 'province').description, '新描述');
const noFactionRegions = [{ ...normalized[0], cities: normalized[0].cities.map(row => ({ ...row, factions: [] })) }];
const removedSubtree = world.removeWorldRegionSubtree(noFactionRegions, 'province');
assert.deepEqual(removedSubtree[0].cities, [], 'deleting a region removes the whole descendant subtree');
assert.throws(() => world.removeWorldRegionSubtree([{ ...normalized[0], cities: normalized[0].cities.map(row => row.id === 'city' ? { ...row, factions: [{ ...provinceFaction, id: 'child-blocker', name: '子地域势力' }] } : row) }], 'province'), /仍有势力登记/);


const setup = fs.readFileSync('components/SetupScreen.tsx','utf8');
const blueprint = fs.readFileSync('services/blueprints.ts','utf8');
const template = fs.readFileSync('services/templateApplier.ts','utf8');
const action = fs.readFileSync('services/actionHandler.ts','utf8');
const ai = fs.readFileSync('services/aiService.ts','utf8');
const openai = fs.readFileSync('services/openAICompatibleProvider.ts','utf8');
const gemini = fs.readFileSync('services/geminiProvider.ts','utf8');
const registry = fs.readFileSync('components/CharacterScreen.tsx','utf8');
const worldStore = fs.readFileSync('stores/useWorldStore.ts','utf8');
const factionScreen = fs.readFileSync('components/FactionScreen.tsx','utf8');
const identitySnapshot = fs.readFileSync('services/structureContractSnapshotService.ts','utf8');
const identityComparison = fs.readFileSync('domain/identityDriftComparison.ts','utf8');
const organizationAffiliation = fs.readFileSync('components/OrganizationAffiliationPanel.tsx','utf8');

assert.match(blueprint, /spiritLevelName\?: string/);
assert.match(blueprint, /preferencesText\?: string/);
for (const key of ['goldAffinityTier','woodAffinityTier','waterAffinityTier','fireAffinityTier','earthAffinityTier','windAffinityTier','thunderAffinityTier']) assert.match(blueprint, new RegExp(`${key}\\?: number`));
assert.match(setup, /cultivationDropdownOptions\(template\.cultivationRankNames/);
assert.match(setup, /spiritLevelName/);
assert.match(setup, /FemaleBodyTypeOptions/);
assert.match(setup, /MaleBodyTypeOptions/);
assert.match(setup, /preferencesText/);
assert.match(setup, /七系元素亲和/);
assert.doesNotMatch(setup, /placeholder="动机"/);
assert.match(template, /const initialDescription = \[tc\.identity/);
assert.match(template, /preferences: \{ text: \(tc\.preferencesText \|\| ''\)\.trim\(\)/);
assert.match(template, /spiritEP: getEPForTier\(spiritTier, spiritSub \|\| 1\)/);
assert.match(template, /goldAffinityAptitude: apt\(tc\.goldAffinityTier \?\? 1\)/);
assert.match(template, /const countries: Country\[\] = roots\.map\(root => \(\{/);
assert.match(template, /rootById\.set\(row\.id, cursor\)/);
assert.match(action, /mapWorldFactions\(countries/);
assert.match(factionScreen, /targetFactions\.push/);
assert.match(factionScreen, /country\.factions\.map\(migrateFaction\)/, 'legacy organization/catalog migration also processes Country root factions');
assert.match(identitySnapshot, /factions: \(country\.factions \|\| \[\]\)\.map/);
assert.match(identityComparison, /factions: sortedRows\(country\.factions \|\| \[\], row => row\.id\)/, 'identity drift comparison includes root factions');
assert.match(action, /faction\.members \|\| \[\]/);
assert.match(template, /parentRegionId: parentById\.get\(row\.id\) \|\| root\.id/);
assert.match(template, /placeTemplateFactionsOnce\(countries, factionsFromTpl\.map/);
assert.match(template, /territoryText: String\(factionTemplate\.territory \|\| ''\)\.trim\(\)/);
assert.match(worldStore, /rootFactions = \(Array\.isArray\(country\?\.factions\)/);
assert.match(organizationAffiliation, /ROOT_REGION_OPTION/);
assert.match(organizationAffiliation, /cityId: registrationCityId === ROOT_REGION_OPTION \? undefined : registrationCityId/);
assert.doesNotMatch(organizationAffiliation, /cities\[0\]\?\.id/, 'legacy organization registration must never silently default to the first city');
assert.match(organizationAffiliation, /registrationRegions\.map\(region/ , 'legacy organization registration must expose every nested region');
assert.match(factionScreen, /character\.spatialBinding\?\.administrativeLocation\?\.countryId === target\.id/, 'root deletion must protect characters through stable country identity');

assert.equal((action.match(/for \(let attempt = 1; attempt <= 5; attempt\+\+\)/g) || []).length, 2, 'normal story/interaction and cruise each use five candidate rounds');
assert.match(action, /const maxAttempts = 5/);
assert.match(action, /buildWorldContentRepairInstruction/);
assert.match(action, /buildLegacyValidatorRepairInstruction/);
assert.match(action, /validateAndSanitize\(candidate\.storySegment\.story/);
assert.match(action, /acceptedTextValidation = textValidation/);
assert.match(action, /acceptedCruiseTextValidations = new Map/);
assert.doesNotMatch(action, /const validationResult = validateAndSanitize\(nextSegment\.story\)/, 'accepted scene text is not validated a second time after the retry gate');
assert.match(action, /buildDualModeRepairInstruction/);
assert.match(action, /上一版完整响应（唯一修正基准）/);
assert.match(action, /仅修正第 \$\{failedIndex \+ 1\} 幕/);
assert.match(ai, /return await provider\.generateInitialGameData/);
assert.match(ai, /return await provider\.generateNextGameData/);
assert.match(ai, /return await provider\.generateStoryCruiseGameData/);
assert.match(openai, /deferContentValidationToCaller/);
assert.match(gemini, /deferContentValidationToCaller/);

assert.match(registry, /全选当前筛选/);
assert.match(registry, /取消全选/);
assert.match(registry, /批量启用禁止死亡/);
assert.match(registry, /批量取消禁止死亡/);
assert.match(registry, /批量启用主角专属（仅女性 NPC）/);
assert.match(registry, /批量取消主角专属/);
assert.match(registry, /isFemaleSex\(character\.gender\)/);

console.log('V361 V20.72.5 follow-up root fixes: root geography/faction identity, setup mapping, five-round incremental repair, and filtered bulk policies — PASS');
