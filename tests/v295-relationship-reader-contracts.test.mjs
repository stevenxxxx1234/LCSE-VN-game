import assert from 'node:assert/strict';
import path from 'node:path';
const root = process.cwd();
const { buildRelationshipPairProjections } = await import(path.join(root, '.test-build/domain/relationshipProjection.js'));
const { normalizeAffinityRecords, applyAffinityDelta } = await import(path.join(root, '.test-build/domain/affinityRules.js'));
const { getMarriageExclusivityError, getInitialAffinityBonusFromRelationTypes } = await import(path.join(root, '.test-build/domain/relationshipBonusRules.js'));
const { isRelationshipBlockedByProtagonistExclusive, assertCharacterRelationshipProjectionAllowed } = await import(path.join(root, '.test-build/domain/characterPolicyRules.js'));

// Character.relationships and directed Character.affinities remain distinct legacy projections.
const projections = buildRelationshipPairProjections([
  { characterId: 'char_aaaaaaaa', name: '甲', relationships: [{ with: '乙', type: '朋友' }], affinities: [{ targetName: '乙', affinityValue: 31 }] },
  { characterId: 'char_bbbbbbbb', name: '乙', relationships: [], affinities: [{ targetName: '甲', affinityValue: -22 }] },
]);
assert.equal(projections.length, 1);
assert.deepEqual(new Set([projections[0].a, projections[0].b]), new Set(['甲', '乙']));
assert.deepEqual(projections[0].tags, ['朋友']);
assert.equal(projections[0].a === '甲' ? projections[0].aToB : projections[0].bToA, 31);
assert.equal(projections[0].a === '乙' ? projections[0].aToB : projections[0].bToA, -22);
assert.equal(projections[0].met, true);

// Legacy affinity normalization remains one directed value per target, last row wins, clamped and mode-neutral.
const normalized = normalizeAffinityRecords([
  { targetName: '乙', affinityValue: 12, track: 'normal' },
  { targetName: '乙', affinityValue: 140, track: 'erotic' },
]);
assert.equal(normalized.length, 1);
assert.deepEqual(normalized[0], { targetName: '乙', affinityValue: 100, state: normalized[0].state });
assert.equal('track' in normalized[0], false);
assert.equal(applyAffinityDelta(95, 20), 100);
assert.equal(applyAffinityDelta(-95, -20), -100);

// Marriage constraints are intentionally asymmetric: a female has one male spouse; a male may have multiple wives.
const wife1 = { name: '妻一', gender: '女性', relationships: [] };
const wife2 = { name: '妻二', gender: '女性', relationships: [] };
const husband1 = { name: '夫一', gender: '男性', relationships: [] };
const husband2 = { name: '夫二', gender: '男性', relationships: [] };
const wife1Linked = { ...wife1, relationships: [{ with: '夫一', type: '夫妻' }] };
assert.match(getMarriageExclusivityError(wife1Linked, husband2, [wife1Linked, husband1, husband2]), /女性角色只能有一位男性配偶/);
assert.equal(getMarriageExclusivityError(wife1, husband1, [wife1, husband1], []), null, 'same pair may establish or reaffirm its marriage');
assert.equal(getMarriageExclusivityError(wife2, husband1, [wife2, husband1, wife1], [{ a: '夫一', b: '妻一', tags: ['夫妻'] }]), null, 'male polygyny remains permitted');
assert.match(getMarriageExclusivityError(wife1, husband2, [wife1, husband1, husband2], [{ a: '妻一', b: '夫一', tags: ['配偶'] }]), /女性角色只能有一位男性配偶/);
assert.match(getMarriageExclusivityError({ name: '甲', gender: '男性' }, { name: '乙', gender: '男性' }, []), /仅允许男性与女性/);
assert.equal(getInitialAffinityBonusFromRelationTypes(['朋友']), 0);
assert.equal(getInitialAffinityBonusFromRelationTypes(['夫妻']), 20);

// Protagonist-exclusive policy blocks non-protagonist male links in both directions, but allows the protagonist.
const exclusiveFemale = { characterId: 'char_eeeeeeee', name: '女NPC', gender: '女性', protagonistExclusive: true };
const protagonist = { characterId: 'char_pppppppp', name: '主角', gender: '男性' };
const otherMale = { characterId: 'char_mmmmmmmm', name: '男NPC', gender: '男性' };
assert.equal(isRelationshipBlockedByProtagonistExclusive(exclusiveFemale, otherMale, protagonist.characterId), true);
assert.equal(isRelationshipBlockedByProtagonistExclusive(exclusiveFemale, protagonist, protagonist.characterId), false);
assert.throws(() => assertCharacterRelationshipProjectionAllowed(exclusiveFemale, [otherMale], protagonist.characterId, {
  relationships: [{ with: otherMale.name, type: '朋友' }], affinities: [],
}), /主角专属关系规则/);
assert.throws(() => assertCharacterRelationshipProjectionAllowed(exclusiveFemale, [otherMale], protagonist.characterId, {
  relationships: [], affinities: [{ targetName: otherMale.name, affinityValue: 0, state: 'neutral' }],
}), /主角专属关系规则/);

console.log('V20.61.20 relationship reader contract differential tests passed: Character projections, RelationEdge tags, directed affinity, marriage asymmetry and protagonist-exclusive policy.');
