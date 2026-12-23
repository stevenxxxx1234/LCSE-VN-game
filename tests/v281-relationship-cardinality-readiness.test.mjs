import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const readiness = require('../.test-build/domain/relationshipCardinalityReadiness.js');

const decision = readiness.RELATIONSHIP_CARDINALITY_DECISION;
assert.equal(decision.version, '20.61.7');
assert.equal(decision.status, 'CANDIDATE_NOT_APPROVED');
assert.equal(decision.recommendedCandidate, 'PAIR_PLUS_TYPED_RELATIONS');
assert.equal(decision.authorization.relationIdMintingAllowed, false);
assert.equal(decision.authorization.productionWriteAllowed, false);
assert.equal(decision.authorization.saveSchemaChangeAllowed, false);
assert.equal(decision.authorization.authoritySwitchAllowed, false);
assert.equal(decision.authorization.realSaveCompatibilityClaimed, false);
assert.deepEqual(decision.modelComparison.map(row => row.model), [
  'PAIR_AGGREGATE_ONLY', 'TYPED_RELATION_ONLY', 'PAIR_PLUS_TYPED_RELATIONS',
]);
assert.equal(decision.proposedCardinality.pairAggregate.relationCollection, '0..N TypedRelation references');
assert.equal(decision.fieldMatrix.find(row => row.field === 'met').candidatePlacement, 'PAIR_AGGREGATE');
assert.equal(decision.fieldMatrix.find(row => row.field === 'directed affinity').candidatePlacement, 'PAIR_AGGREGATE');
assert.equal(decision.fieldMatrix.find(row => row.field === 'tags').candidatePlacement, 'TYPED_RELATION_CANDIDATE_INPUT');
assert.equal(decision.fieldMatrix.find(row => row.field === 'sources').candidatePlacement, 'LEGACY_SOURCE_ANNOTATION');
assert.equal(decision.fieldMatrix.find(row => row.field === 'Character.relationships rows').candidatePlacement, 'SOURCE_OBSERVATION');
assert.ok(Object.isFrozen(decision) && Object.isFrozen(decision.fieldMatrix));
assert.throws(() => { decision.recommendedCandidate = 'TYPED_RELATION_ONLY'; }, TypeError);

const predicates = readiness.RELATIONSHIP_TYPE_PREDICATE_INVENTORY;
assert.deepEqual(predicates.map(row => row.id), [
  'MARRIAGE_EXCLUSIVITY',
  'ROMANTIC_INITIAL_AFFINITY_BONUS',
  'KINSHIP_INITIAL_AFFINITY_BONUS',
  'ABILITY_TEACHING_PARTNER_GATE',
  'FRIENDSHIP_LABEL',
  'TEMPLATE_RELATION_TEXT_HEURISTIC',
  'AI_RELATION_TYPE_FREE_STRING_SCHEMA',
]);
assert.ok(predicates.find(row => row.id === 'MARRIAGE_EXCLUSIVITY').policy.includes('男性可有多位妻子'));
assert.ok(predicates.find(row => row.id === 'ROMANTIC_INITIAL_AFFINITY_BONUS').policy.includes('婚姻 +20 优先'));
assert.ok(predicates.find(row => row.id === 'ABILITY_TEACHING_PARTNER_GATE').meaning.includes('directed affinity >= 60'));
assert.ok(predicates.find(row => row.id === 'FRIENDSHIP_LABEL').evidenceLimit.includes('不等于玩家文本中不存在'));
assert.ok(predicates.find(row => row.id === 'TEMPLATE_RELATION_TEXT_HEURISTIC').policy.includes('不是实时婚姻'));
assert.ok(predicates.find(row => row.id === 'AI_RELATION_TYPE_FREE_STRING_SCHEMA').predicate.includes('no closed enum'));
assert.ok(Object.isFrozen(predicates) && Object.isFrozen(predicates[0]));

