import assert from 'node:assert/strict';
import path from 'node:path';

const root = process.cwd();
const mod = await import(path.join(root, '.test-build/domain/relationshipPresentation.js'));

// Editable identity text is scoped to existing active labels and bounded.
{
  const details = mod.normalizeRelationshipPresentations(['姐妹', '师徒'], [
    { type: '姐妹', aIdentity: ' 姐姐 ', bIdentity: '妹妹', fullDescription: '同父同母的姐妹。' },
  ]);
  assert.deepEqual(details.get('姐妹'), {
    type: '姐妹', aIdentity: '姐姐', bIdentity: '妹妹', fullDescription: '同父同母的姐妹。',
  });
  assert.equal(details.has('师徒'), false);
  assert.throws(() => mod.normalizeRelationshipPresentations(['姐妹'], [{ type: '姐妹' }, { type: '姐妹' }]), /重复描述/);
  assert.throws(() => mod.normalizeRelationshipPresentations(['姐妹'], [{ type: '姐妹', aIdentity: '甲'.repeat(81) }]), /80个字符/);
  assert.throws(() => mod.normalizeRelationshipPresentations(['姐妹'], [{ type: '不存在' }]), /不在本次有效关系集合/);
  assert.throws(() => mod.normalizeRelationshipPresentations(['姐妹'], [{ type: 7 }]), /必须是文本/);
  assert.deepEqual([...mod.normalizeRelationshipPresentations(['姐妹'], undefined)], []);
}

// Partial updates preserve omitted historical descriptors; explicit blanks clear them.
{
  const priorA = { selfIdentity: '姐姐', otherIdentity: '妹妹', fullDescription: '同父同母。' };
  assert.deepEqual(mod.mergeRelationshipPresentationFields(priorA, {
    type: '姐妹', bIdentity: '小妹',
  }, 'A_TO_B'), {
    selfIdentity: '姐姐', otherIdentity: '小妹', fullDescription: '同父同母。',
  });
  assert.deepEqual(mod.mergeRelationshipPresentationFields(priorA, {
    type: '姐妹', aIdentity: '', fullDescription: '',
  }, 'A_TO_B'), {
    selfIdentity: '', otherIdentity: '妹妹', fullDescription: '',
  });
  const priorB = { selfIdentity: '妹妹', otherIdentity: '姐姐', fullDescription: '同父同母。' };
  assert.deepEqual(mod.mergeRelationshipPresentationFields(priorB, {
    type: '姐妹', aIdentity: '长姐',
  }, 'B_TO_A'), {
    selfIdentity: '妹妹', otherIdentity: '长姐', fullDescription: '同父同母。',
  });
}

// Generated candidates remain proposals until identity + verbatim narrative evidence both pass.
{
  const story = '林澈与沈月是自幼相伴的亲姐妹，林澈是姐姐，沈月是妹妹。';
  const proposals = [
    { source: '林澈', target: '沈月', type: '姐妹', sourceIdentity: '姐姐', targetIdentity: '妹妹', fullDescription: '自幼相伴的亲姐妹。', evidence: '林澈与沈月是自幼相伴的亲姐妹' },
    { source: '沈月', target: '林澈', type: '姐妹', evidence: '林澈与沈月是自幼相伴的亲姐妹' }, // reverse duplicate
    { source: '林澈', target: '未知人物', type: '朋友', evidence: '林澈与未知人物是朋友' },
    { source: '林澈', target: '沈月', type: '朋友', evidence: '林澈与沈月在茶馆相遇' }, // not a durable evidence in story
    { source: '林澈', target: '林澈', type: '姐妹', evidence: '林澈与林澈是姐妹' },
    { source: '', target: '沈月', type: '朋友', evidence: '林澈与沈月是朋友' },
  ];
  const normalized = mod.validateRelationshipProposals(proposals, story, ['林澈', '沈月']);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].source, '林澈');
  assert.equal(normalized[0].targetIdentity, '妹妹');
  assert.equal(normalized[0].evidence, '林澈与沈月是自幼相伴的亲姐妹');
  assert.deepEqual(mod.validateRelationshipProposals(proposals, '', ['林澈', '沈月']), []);
  assert.deepEqual(mod.validateRelationshipProposals(proposals, story, []), []);
}

// Reverse-oriented candidates are normalized to endpoint direction. A conflicting
// second candidate blocks the whole pair/type rather than making output order-dependent.
{
  const story = '林澈是沈月的姐姐，沈月是林澈的妹妹。';
  const consistent = mod.validateRelationshipProposals([
    { source: '林澈', target: '沈月', type: '姐妹', sourceIdentity: '姐姐', targetIdentity: '妹妹', evidence: '林澈是沈月的姐姐' },
    { source: '沈月', target: '林澈', type: '姐妹', sourceIdentity: '妹妹', targetIdentity: '姐姐', evidence: '沈月是林澈的妹妹' },
  ], story, ['林澈', '沈月']);
  assert.equal(consistent.length, 1);
  assert.equal(consistent[0].sourceIdentity, '姐姐');
  assert.equal(consistent[0].targetIdentity, '妹妹');
  assert.deepEqual(mod.validateRelationshipProposals([
    { source: '林澈', target: '沈月', type: '姐妹', sourceIdentity: '姐姐', targetIdentity: '妹妹', evidence: '林澈是沈月的姐姐' },
    { source: '沈月', target: '林澈', type: '姐妹', sourceIdentity: '姐姐', targetIdentity: '妹妹', evidence: '沈月是林澈的妹妹' },
  ], story, ['林澈', '沈月']), [], 'contradictory inverse descriptors must fail closed');
}

// Missing old-side data is incomplete, while distinct non-empty mirrored data is a conflict.
{
  const local = [{ type: '姐妹', selfIdentity: '姐姐', otherIdentity: '', fullDescription: '同父同母。' }];
  const reverse = [{ type: '姐妹', selfIdentity: '妹妹', otherIdentity: '姐姐', fullDescription: '同父同母。' }];
  assert.deepEqual(mod.findMirroredRelationshipPresentationConflicts(local, reverse, '姐妹'), []);
  assert.deepEqual(mod.findMirroredRelationshipPresentationConflicts(
    [{ type: '姐妹', selfIdentity: '姐姐', otherIdentity: '妹妹' }],
    [{ type: '姐妹', selfIdentity: '姐姐', otherIdentity: '姐姐' }],
    '姐妹',
  ), ['人物B身份称谓']);
  assert.deepEqual(mod.findMirroredRelationshipPresentationConflicts(
    [{ type: '姐妹', fullDescription: '同父同母。' }, { type: '姐妹', fullDescription: '自幼相伴。' }],
    [], '姐妹',
  ), ['完整关系说明']);
  assert.deepEqual(mod.findMirroredRelationshipPresentationConflicts(local, reverse, '朋友'), []);
}

console.log('V20.61.10 relationship presentation compatibility tests passed');
