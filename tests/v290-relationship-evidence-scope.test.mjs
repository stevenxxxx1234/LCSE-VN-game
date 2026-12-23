import assert from 'node:assert/strict';
import { classifyRelationshipEvidence } from '../.test-build/domain/relationshipEvidence.js';
import { validateRelationshipProposals } from '../.test-build/domain/relationshipPresentation.js';

const proposal = (source, target, type, evidence) => ({ source, target, type, evidence });
const validate = (story, evidence, type = '姐姐', source = '林岚', target = '周明') =>
  validateRelationshipProposals([proposal(source, target, type, evidence)], story, [source, target]);
const classify = (story, evidence = story, type = '姐姐', source = '林岚', target = '周明') =>
  classifyRelationshipEvidence({ evidenceText: story, evidence, source, target, type });

// A negated predicate for a different relation must not leak through a
// contrast connector into the later positive relation assertion.
{
  const story = '林岚不是周明的敌人但她是周明的姐姐。';
  assert.equal(validate(story, story).length, 1);
}
{
  const story = "Lan is not Ming's enemy but Lan is Ming's sister.";
  assert.equal(validateRelationshipProposals(
    [proposal('Lan', 'Ming', 'sister', story)], story, ['Lan', 'Ming'],
  ).length, 1);
}

// An old relationship can be explicitly reaffirmed as current. Historical
// wording in an earlier clause must not poison a later current assertion.
{
  const story = '林岚曾经是周明的姐姐，但现在仍然是周明的姐姐。';
  assert.equal(classify(story).status, 'NO_KNOWN_AMBIGUITY');
  assert.equal(validate(story, story).length, 1);
}
{
  const story = "Lan used to be Ming's sister, but she is still Ming's sister.";
  assert.equal(classify(story, story, 'sister', 'Lan', 'Ming').status, 'NO_KNOWN_AMBIGUITY');
}

// A later explicit confirmation resolves a prior rumor/quote/hypothesis;
// these earlier clauses do not permanently poison the evidence.
{
  const story = '传闻林岚是周明的姐姐，但后来族谱确认林岚确实是周明的姐姐。';
  assert.equal(validate(story, story).length, 1);
}
{
  const story = '她曾问：“林岚是周明的姐姐吗？”后来族谱确认林岚确实是周明的姐姐。';
  assert.equal(validate(story, story).length, 1);
}
{
  const story = '如果林岚是周明的姐姐，她会照顾他；但后来确认林岚确实是周明的姐姐。';
  assert.equal(validate(story, story).length, 1);
}

// A trailing report/uncertainty qualifier weakens the preceding positive
// clause even when the candidate selected only the earlier substring.
{
  const story = '林岚是周明的姐姐，但这只是传闻。';
  assert.deepEqual(classify(story, '林岚是周明的姐姐'), {
    status: 'UNKNOWN', reason: 'REPORTED_OR_RUMORED',
  });
  assert.equal(validate(story, '林岚是周明的姐姐').length, 0);
}
{
  const story = '林岚是周明的姐姐，据她本人称并非如此。';
  assert.equal(classify(story, '林岚是周明的姐姐').status, 'UNKNOWN');
  assert.equal(validate(story, '林岚是周明的姐姐').length, 0);
}
{
  const story = "Lan is Ming's sister, but that is only a rumor.";
  assert.equal(classify(story, "Lan is Ming's sister", 'sister', 'Lan', 'Ming').status, 'UNKNOWN');
}

// A pronoun-only denial has unresolved endpoint/type scope. It must be
// deferred, not guessed into a definitive CONFLICT or accepted as fact.
{
  const story = '林岚是周明的姐姐，她后来否认了这一点。';
  assert.deepEqual(classify(story, '林岚是周明的姐姐'), {
    status: 'UNKNOWN', reason: 'PRONOUN_SCOPE_UNRESOLVED',
  });
  assert.equal(validate(story, '林岚是周明的姐姐').length, 0);
}
{
  const story = '林岚是周明的姐姐。她后来否认了这一点。';
  assert.equal(classify(story, '林岚是周明的姐姐').status, 'UNKNOWN');
}
{
  const story = '林岚是周明的姐姐，但她不是其姐姐。';
  assert.equal(classify(story).status, 'UNKNOWN');
}
{
  const story = "Lan is Ming's sister. She later denied it.";
  assert.equal(classify(story, "Lan is Ming's sister", 'sister', 'Lan', 'Ming').status, 'UNKNOWN');
}

// An explicit different relation denial does not invalidate the candidate;
// an explicit same-pair/same-type denial remains a hard conflict.
{
  const story = '林岚不是周明的敌人但她是周明的姐姐。';
  assert.equal(validate(story, story).length, 1);
}
{
  const story = '林岚是周明的姐姐，但王五不是李四的姐姐。';
  assert.equal(validate(story, '林岚是周明的姐姐').length, 1);
}
{
  const story = '林岚是周明的姐姐。后来林岚并不是周明的姐姐。';
  assert.deepEqual(classify(story, '林岚是周明的姐姐'), {
    status: 'CONFLICT', reason: 'CONTRADICTED',
  });
  assert.equal(validate(story, '林岚是周明的姐姐').length, 0);
}
{
  const story = '林岚与周明没有任何关系。';
  assert.deepEqual(classify(story), { status: 'UNKNOWN', reason: 'NEGATED' });
}

// A prior denial can be superseded by a later clear current confirmation;
// a later direct denial after a positive assertion remains a hard conflict.
{
  const story = '林岚原本并不是周明的姐姐，但后来族谱确认林岚是周明的姐姐。';
  assert.equal(classify(story).status, 'NO_KNOWN_AMBIGUITY');
  assert.equal(validate(story, story).length, 1);
}

// The additive construction “不但……而且……” is not a contrastive “但”
// and must not be split as a negation/correction boundary.
{
  const story = '林岚不但帮助周明，而且是周明的姐姐。';
  assert.equal(validate(story, story).length, 1);
}

// A quoted denial is conflicting reported speech, not an authoritative
// same-pair contradiction; defer it rather than converting it to CONFLICT.
{
  const story = '林岚是周明的姐姐，她后来引用：“林岚不是周明的姐姐。”';
  assert.deepEqual(classify(story), { status: 'UNKNOWN', reason: 'QUOTED_SPEECH' });
  assert.equal(validate(story, story).length, 0);
}

// Nested quotations without an independent narrator confirmation remain
// UNKNOWN. A quote about an unrelated relation does not poison the assertion.
{
  const story = '林岚转述：“周明说：‘林岚是周明的姐姐。’”';
  assert.deepEqual(classify(story), { status: 'UNKNOWN', reason: 'QUOTED_SPEECH' });
}
{
  const story = '林岚是周明的姐姐，她笑着说：“今天天气不错。”';
  assert.equal(validate(story, story).length, 1);
}

// The common exact-substring and free-string label contract remains intact.
{
  const story = '林岚与周明正式结为夫妻。';
  assert.equal(validate(story, story, '妻子').length, 1);
  assert.equal(validate(story, story, '丈夫').length, 1);
}
{
  const story = '林岚是周明的姐姐。';
  assert.deepEqual(classify(story, '林岚是周明的妹妹。'), {
    status: 'UNKNOWN', reason: 'EXACT_EVIDENCE_MISSING',
  });
}

console.log('V20.61.16 relationship evidence scope tests passed: contrast scoping, current historical reaffirmation, mixed rumor/quote/hypothesis resolution, trailing qualification, pronoun UNKNOWN, same-pair conflict scope, nested quotes and free-string compatibility.');