// Same legacy pair, with opposite legacy endpoint order: stable-ID directed
// values must be exactly the same after normalization.
const idMap = [
  { name: 'lower-name', characterId: 'char_zzzzzzzz' },
  { name: 'UPPER-name', characterId: 'char_aaaaaaaa' },
];
const first = readiness.mapLegacyDirectedAffinityByCharacterId({
  a: 'lower-name', b: 'UPPER-name', aToB: 23, bToA: -11,
}, idMap);
assert.equal(first.status, 'MAPPED_BY_CHARACTER_ID');
assert.deepEqual(first.canonicalEndpointCharacterIds, ['char_aaaaaaaa', 'char_zzzzzzzz']);
assert.equal(first.firstIdToSecondIdAffinity, -11);
assert.equal(first.secondIdToFirstIdAffinity, 23);
assert.equal(first.worldScope, 'NOT_RESOLVED');
assert.equal(first.relationIdMintAllowed, false);
assert.equal(first.productionWriteAllowed, false);

const reversed = readiness.mapLegacyDirectedAffinityByCharacterId({
  a: 'UPPER-name', b: 'lower-name', aToB: -11, bToA: 23,
}, idMap);
assert.deepEqual(reversed.canonicalEndpointCharacterIds, first.canonicalEndpointCharacterIds);
assert.equal(reversed.firstIdToSecondIdAffinity, first.firstIdToSecondIdAffinity);
assert.equal(reversed.secondIdToFirstIdAffinity, first.secondIdToFirstIdAffinity);

// Locale-/case-/Unicode-dependent display-name collation is not used to map
// directions. Only exact name->CharacterId evidence and ID ordering matters.
const unicode = readiness.mapLegacyDirectedAffinityByCharacterId({
  a: 'ä角色', b: 'Z角色', aToB: 7, bToA: 31,
}, [
  { name: 'ä角色', characterId: 'char_00000002' },
  { name: 'Z角色', characterId: 'char_00000001' },
]);
assert.equal(unicode.status, 'MAPPED_BY_CHARACTER_ID');
assert.deepEqual(unicode.canonicalEndpointCharacterIds, ['char_00000001', 'char_00000002']);
assert.equal(unicode.firstIdToSecondIdAffinity, 31);
assert.equal(unicode.secondIdToFirstIdAffinity, 7);

assert.equal(readiness.mapLegacyDirectedAffinityByCharacterId(
  { a: 'a', b: 'b', aToB: 1, bToA: 2 },
  [{ name: 'a', characterId: 'char_00000001' }, { name: 'a', characterId: 'char_00000002' }, { name: 'b', characterId: 'char_00000003' }],
).status, 'CONFLICT', 'ambiguous endpoint display name must fail closed');
assert.equal(readiness.mapLegacyDirectedAffinityByCharacterId(
  { a: 'a', b: 'b', aToB: 1, bToA: 2 },
  [{ name: 'a', characterId: 'char_00000001' }],
).status, 'UNKNOWN', 'missing endpoint identity must remain unknown');
assert.equal(readiness.mapLegacyDirectedAffinityByCharacterId(
  { a: 'a', b: 'b', aToB: 1, bToA: 2 },
  [{ name: 'a', characterId: 'char_00000001' }, { name: 'b', characterId: 'char_00000001' }],
).status, 'CONFLICT', 'same stable ID cannot identify two endpoints');
assert.equal(readiness.mapLegacyDirectedAffinityByCharacterId(
  { a: 'a::x', b: 'b', aToB: 1, bToA: 2 },
  [{ name: 'a::x', characterId: 'char_00000001' }, { name: 'b', characterId: 'char_00000002' }],
).status, 'CONFLICT', 'legacy delimiter collision cannot be normalized by guessing');
assert.equal(readiness.mapLegacyDirectedAffinityByCharacterId(
  { a: 'a', b: 'b', aToB: 120, bToA: 2 },
  [{ name: 'a', characterId: 'char_00000001' }, { name: 'b', characterId: 'char_00000002' }],
).status, 'CONFLICT', 'out-of-range legacy direction is rejected');

const input = Object.freeze({ a: 'a', b: 'b', aToB: 1, bToA: -2 });
const identityInput = Object.freeze([
  Object.freeze({ name: 'a', characterId: 'char_00000001' }),
  Object.freeze({ name: 'b', characterId: 'char_00000002' }),
]);
readiness.mapLegacyDirectedAffinityByCharacterId(input, identityInput);
assert.deepEqual(input, { a: 'a', b: 'b', aToB: 1, bToA: -2 }, 'input must remain immutable');

console.log('V20.61.7 relationship cardinality/type predicate catalog and stable-ID direction mapping tests passed.');
