import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rules = require(path.resolve('.test-build/domain/factionOrganizationRules.js'));
const templateSource = fs.readFileSync('services/templateApplier.ts', 'utf8');
const factionService = fs.readFileSync('services/factionIdentityService.ts', 'utf8');
const factionScreen = fs.readFileSync('components/FactionScreen.tsx', 'utf8');
const characterScreen = fs.readFileSync('components/CharacterScreen.tsx', 'utf8');

const regions = [
  { id: 'country-a', name: '大玄国', cities: [{ id: 'city-a1', name: '玄京' }, { id: 'city-a2', name: '青云城' }] },
  { id: 'country-b', name: '南楚国', cities: [{ id: 'city-b1', name: '南都' }] },
  { id: 'country-c', name: '北境', cities: [{ id: 'city-c1', name: '寒州城' }] },
];

let location = rules.resolveFactionRegistrationLocation(regions, '宗门主要驻地：青云城，疆域覆盖青云城周边。');
assert.deepEqual([location.countryId, location.cityId, location.resolution], ['country-a', 'city-a2', 'city']);
location = rules.resolveFactionRegistrationLocation(regions, '南楚国范围内的组织');
assert.deepEqual([location.countryId, location.cityId, location.resolution], ['country-b', '', 'root'], 'country-level territory is registered on the actual root node');
assert.throws(() => rules.resolveFactionRegistrationLocation(regions, '南楚国/未登记城市'), /未登记的下级路径/);
assert.throws(() => rules.resolveFactionRegistrationLocation(regions, '南楚国未知城'), /未登记的下级路径/);
assert.throws(() => rules.resolveFactionRegistrationLocation(regions, '南楚国/玄京'), /不属于指定最高地域/);
assert.throws(() => rules.resolveFactionRegistrationLocation(regions, '南楚国北部地区'), /未登记的下级路径/);
location = rules.resolveFactionRegistrationLocation(regions, '势力登记：南楚国范围内的组织');
assert.deepEqual([location.countryId, location.cityId, location.resolution], ['country-b', '', 'root']);
const deepRegions = [{ id: 'root-deep', name: '大玄国', cities: [
  { id: 'province-1', name: '青州', parentRegionId: 'root-deep', depth: 1 },
  { id: 'city-deep', name: '云城', parentRegionId: 'province-1', depth: 2 },
  { id: 'county-deep', name: '青山县', parentRegionId: 'city-deep', depth: 3 },
  { id: 'sibling-city', name: '白城', parentRegionId: 'province-1', depth: 2 },
] }];
location = rules.resolveFactionRegistrationLocation(deepRegions, '大玄国青州云城青山县');
assert.deepEqual([location.countryId, location.cityId, location.resolution], ['root-deep', 'county-deep', 'city'], 'full multi-layer path resolves to its deepest stable node');
location = rules.resolveFactionRegistrationLocation(deepRegions, '大玄国范围内的总势力');
assert.deepEqual([location.countryId, location.cityId, location.resolution], ['root-deep', '', 'root']);
assert.throws(() => rules.resolveFactionRegistrationLocation(deepRegions, '大玄国青州云城白城'), /多个同名或并列城市/);

assert.throws(() => rules.resolveFactionRegistrationLocation([
  { id: 'x1', name: '甲国', cities: [{ id: 'x-city', name: '同名城' }] },
  { id: 'x2', name: '乙国', cities: [{ id: 'y-city', name: '同名城' }] },
], '同名城'), /多个同名或并列城市/);
assert.throws(() => rules.resolveFactionRegistrationLocation(regions, '暂未明确登记地点'), /已拒绝静默放入首个城市/);
assert.throws(() => rules.resolveFactionRegistrationLocation(regions, ''), /多个最高地域/);
location = rules.resolveFactionRegistrationLocation([{ id: 'single-root', name: '单一世界', cities: [{ id: 'single-city', name: '城市' }] }], '');
assert.deepEqual([location.countryId, location.cityId, location.resolution], ['single-root', '', 'root']);

