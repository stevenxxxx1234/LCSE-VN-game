import assert from 'node:assert/strict';
import { mergeWorldGraphAdditions, normalizeWorldGraphIds } from '../.test-build/domain/worldGraphRules.js';

const country = (id, name, description, cityId, cityName, factionId = 'faction-a') => ({
  ...(id ? { id } : {}), name, description,
  cities: [{ id: cityId, name: cityName, description: `${cityName} 城市`, population: 1000,
    factions: [{ id: factionId, name: `${cityName} 宗门`, tier: 1, description: '地方组织', leader: '', members: [], assets: {}, diplomacy: [] }],
  }],
});

const existing = [country('country-east', '天元国', '东方国度', 'city-east', '青云城', 'faction-east')];

// Same display name does not mean same identity: distinct CountryId must survive.
const sameNameDifferentIdentity = country('country-west', '天元国', '西方国度', 'city-west', '落霞城', 'faction-west');
const firstMerge = mergeWorldGraphAdditions(existing, [sameNameDifferentIdentity]);
assert.equal(firstMerge.countries.length, 2);
assert.deepEqual(firstMerge.addedCountryIds, ['country-west']);
assert.deepEqual(firstMerge.countries.map(x => x.name), ['天元国', '天元国']);
assert.deepEqual(firstMerge.countries.map(x => x.id), ['country-east', 'country-west']);

// Exact replay of a stable-ID candidate is idempotent.
const replay = mergeWorldGraphAdditions(firstMerge.countries, [sameNameDifferentIdentity]);
assert.equal(replay.countries.length, 2);
assert.deepEqual(replay.addedCountryIds, []);

// A stable CountryId replay with legacy nested rows that omitted their IDs
// must still be recognized after the first commit assigned migration IDs.
const countryWithLegacyChildren = [{
  id: 'country-legacy-children', name: '古旧子项国', description: '子项没有显式 ID',
  cities: [{ name: '旧城', description: '旧格式城市', factions: [{ name: '旧派', description: '旧格式势力' }] }],
}];
const firstLegacyChildren = mergeWorldGraphAdditions([], countryWithLegacyChildren);
assert.equal(firstLegacyChildren.countries.length, 1);
const replayLegacyChildren = mergeWorldGraphAdditions(firstLegacyChildren.countries, countryWithLegacyChildren);
assert.equal(replayLegacyChildren.countries.length, 1);
assert.deepEqual(replayLegacyChildren.addedCountryIds, []);

// Candidate comparison canonicalizes omitted legacy defaults while the final
// combined graph still assigns globally unique nested IDs.
const stableIdSparseCandidate = [{ id: 'country-sparse-replay', name: '缺省属性国', cities: [{ name: '零人口城', factions: [] }] }];
const firstSparseCandidate = mergeWorldGraphAdditions([], stableIdSparseCandidate);
const replaySparseCandidate = mergeWorldGraphAdditions(firstSparseCandidate.countries, stableIdSparseCandidate);
assert.deepEqual(replaySparseCandidate.addedCountryIds, []);

// Reusing an ID for changed data is a hard conflict, not an overwrite.
assert.throws(
  () => mergeWorldGraphAdditions(firstMerge.countries, [country('country-west', '天元国', '篡改后的数据', 'city-west', '落霞城', 'faction-west')]),
  /CountryId country-west 已存在但内容不同/,
);

// An ID collision in nested City/Faction rows rejects the entire incoming batch.
assert.throws(
  () => mergeWorldGraphAdditions(existing, [
    country('country-north', '北境', '北方', 'city-east', '冰原城', 'faction-north'),
    country('country-south', '南境', '南方', 'city-south', '南风城', 'faction-south'),
  ]),
  /重复的city ID/,
);

// Legacy no-ID exact replay is recognized even after generated IDs were persisted.
const legacy = [{ name: '古修国', description: '古老修行国度', cities: [{
  name: '问道城', description: '城池', population: 500,
  factions: [{ name: '问道宗', tier: 2, description: '宗门', leader: '', members: [], assets: {}, diplomacy: [] }],
}] }];
const legacyInitial = mergeWorldGraphAdditions([], legacy);
assert.equal(legacyInitial.countries.length, 1);
assert.match(legacyInitial.countries[0].id, /^legacy-country-[0-9a-f]{8}$/);
const legacyReplay = mergeWorldGraphAdditions(legacyInitial.countries, legacy);
assert.equal(legacyReplay.countries.length, 1);
assert.deepEqual(legacyReplay.addedCountryIds, []);

// Different same-name legacy entries remain separate when their structured
// payload differs; display-name equality alone is never a dedupe key.
const differentLegacy = [{ ...legacy[0], description: '另一条独立的国度记录' }];
const legacyDistinct = mergeWorldGraphAdditions(legacyInitial.countries, differentLegacy);
assert.equal(legacyDistinct.countries.length, 2);
assert.notEqual(legacyDistinct.countries[0].id, legacyDistinct.countries[1].id);

// Normalization remains deterministic for rows with generated legacy identities.
const normalizedAgain = normalizeWorldGraphIds(legacyDistinct.countries);
assert.deepEqual(normalizedAgain.map(x => x.id), legacyDistinct.countries.map(x => x.id));

// Old save rows with omitted nested arrays remain compatible with the prior
// Store's documented empty-array normalization behavior.
const legacySparse = [{ name: '旧档空城国', description: '旧档未保存城市数组' }];
const sparseMerge = mergeWorldGraphAdditions(legacySparse, [country('country-sparse-new', '新空城国', '新国家', 'city-sparse', '空城', 'faction-sparse')]);
assert.equal(sparseMerge.countries.length, 2);
assert.deepEqual(sparseMerge.countries[0].cities, []);

// Source guard: the live world-update entry must use the merge contract and
// still commit through the existing authoritative setter, not direct setState.
import { readFileSync } from 'node:fs';
const worldStoreSource = readFileSync(new URL('../stores/useWorldStore.ts', import.meta.url), 'utf8');
assert.match(worldStoreSource, /mergeWorldGraphAdditions\(get\(\)\.countries, update\.newCountries/);
assert.match(worldStoreSource, /await get\(\)\._internal_setCountries\(merged\.countries\)/);
assert.doesNotMatch(worldStoreSource, /existingNames = new Set\(get\(\)\.countries\.map\(country => country\.name\)\)/);
assert.match(worldStoreSource, /commitWorldCommand\('world\.countries\.set'/);

// Inputs remain untouched; failed merge is a preflight failure, not partial mutation.
assert.equal(existing.length, 1);
assert.equal(existing[0].cities[0].id, 'city-east');

console.log('V20.27 P1-B world graph merge: stable-ID append, exact replay idempotency, same-name identities, and collision fail-closed passed');
