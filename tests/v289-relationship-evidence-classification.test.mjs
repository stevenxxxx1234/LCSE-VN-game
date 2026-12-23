import assert from 'node:assert/strict';
import { classifyRelationshipEvidence } from '../.test-build/domain/relationshipEvidence.js';
import { validateRelationshipProposals } from '../.test-build/domain/relationshipPresentation.js';

const names = ['林岚', '周明'];
const proposal = (evidence, type = '姐姐') => ({
  source: '林岚', target: '周明', type, evidence,
});
const validate = (story, evidence = story, type = '姐姐') =>
  validateRelationshipProposals([proposal(evidence, type)], story, names);

// A narrowly explicit, name-bound statement remains eligible.
{
  const story = '林岚是周明的姐姐。';
  const decision = classifyRelationshipEvidence({
    evidenceText: story, evidence: story, source: '林岚', target: '周明', type: '姐姐',
  });
  assert.equal(decision.status, 'NO_KNOWN_AMBIGUITY');
  assert.equal(validate(story).length, 1);
}

// Exact substring inclusion alone must not promote these ambiguous statements.
const deferredCases = [
  ['negation', '林岚不是周明的姐姐。', '姐姐', 'NEGATED'],
  ['negation after claim', '林岚是周明的姐姐，但其实并不是。', '姐姐', 'NEGATED'],
  ['no relationship', '林岚与周明没有任何关系。', '普通朋友', 'NEGATED'],
  ['quoted speech', '林岚对周明说：“我是你的姐姐。”', '姐姐', 'QUOTED_SPEECH'],
  ['hypothetical', '如果林岚是周明的姐姐，她就会照顾他。', '姐姐', 'HYPOTHETICAL'],
  ['rumor', '传闻林岚是周明的姐姐。', '姐姐', 'REPORTED_OR_RUMORED'],
  ['rumor after claim', '林岚是周明的姐姐，这只是传闻。', '姐姐', 'REPORTED_OR_RUMORED'],
  ['uncertainty', '林岚似乎是周明的姐姐。', '姐姐', 'UNCERTAIN'],
  ['historical only', '林岚曾经是周明的姐姐。', '姐姐', 'HISTORICAL_ONLY'],
];
for (const [label, story, type, reason] of deferredCases) {
  const decision = classifyRelationshipEvidence({
    evidenceText: story, evidence: story, source: '林岚', target: '周明', type,
  });
  assert.deepEqual(decision, { status: 'UNKNOWN', reason }, `${label} must be deferred`);
  assert.equal(validate(story, story, type).length, 0, `${label} must not become a relation fact`);
}

// A later explicit denial in the same accepted narrative conflicts with an
// earlier positive sentence, so the earlier candidate is not committed.
{
  const positive = '林岚是周明的姐姐。';
  const story = `${positive}后来查证，林岚并不是周明的姐姐。`;
  const decision = classifyRelationshipEvidence({
    evidenceText: story, evidence: positive, source: '林岚', target: '周明', type: '姐姐',
  });
  assert.deepEqual(decision, { status: 'CONFLICT', reason: 'CONTRADICTED' });
  assert.equal(validate(story, positive).length, 0);
}

// A denial of an unrelated relation type must not contradict a supported
// candidate for a different type on the same pair.
{
  const positive = '林岚是周明的姐姐。';
  const story = `${positive}林岚与周明不是同事。`;
  assert.equal(validate(story, positive).length, 1);
}

// Correction clauses are evaluated independently: reject “姐姐” but keep
// the explicitly corrected “妻子” candidate.
{
  const story = '林岚不是周明的姐姐，而是周明的妻子。';
  assert.equal(validate(story, story, '姐姐').length, 0);
  assert.equal(validate(story, story, '妻子').length, 1);
}


// A negative phrase such as “没有忘记” is not itself a denial of the
// relationship and must not be confused with “没有任何关系”.
{
  const story = '林岚没有忘记周明是她的姐姐。';
  assert.equal(validate(story, story).length, 1);
}

// An unrelated quoted aside later in the sentence must not suppress a clear
// relationship assertion that appears outside the quotation.
{
  const story = '林岚是周明的姐姐，她笑着说：“今天天气不错。”';
  assert.equal(validate(story, story).length, 1);
}

// Textually missing evidence still fails closed.
assert.deepEqual(classifyRelationshipEvidence({
  evidenceText: '林岚是周明的姐姐。', evidence: '林岚是周明的妹妹。',
  source: '林岚', target: '周明', type: '妹妹',
}), { status: 'UNKNOWN', reason: 'EXACT_EVIDENCE_MISSING' });

// Common explicit spouse wording remains compatible with the game's free-text
// labels and does not require changing marriage-policy predicates.
{
  const story = '林岚与周明正式结为夫妻。';
  assert.equal(validate(story, story, '妻子').length, 1);
  assert.equal(validate(story, story, '丈夫').length, 1);
}

console.log('V20.61.15 relationship evidence classification passed: explicit positives, negation, quotes, hypotheticals, rumor, uncertainty, historical-only claims, contradiction, correction clauses while retaining the original proposal field contract.');
