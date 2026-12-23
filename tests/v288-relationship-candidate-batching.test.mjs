import assert from 'node:assert/strict';
import path from 'node:path';

const root = process.cwd();
const mod = await import(path.join(root, '.test-build/domain/relationshipPresentation.js'));

// Pair label limit counts distinct normalized labels and never truncates a write.
{
  const labels = count => Array.from({ length: count }, (_, index) => `关系${index + 1}`);
  assert.equal(mod.normalizeRelationshipTypeLabels(labels(31)).length, 31);
  assert.equal(mod.normalizeRelationshipTypeLabels(labels(32)).length, 32);
  assert.throws(() => mod.normalizeRelationshipTypeLabels(labels(33)), /最多支持32种关系标签/);
  const thirtyTwo = labels(32);
  assert.equal(mod.normalizeRelationshipTypeLabels([...thirtyTwo, thirtyTwo[0]]).length, 32,
    'duplicate raw entries do not consume additional active-label capacity');
  assert.deepEqual(mod.normalizeRelationshipTypeLabels([' 姐妹 ', '', '姐妹', '师徒']), ['姐妹', '师徒']);
}

// NFKC/case/whitespace collisions in the current character registry are ambiguous;
// an exact-looking candidate must not select one legacy identity arbitrarily.
{
  const story = 'Alice 与 Bob 是姐妹。';
  const proposal = [{ source: 'Alice', target: 'Bob', type: '姐妹', evidence: story }];
  assert.deepEqual(mod.validateRelationshipProposals(proposal, story, ['Alice', 'Ａlice', 'Bob']), []);
  assert.deepEqual(mod.validateRelationshipProposals(proposal, story, ['Alice', 'Alice', 'Bob']), []);
  assert.deepEqual(mod.validateRelationshipProposals(proposal, story, ['Alice', 'ALICE', 'Bob']), []);
  const spacedProposal = [{ source: 'Alice Smith', target: 'Bob', type: '朋友', evidence: 'Alice Smith 与 Bob 是朋友。' }];
  assert.deepEqual(mod.validateRelationshipProposals(spacedProposal, spacedProposal[0].evidence, ['Alice Smith', ' Alice   Smith ', 'Bob']), []);
  assert.equal(mod.validateRelationshipProposals(proposal, story, ['Alice', 'Bob']).length, 1);
}

// JSON tuple grouping remains collision-safe for legacy names containing the old delimiter.
{
  const story = 'A 与 B 是亲属。C 与 D 是师徒。';
  const proposals = [
    { source: 'A\u0000B', target: 'C', type: '同事', evidence: 'A 与 B 是亲属' },
    { source: 'A', target: 'B\u0000C', type: '同事', evidence: 'C 与 D 是师徒' },
  ];
  const accepted = mod.validateRelationshipProposals(proposals, story, ['A\u0000B', 'C', 'A', 'B\u0000C']);
  assert.equal(accepted.length, 2);
  assert.equal(mod.groupRelationshipProposalsByPair(accepted).length, 2);
}

// Same pair, multiple types and reverse orientation are folded into one write plan;
// identity descriptors are remapped to the selected batch orientation.
{
  const story = 'Alice 是 Bob 的姐姐。Bob 是 Alice 的妹妹。Alice 与 Bob 还是师徒。';
  const accepted = mod.validateRelationshipProposals([
    { source: 'Alice', target: 'Bob', type: '姐妹', sourceIdentity: '姐姐', targetIdentity: '妹妹', evidence: 'Alice 是 Bob 的姐姐' },
    { source: 'Bob', target: 'Alice', type: '师徒', sourceIdentity: '徒弟', targetIdentity: '师父', evidence: 'Alice 与 Bob 还是师徒' },
    { source: 'Bob', target: 'Alice', type: '姐妹', sourceIdentity: '妹妹', targetIdentity: '姐姐', evidence: 'Bob 是 Alice 的妹妹' },
  ], story, ['Alice', 'Bob']);
  assert.equal(accepted.length, 2, 'same pair/type reverse evidence is coalesced');
  const batches = mod.groupRelationshipProposalsByPair(accepted);
  assert.equal(batches.length, 1);
  const plan = mod.buildRelationshipProposalWritePlan(batches[0], ['朋友']);
  assert.deepEqual(plan.nextTypes, ['朋友', '姐妹', '师徒']);
  assert.deepEqual(plan.details, [
    { type: '姐妹', aIdentity: '姐姐', bIdentity: '妹妹', fullDescription: undefined },
    { type: '师徒', aIdentity: '师父', bIdentity: '徒弟', fullDescription: undefined },
  ]);
  assert.equal(plan.exceedsTypeLimit, false);

  const omitted = mod.validateRelationshipProposals([
    { source: 'Alice', target: 'Bob', type: '普通朋友', evidence: 'Alice 与 Bob 是普通朋友。' },
  ], 'Alice 与 Bob 是普通朋友。', ['Alice', 'Bob']);
  const omittedPlan = mod.buildRelationshipProposalWritePlan(omitted, []);
  assert.equal(omittedPlan.details[0].aIdentity, undefined);
  assert.equal(omittedPlan.details[0].bIdentity, undefined);
  assert.equal(omittedPlan.details[0].fullDescription, undefined,
    'omitted optional identity descriptors remain omitted rather than being invented');
}

