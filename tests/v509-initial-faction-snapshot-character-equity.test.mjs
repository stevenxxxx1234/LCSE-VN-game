import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const snapshots = require('../.test-build/domain/factionSnapshotRules.js');
function captureSnapshot(input) {
  const worldCountries = input.worldCountries || [{
    id: 'country:v509:snapshot-world', name: '初始势力快照测试世界', description: '',
    factions: [input.faction], cities: [],
  }];
  return snapshots.createInitialFactionSnapshot({ ...input, worldCountries });
}


const member = {
  characterId: 'char_v509_member',
  name: '普通成员',
  age: 24,
  gender: '男',
};
const shareholder = {
  characterId: 'char_v509_shareholder',
  name: '外部股东',
  age: 35,
  gender: '女',
};
const faction = {
  id: 'faction:v509:issuer',
  name: '股权发行势力',
  tier: 2,
  description: '',
  leader: '',
  members: [member.name],
  memberCharacterIds: [member.characterId],
  roleAssignments: [],
  applications: [],
  jobApplications: [],
  enrollments: [],
  assets: { currency: 0 },
  diplomacy: [],
  organizationStructure: {
    schemaVersion: 1,
    nodeKind: 'headquarters',
    controlMode: 'none',
    controllerFactionIds: [],
    equityHoldings: [
      { holderKind: 'character', holderId: shareholder.characterId, shareBasisPoints: 2_500 },
    ],
  },
};

const snapshot = captureSnapshot({
  faction,
  characters: [member, shareholder],
  capturedAtHours: 120,
  capturedWorldVersion: 9,
});
assert.deepEqual(
  snapshot.memberCharacterSnapshots.map(row => row.characterId).sort(),
  [member.characterId, shareholder.characterId].sort(),
  'a character equity holder outside the membership roster is still captured as a required identity',
);
assert.equal(snapshots.validateInitialFactionSnapshot(snapshot).ok, true);

const remappedMember = { ...member, characterId: 'char_v509_new_member' };
const remappedShareholder = { ...shareholder, characterId: 'char_v509_new_shareholder' };
const remappedFaction = snapshots.remapInitialFactionSnapshotReferences(snapshot, [
  remappedMember,
  remappedShareholder,
]);
assert.deepEqual(remappedFaction.memberCharacterIds, [remappedMember.characterId]);
assert.equal(
  remappedFaction.organizationStructure.equityHoldings[0].holderId,
  remappedShareholder.characterId,
  'character equity holder identity is rebound to the new world CharacterId',
);
assert.equal(remappedFaction.organizationStructure.equityHoldings[0].shareBasisPoints, 2_500);

assert.throws(
  () => captureSnapshot({
    faction,
    characters: [member],
    capturedAtHours: 120,
    capturedWorldVersion: 9,
  }),
  /势力成员或管理身份引用.*无法解析/u,
  'snapshot creation fails closed if an equity holder character is absent',
);
assert.throws(
  () => captureSnapshot({
    faction: { ...faction, members: [] },
    characters: [member, { ...shareholder, name: member.name }],
    capturedAtHours: 120,
    capturedWorldVersion: 9,
  }),
  /角色姓名.*不唯一/u,
  'snapshot creation fails closed when a shareholder name cannot be uniquely rebound',
);

const tampered = structuredClone(snapshot);
tampered.memberCharacterSnapshots = tampered.memberCharacterSnapshots.filter(row => row.characterId !== shareholder.characterId);
assert.equal(
  snapshots.validateInitialFactionSnapshot(tampered).ok,
  false,
  'tampering away the captured shareholder invalidates the snapshot hash and identity closure',
);

console.log('PRE-08/V509 initial faction snapshot captures and remaps character equity holder identities — PASS');
