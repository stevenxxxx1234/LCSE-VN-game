import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/factionOrganizationStructureRules.js');

const faction = (id, name, organizationStructure, extra = {}) => ({
  id, name, tier: 3, description: '', leader: '', members: [], memberCharacterIds: [],
  roleAssignments: [], enrollments: [], assets: { currency: 10_000 }, diplomacy: [],
  ...(organizationStructure ? { organizationStructure } : {}),
  ...extra,
});
const structure = (nodeKind, extra = {}) => ({
  schemaVersion: 1,
  nodeKind,
  controlMode: 'none',
  controllerFactionIds: [],
  equityHoldings: [],
  ...extra,
});

const headquartersId = 'faction:v430:headquarters';
const regionalBranchId = 'faction:v430:regional-branch';
const localBranchId = 'faction:v430:local-branch';
const subsidiaryId = 'faction:v430:subsidiary';
const subsidiaryBranchId = 'faction:v430:subsidiary-branch';
const investorId = 'char_v430_investor';
const founderId = 'char_v430_founder';

const headquarters = faction(headquartersId, '星河集团总部', structure('headquarters', {
  equityHoldings: [{ holderKind: 'character', holderId: founderId, shareBasisPoints: 10_000 }],
}));
const regionalBranch = faction(regionalBranchId, '北境区域分公司', structure('branch', {
  parentFactionId: headquartersId,
  controlMode: 'operational',
  controllerFactionIds: [headquartersId],
}));
const localBranch = faction(localBranchId, '海湾市运营分部', structure('branch', {
  parentFactionId: regionalBranchId,
  controlMode: 'operational',
  controllerFactionIds: [regionalBranchId],
}));
const subsidiary = faction(subsidiaryId, '星河物流子公司', structure('subsidiary', {
  parentFactionId: headquartersId,
  controlMode: 'governance',
  controllerFactionIds: [headquartersId],
  // Parent only owns 30% but separately receives explicit governance control.
  equityHoldings: [
    { holderKind: 'faction', holderId: headquartersId, shareBasisPoints: 3_000 },
    { holderKind: 'character', holderId: investorId, shareBasisPoints: 7_000 },
  ],
}));
const subsidiaryBranch = faction(subsidiaryBranchId, '物流南境分公司', structure('branch', {
  parentFactionId: subsidiaryId,
  controlMode: 'operational',
  controllerFactionIds: [subsidiaryId],
}));
const majorityOwnedButUncontrolled = faction('faction:v430:passive-investment', '被投资企业', structure('subsidiary', {
  parentFactionId: headquartersId,
  controlMode: 'none',
  controllerFactionIds: [],
  equityHoldings: [
    { holderKind: 'faction', holderId: headquartersId, shareBasisPoints: 6_000 },
    { holderKind: 'character', holderId: investorId, shareBasisPoints: 4_000 },
  ],
}));

const world = [
  {
    id: 'country:v430:north', name: '北境共和国', description: '',
    factions: [headquarters, regionalBranch, subsidiary, majorityOwnedButUncontrolled],
    cities: [{
      id: 'city:v430:harbor', name: '海湾市', description: '', population: 100_000,
      parentRegionId: 'country:v430:north', factions: [localBranch],
    }],
  },
  {
    id: 'country:v430:south', name: '南境联邦', description: '',
    factions: [subsidiaryBranch],
    cities: [],
  },
];

const blockers = rules.findFactionOrganizationReferenceBlockers(world, headquartersId);
assert.ok(blockers.some(row => row.sourceFactionId === regionalBranchId && row.relationKind === 'parent'));
assert.ok(blockers.some(row => row.sourceFactionId === regionalBranchId && row.relationKind === 'controller'));
assert.ok(blockers.some(row => row.sourceFactionId === subsidiaryId && row.relationKind === 'equity-holder'));
assert.ok(blockers.some(row => row.sourceFactionId === subsidiaryId && row.relationKind === 'parent'));
assert.ok(blockers.some(row => row.sourceFactionId === subsidiaryId && row.relationKind === 'controller'));
assert.ok(blockers.some(row => row.sourceFactionId === majorityOwnedButUncontrolled.id && row.relationKind === 'equity-holder'));
assert.equal(rules.findFactionOrganizationReferenceBlockers(world, 'faction:v430:unreferenced').length, 0);

const valid = rules.validateFactionOrganizationStructure(world);
assert.equal(valid.ok, true, valid.errors.join(';'));
assert.equal(valid.structureCount, 6);
assert.equal(valid.factionCount, 6);

// Geographic placement is deliberately unrelated to organization parent/control.
// A branch may be in another Country/City than its headquarters.
const local = rules.getFactionOrganizationStructure(world, localBranchId);
assert.equal(local.parentFactionId, regionalBranchId);
assert.equal(local.controllerFactionIds[0], regionalBranchId);
assert.deepEqual(local.equityHoldings, [],
  'a branch is an organizational child, not an equity share of its headquarters');