// A pair candidate batch is preflighted as a whole at 31/32/33 boundaries.
{
  const proposals = [
    { source: 'Alice', target: 'Bob', type: '关系甲', evidence: 'Alice 与 Bob 确立关系甲。' },
    { source: 'Bob', target: 'Alice', type: '关系乙', evidence: 'Alice 与 Bob 确立关系乙。' },
  ];
  const story = proposals.map(item => item.evidence).join('');
  const accepted = mod.validateRelationshipProposals(proposals, story, ['Alice', 'Bob']);
  const [batch] = mod.groupRelationshipProposalsByPair(accepted);
  const thirty = mod.buildRelationshipProposalWritePlan(batch.slice(0, 1), Array.from({ length: 30 }, (_, i) => `旧关系${i}`));
  assert.equal(thirty.nextTypes.length, 31);
  assert.equal(thirty.exceedsTypeLimit, false);
  const thirtyOne = mod.buildRelationshipProposalWritePlan(batch.slice(0, 1), Array.from({ length: 31 }, (_, i) => `旧关系${i}`));
  assert.equal(thirtyOne.nextTypes.length, 32);
  assert.equal(thirtyOne.exceedsTypeLimit, false);
  const overflowFromThirtyOne = mod.buildRelationshipProposalWritePlan(batch, Array.from({ length: 31 }, (_, i) => `旧关系${i}`));
  assert.equal(overflowFromThirtyOne.nextTypes.length, 33);
  assert.equal(overflowFromThirtyOne.exceedsTypeLimit, true);
  const overflowFromThirtyTwo = mod.buildRelationshipProposalWritePlan(batch.slice(0, 1), Array.from({ length: 32 }, (_, i) => `旧关系${i}`));
  assert.equal(overflowFromThirtyTwo.exceedsTypeLimit, true);
  const legacyOverflow = mod.buildRelationshipProposalWritePlan(batch.slice(0, 1), Array.from({ length: 33 }, (_, i) => `旧关系${i}`));
  assert.equal(legacyOverflow.exceedsTypeLimit, true);
}



// Marriage conflicts retain the old policy scope: reject a conflicting new
// marriage label without blocking unrelated social labels in the same batch;
// an already-present conflicting marriage still blocks any pair update.
{
  const proposals = [
    { source: 'Alice', target: 'Bob', type: '朋友', evidence: 'Alice 与 Bob 是朋友。' },
    { source: 'Alice', target: 'Bob', type: '妻子', evidence: 'Alice 与 Bob 是夫妻。' },
  ];
  const filteredNewMarriage = mod.filterRelationshipProposalBatchForMarriageConflict(proposals, [], true);
  assert.deepEqual(filteredNewMarriage.acceptedProposals.map(item => item.type), ['朋友']);
  assert.deepEqual(filteredNewMarriage.rejectedMarriageTypes, ['妻子']);
  assert.equal(filteredNewMarriage.rejectAllForExistingMarriageConflict, false);

  const filteredExistingMarriage = mod.filterRelationshipProposalBatchForMarriageConflict(proposals, ['妻子'], true);
  assert.deepEqual(filteredExistingMarriage.acceptedProposals, []);
  assert.equal(filteredExistingMarriage.rejectAllForExistingMarriageConflict, true);

  const noConflict = mod.filterRelationshipProposalBatchForMarriageConflict(proposals, [], false);
  assert.deepEqual(noConflict.acceptedProposals, proposals);
  assert.deepEqual(noConflict.rejectedMarriageTypes, []);
}

// Candidate count is an all-or-nothing ingress bound; it never accepts only a prefix.
{
  const make = count => Array.from({ length: count }, (_, index) => ({
    source: `来源${index}`, target: `目标${index}`, type: `类型${index}`,
    evidence: `来源${index}与目标${index}建立类型${index}。`,
  }));
  const atLimit = make(64);
  const evidenceAtLimit = atLimit.map(item => item.evidence).join('');
  const namesAtLimit = atLimit.flatMap(item => [item.source, item.target]);
  assert.equal(mod.validateRelationshipProposals(atLimit, evidenceAtLimit, namesAtLimit).length, 64);
  const overLimit = make(65);
  const evidenceOverLimit = overLimit.map(item => item.evidence).join('');
  const namesOverLimit = overLimit.flatMap(item => [item.source, item.target]);
  assert.deepEqual(mod.validateRelationshipProposals(overLimit, evidenceOverLimit, namesOverLimit), [],
    'more than 64 candidate records rejects the complete input instead of accepting its first 64 entries');
}

console.log('V20.61.14 relationship candidate batching passed: label-cap and raw-candidate-count rejection, NFKC ambiguity, collision-safe pair grouping, reverse descriptor orientation, marriage-policy scope preservation, same-pair grouping and 31/32/33 capacity preflight.');
