import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/factionOrganizationStructureRules.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const faction = (id, name, organizationStructure) => ({
  id, name, tier: 3, description: '', leader: '', members: [], memberCharacterIds: [],
  roleAssignments: [], enrollments: [], assets: { currency: 0 }, diplomacy: [],
  ...(organizationStructure ? { organizationStructure } : {}),
});
const structure = (nodeKind, extra = {}) => ({
  schemaVersion: 1, nodeKind, controlMode: 'none', controllerFactionIds: [], equityHoldings: [], ...extra,
});

const hqId = 'faction:v547:headquarters';
const regionalId = 'faction:v547:regional';
const localId = 'faction:v547:local';
const subsidiaryId = 'faction:v547:subsidiary';
const passiveId = 'faction:v547:passive';
const ownerId = 'char_v547_owner';
const hq = faction(hqId, '星河集团总部', structure('headquarters'));
const regional = faction(regionalId, '北境区域分公司', structure('branch', {
  parentFactionId: hqId, controlMode: 'operational', controllerFactionIds: [hqId],
}));
const local = faction(localId, '海湾市分部', structure('branch', {
  parentFactionId: regionalId, controlMode: 'operational', controllerFactionIds: [regionalId],
}));
const subsidiary = faction(subsidiaryId, '星河物流子公司', structure('subsidiary', {
  parentFactionId: hqId, controlMode: 'governance', controllerFactionIds: [hqId],
  equityHoldings: [
    { holderKind: 'faction', holderId: hqId, shareBasisPoints: 3_000 },
    { holderKind: 'character', holderId: ownerId, shareBasisPoints: 7_000 },
  ],
}));
const passive = faction(passiveId, '被投资企业', structure('subsidiary', {
  parentFactionId: hqId, controlMode: 'none', controllerFactionIds: [],
  equityHoldings: [
    { holderKind: 'faction', holderId: hqId, shareBasisPoints: 6_000 },
    { holderKind: 'character', holderId: ownerId, shareBasisPoints: 4_000 },
  ],
}));
const countries = [{
  id: 'country:v547:root', name: '北境', description: '',
  factions: [hq, regional, subsidiary, passive], cities: [{
    id: 'city:v547:harbor', name: '海湾市', description: '', population: 10_000,
    parentRegionId: 'country:v547:root', factions: [local],
  }],
}];
const characters = [{ characterId: ownerId, name: '林远' }];

const hqView = rules.getFactionOrganizationOverviewV1({ worldCountries: countries, worldCharacters: characters, factionId: hqId });
assert.equal(hqView.status, 'READY');
assert.deepEqual(hqView.children.map(row => row.factionId), [passiveId, regionalId, subsidiaryId].sort((a,b) => {
  const names = new Map([[passiveId, '被投资企业'], [regionalId, '北境区域分公司'], [subsidiaryId, '星河物流子公司']]);
  return names.get(a).localeCompare(names.get(b), 'zh-Hans') || a.localeCompare(b);
}), 'direct children are derived by stable parentFactionId and deterministically ordered');
assert.equal(hqView.children.find(row => row.factionId === regionalId).isControlledByCurrentFaction, true);
assert.equal(hqView.children.find(row => row.factionId === passiveId).isControlledByCurrentFaction, false,
  'majority equity does not infer command authority');
assert.equal(hqView.children.find(row => row.factionId === passiveId).equityHoldings.find(row => row.holderId === hqId).shareBasisPoints, 6_000);

const regionalView = rules.getFactionOrganizationOverviewV1({ worldCountries: countries, worldCharacters: characters, factionId: regionalId });
assert.equal(regionalView.parent.factionId, hqId);
assert.equal(regionalView.parent.isExplicitController, true);
assert.deepEqual(regionalView.children.map(row => row.factionId), [localId]);

const subsidiaryView = rules.getFactionOrganizationOverviewV1({ worldCountries: countries, worldCharacters: characters, factionId: subsidiaryId });
assert.equal(subsidiaryView.parent.factionId, hqId);
assert.equal(subsidiaryView.equityHoldings.find(row => row.holderId === ownerId).holderName, '林远');
assert.equal(subsidiaryView.equityHoldings.find(row => row.holderId === hqId).shareBasisPoints, 3_000);

const unconfigured = faction('faction:v547:legacy', '旧版协会', undefined);
const legacyCountries = [{ ...countries[0], factions: [unconfigured], cities: [] }];
assert.equal(rules.getFactionOrganizationOverviewV1({
  worldCountries: legacyCountries, worldCharacters: characters, factionId: unconfigured.id,
}).status, 'UNCONFIGURED', 'legacy factions are not silently converted from geography or legacy headquarters metadata');
assert.equal(rules.getFactionOrganizationOverviewV1({
  worldCountries: legacyCountries, worldCharacters: characters, factionId: 'faction:v547:missing',
}).status, 'NOT_FOUND');

const invalidCountries = structuredClone(countries);
invalidCountries[0].factions.find(row => row.id === subsidiaryId).organizationStructure.parentFactionId = 'faction:v547:missing-parent';
const invalid = rules.getFactionOrganizationOverviewV1({ worldCountries: invalidCountries, worldCharacters: characters, factionId: hqId });
assert.equal(invalid.status, 'INVALID');
assert.deepEqual(invalid.children, [], 'invalid graphs must not expose partial or guessed parent/child relations');
assert.ok(invalid.errors.includes('FACTION_ORGANIZATION_PARENT_NOT_FOUND'));

const missingCharacter = rules.getFactionOrganizationOverviewV1({
  worldCountries: countries, worldCharacters: [], factionId: subsidiaryId,
});
assert.equal(missingCharacter.status, 'INVALID');
assert.ok(missingCharacter.errors.includes('FACTION_ORGANIZATION_EQUITY_CHARACTER_HOLDER_NOT_FOUND'));

const overviewSource = read('components/FactionOrganizationOverviewPanel.tsx');
const factionScreenSource = read('components/FactionScreen.tsx');
assert.ok(overviewSource.includes('getFactionOrganizationOverviewV1'));
assert.ok(overviewSource.includes('下属公司/机构/势力'));
assert.ok(overviewSource.includes('上级总势力/组织'));
assert.ok(overviewSource.includes('不代表指挥/治理控制'));
assert.ok(overviewSource.includes('多数持股不自动产生控制权'));
assert.ok(overviewSource.includes("overview.status === 'INVALID'"));
assert.ok(factionScreenSource.includes("import FactionOrganizationOverviewPanel from './FactionOrganizationOverviewPanel'"));
assert.ok(factionScreenSource.includes('<FactionOrganizationOverviewPanel factionId={selectedFaction.id}'));
assert.ok(factionScreenSource.includes('worldCharacters={allCharacters}'));

console.log('PRE-08/V547 organization hierarchy readback, direct children, explicit control/equity separation, legacy and fail-closed UI — PASS');