const crossBorder = rules.getFactionOrganizationStructure(world, subsidiaryBranchId);
assert.equal(crossBorder.parentFactionId, subsidiaryId,
  'organizational parent IDs can cross geographic Country boundaries without changing world territory');

const governed = rules.getFactionOrganizationStructure(world, subsidiaryId);
assert.equal(governed.parentFactionId, headquartersId);
assert.equal(governed.controllerFactionIds[0], headquartersId);
assert.equal(governed.equityHoldings.find(row => row.holderId === headquartersId).shareBasisPoints, 3_000,
  'explicit control is independent from the parent holding only a minority equity stake');

const passive = rules.getFactionOrganizationStructure(world, majorityOwnedButUncontrolled.id);
assert.equal(passive.controlMode, 'none');
assert.deepEqual(passive.controllerFactionIds, []);
assert.equal(passive.equityHoldings.find(row => row.holderId === headquartersId).shareBasisPoints, 6_000,
  'a majority equity holding does not silently create command/control authority');

const legacyWorld = [{
  id: 'country:v430:legacy', name: '旧版辖区', description: '',
  factions: [faction('faction:v430:legacy', '旧版组织', undefined, { members: ['legacy member'] })],
  cities: [],
}];
assert.deepEqual(rules.validateFactionOrganizationStructure(legacyWorld), {
  ok: true, errors: [], factionCount: 1, structureCount: 0,
}, 'legacy factions remain unstructured rather than being auto-migrated or treated as standalone roots');
assert.equal(rules.getFactionOrganizationStructure(legacyWorld, 'faction:v430:legacy'), undefined);

const invalidCases = [
  [{
    ...world[0],
    factions: [faction('faction:v430:self-parent', '自指组织', structure('branch', {
      parentFactionId: 'faction:v430:self-parent',
      controlMode: 'operational',
      controllerFactionIds: ['faction:v430:self-parent'],
    }))],
  }],
  [{
    ...world[0],
    factions: [faction('faction:v430:missing-parent', '父组织缺失', structure('subsidiary', {
      parentFactionId: 'faction:v430:not-found',
      controlMode: 'none',
    }))],
  }],
  [{
    ...world[0],
    factions: [faction('faction:v430:bad-branch', '未受总部控制的分支', structure('branch', {
      parentFactionId: headquartersId,
      controlMode: 'none',
    }))],
  }],
  [{
    ...world[0],
    factions: [faction('faction:v430:over-equity', '股权超额组织', structure('subsidiary', {
      parentFactionId: headquartersId,
      equityHoldings: [
        { holderKind: 'character', holderId: founderId, shareBasisPoints: 7_000 },
        { holderKind: 'character', holderId: investorId, shareBasisPoints: 4_000 },
      ],
    }))],
  }],
  [{
    ...world[0],
    factions: [faction('faction:v430:duplicate-holder', '重复股东组织', structure('subsidiary', {
      parentFactionId: headquartersId,
      equityHoldings: [
        { holderKind: 'character', holderId: investorId, shareBasisPoints: 4_000 },
        { holderKind: 'character', holderId: investorId, shareBasisPoints: 6_000 },
      ],
    }))],
  }],
  [{
    ...world[0],
    factions: [faction('faction:v430:missing-holder', '股东缺失组织', structure('subsidiary', {
      parentFactionId: headquartersId,
      equityHoldings: [{ holderKind: 'faction', holderId: 'faction:v430:missing', shareBasisPoints: 100 }],
    }))],
  }],
];
for (const invalid of invalidCases) {
  assert.equal(rules.validateFactionOrganizationStructure(invalid).ok, false);
}

const parentCycle = [{
  ...world[0],
  factions: [
    faction('faction:v430:cycle-a', '循环 A', structure('subsidiary', {
      parentFactionId: 'faction:v430:cycle-b', controlMode: 'none',
    })),
    faction('faction:v430:cycle-b', '循环 B', structure('subsidiary', {
      parentFactionId: 'faction:v430:cycle-a', controlMode: 'none',
    })),
  ],
}];
assert.ok(rules.validateFactionOrganizationStructure(parentCycle).errors
  .some(error => error.startsWith('FACTION_ORGANIZATION_PARENT_CYCLE:')));

const controlCycle = [{
  ...world[0],
  factions: [
    faction('faction:v430:control-a', '控制 A', structure('independent', {
      controlMode: 'full', controllerFactionIds: ['faction:v430:control-b'],
    })),
    faction('faction:v430:control-b', '控制 B', structure('independent', {
      controlMode: 'full', controllerFactionIds: ['faction:v430:control-a'],
    })),
  ],
}];
assert.ok(rules.validateFactionOrganizationStructure(controlCycle).errors
  .some(error => error.startsWith('FACTION_ORGANIZATION_CONTROL_CYCLE:')));

assert.throws(() => rules.getFactionOrganizationStructure(parentCycle, 'faction:v430:cycle-a'),
  /FACTION_ORGANIZATION_STRUCTURE_INVALID/);

console.log('V430 multi-level headquarters/branch/subsidiary model, independent command-control and equity, cycle and legacy safeguards — PASS');