const templateFactionA = { id: 'template-faction-a', name: '青云宗', tier: 5, description: '', leader: '', members: [], assets: {}, diplomacy: [] };
const templateFactionB = { id: 'template-faction-b', name: '南楚商会', tier: 2, description: '', leader: '', members: [], assets: {}, diplomacy: [] };
const placed = rules.placeTemplateFactionsOnce(regions.map(region => ({ ...region, description: '', cities: region.cities.map(city => ({ ...city, description: '', population: 100, factions: [] })) })), [
  { faction: templateFactionA, territoryText: '青云城' },
  { faction: templateFactionB, territoryText: '南楚国' },
]);
assert.equal(placed.reduce((sum, country) => sum + (country.factions || []).length + country.cities.reduce((citySum, city) => citySum + city.factions.length, 0), 0), 2, 'each template faction is registered exactly once across all top-level regions');
assert.equal(placed[0].cities[1].factions[0].id, 'template-faction-a');
assert.equal(placed[1].factions[0].id, 'template-faction-b', 'root-designated template faction stays on Country root, not first child');
const dedupedSnapshot = rules.placeTemplateFactionsOnce(regions.map(region => ({ ...region, description: '', cities: region.cities.map(city => ({ ...city, description: '', population: 100, factions: [] })) })), [
  { faction: templateFactionA, territoryText: '青云城' },
  { faction: { ...templateFactionA }, territoryText: '青云城' },
]);
assert.equal(dedupedSnapshot.reduce((sum, country) => sum + country.cities.reduce((citySum, city) => citySum + city.factions.length, 0), 0), 1, 'exact repeated stable-identity snapshot refs collapse to one organization');
assert.throws(() => rules.placeTemplateFactionsOnce(regions.map(region => ({ ...region, description: '', cities: region.cities.map(city => ({ ...city, description: '', population: 100, factions: [] })) })), [
  { faction: templateFactionA, territoryText: '青云城' },
  { faction: { ...templateFactionA, description: 'conflicting payload' }, territoryText: '南楚国' },
]), /重复但结构内容或登记地点不一致/);

const faction = {
  id: 'faction-1', name: '青云宗', tier: 5, description: '宗门', leader: '掌门',
  members: ['甲'], assets: { currency: 0 }, diplomacy: [], jobOpenings: [{ id: 'opening-1' }],
};
const base = [
  { id: 'country-a', name: '大玄国', description: '', cities: [
    { id: 'city-a1', name: '玄京', description: '', population: 1000, factions: [faction] },
    { id: 'city-a2', name: '青云城', description: '', population: 500, factions: [] },
  ] },
  { id: 'country-b', name: '南楚国', description: '', cities: [
    { id: 'city-b1', name: '南都', description: '', population: 700, factions: [] },
  ] },
];
const moved = rules.moveFactionToLocation(base, { factionId: 'faction-1', countryId: 'country-a', cityId: 'city-a2' });
assert.equal(moved.countries[0].cities[0].factions.length, 0);
assert.equal(moved.countries[0].cities[1].factions[0], faction, 'move retains the same Faction object and identity');
assert.equal(moved.countries[0].cities[1].factions[0].id, 'faction-1');
assert.deepEqual(moved.source, { countryId: 'country-a', cityId: 'city-a1' });
assert.deepEqual(moved.destination, { countryId: 'country-a', cityId: 'city-a2' });
assert.equal(moved.countries[1].cities[0].factions.length, 0, 'unrelated top-level region stays unchanged');

const noOp = rules.moveFactionToLocation(base, { factionId: 'faction-1', countryId: 'country-a', cityId: 'city-a1' });
assert.equal(noOp.countries, base, 'moving to current location is an idempotent no-op');
assert.throws(() => rules.moveFactionToLocation(base, { factionId: 'missing', countryId: 'country-a', cityId: 'city-a2' }), /不存在/);
assert.throws(() => rules.moveFactionToLocation(base, { factionId: 'faction-1', countryId: 'missing', cityId: 'city-a2' }), /地域不存在/);
assert.throws(() => rules.moveFactionToLocation(base, { factionId: 'faction-1', countryId: 'country-b', cityId: 'city-a2' }), /不属于/);
const rootFaction = { ...faction, id: 'root-faction' };
const rootBase = [{ id: 'country-root', name: '根国', description: '', factions: [rootFaction], cities: [{ id: 'root-city', name: '根城', description: '', population: 10, factions: [] }] }];
const rootToCity = rules.moveFactionToLocation(rootBase, { factionId: 'root-faction', countryId: 'country-root', cityId: 'root-city' });
assert.equal(rootToCity.countries[0].factions.length, 0);
assert.equal(rootToCity.countries[0].cities[0].factions[0].id, 'root-faction');
const cityToRoot = rules.moveFactionToLocation(rootToCity.countries, { factionId: 'root-faction', countryId: 'country-root' });
assert.equal(cityToRoot.countries[0].factions[0].id, 'root-faction');
assert.equal(cityToRoot.countries[0].cities[0].factions.length, 0);
const duplicateIdGraph = structuredClone(base);
duplicateIdGraph[1].cities[0].factions.push({ ...faction });
assert.throws(() => rules.moveFactionToLocation(duplicateIdGraph, { factionId: 'faction-1', countryId: 'country-b', cityId: 'city-b1' }), /重复/);

// Template initialization creates geographic rows first and registers every
// faction once after that loop, rather than regenerating per top-level region.
assert.match(templateSource, /const countries: Country\[\] = roots\.map\(root => \(\{/);
assert.match(templateSource, /rootById\.set\(row\.id, cursor\)/);
assert.match(templateSource, /parentRegionId: parentById\.get\(row\.id\) \|\| root\.id/);
assert.match(templateSource, /placeTemplateFactionsOnce\(countries, factionsFromTpl\.map/);
assert.match(templateSource, /territoryText: String\(factionTemplate\.territory \|\| ''\)\.trim\(\)/);
assert.match(templateSource, /placeTemplateFactionsOnce/);
assert.ok(!/for \(const factionTemplate of factionsFromTpl\)\s*\{/m.test(templateSource), 'manual string matching/placement path is removed in favor of the shared ancestry-aware resolver');
assert.ok(!/for \(const f of factionsFromTpl\.filter\(x => x\?\.name\)\)\s*\{\s*const fac = makeFaction\(f\)/.test(templateSource), 'legacy per-top-region faction regeneration is removed');

// Move service is transactional and performs stable-identity/location readback.
assert.match(factionService, /export async function moveFactionOrganization\(/);
assert.match(factionService, /moveFactionToLocation\(currentCountries, \{ factionId, countryId, cityId \}\)/);
assert.match(factionService, /committedHits\.length !== 1/);
assert.match(factionService, /committedHits\[0\]\.countryId !== countryId \|\| committedHits\[0\]\.cityId !== cityId/);

// Delete remains guarded by identity/contract/reference/funds and now also
// protects enrollment, unresolved employment applications and owner mirrors.
assert.match(factionService, /deriveFactionRoster\(located\.faction, characters\)/);
assert.match(factionService, /located\.faction\.enrollments/);
assert.match(factionService, /row\.status === 'pending' \|\| row\.status === 'accepted'/);
assert.match(factionService, /assets\?\.ownedFactions/);
assert.match(factionService, /headquartersFactionId === factionId/);
assert.match(factionService, /assets\?\.currency/);
assert.match(factionService, /Number\.isFinite\(Number\(currency\)\)/);

// UI exposes stable-ID destination selection and deletion through the service.
assert.match(factionScreen, /势力登记地点迁移/);
assert.match(factionScreen, /moveFactionOrganization\(\{ factionId: selectedFaction\.id, countryId, cityId: cityId \|\| undefined \}\)/);
assert.match(factionScreen, /删除势力/);
assert.match(factionScreen, /入学\/加入记录、待处理\/已接受求职申请/);
assert.match(factionScreen, /deleteFactionOrganization\(factionId\)/);
assert.match(factionScreen, /countryId: country\.id,[\s\S]*cityId: city\.id/);

// Character timeline now computes the report before rendering it. Nested
// CharacterScreen backdrop clicks stop before reaching FactionScreen's backdrop.
assert.match(characterScreen, /const activityReport = buildCharacterActivityReport\(timeline, nowHours\);/);
assert.match(characterScreen, /近期动态汇报：[\s\S]*\{activityReport\}/);
assert.match(characterScreen, /onClick=\{event => \{ event\.stopPropagation\(\); onClose\(\); \}\}/);
assert.match(factionScreen, /onClick=\{event => \{ event\.stopPropagation\(\); onClose\(\); \}\}/);

console.log('V358 faction initialization/identity/registration move/delete guards and CharacterScreen render/modal regressions — PASS');
