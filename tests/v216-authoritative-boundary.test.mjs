import assert from 'node:assert/strict';
import { runTransactionLifecycle } from '../.test-build/domain/transactionBoundary.js';
import { buildRelationshipPairProjections, pruneOrphanedRelationEdgeIds } from '../.test-build/domain/relationshipProjection.js';

{
  const calls = [];
  const result = await runTransactionLifecycle({
    begin: async () => { calls.push('begin'); return 'tx-ok'; },
    commit: async id => { calls.push(`commit:${id}`); },
    rollback: async id => { calls.push(`rollback:${id}`); },
  }, async id => { calls.push(`execute:${id}`); return 42; });
  assert.equal(result, 42);
  assert.deepEqual(calls, ['begin', 'execute:tx-ok', 'commit:tx-ok']);
}

{
  const calls = [];
  const failure = new Error('domain write failed');
  await assert.rejects(() => runTransactionLifecycle({
    begin: async () => 'tx-execute-fail',
    commit: async () => { calls.push('commit'); },
    rollback: async id => { calls.push(`rollback:${id}`); },
  }, async () => { throw failure; }), error => error === failure);
  assert.deepEqual(calls, ['rollback:tx-execute-fail']);
}

{
  const calls = [];
  const commitFailure = new Error('storage commit failed');
  await assert.rejects(() => runTransactionLifecycle({
    begin: async () => 'tx-commit-fail',
    commit: async () => { calls.push('commit'); throw commitFailure; },
    rollback: async id => { calls.push(`rollback:${id}`); },
  }, async () => 'mutated'), error => error === commitFailure);
  assert.deepEqual(calls, ['commit', 'rollback:tx-commit-fail']);
}

{
  const mutationFailure = new Error('mutation failed');
  const rollbackFailure = new Error('rollback failed');
  await assert.rejects(() => runTransactionLifecycle({
    begin: async () => 'tx-rollback-fail',
    commit: async () => {},
    rollback: async () => { throw rollbackFailure; },
  }, async () => { throw mutationFailure; }), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.errors[0], mutationFailure);
    assert.equal(error.errors[1], rollbackFailure);
    return true;
  });
}

{
  const projections = buildRelationshipPairProjections([
    { name: '乙', affinities: [{ targetName: '甲', affinityValue: 140 }, { targetName: '丙', affinityValue: NaN }], relationships: [{ with: '甲', type: '好友' }] },
    { name: '甲', affinities: [{ targetName: '乙', affinityValue: -35 }], relationships: [{ with: '乙', type: '夫妻' }, { with: '不存在', type: '错误悬空标签' }] },
    { name: '丙', affinities: [{ targetName: '不存在', affinityValue: 10 }] },
  ]);
  assert.deepEqual(projections, [{
    a: '乙', b: '甲', tags: ['夫妻', '好友'], aToB: 100, bToA: -35, met: true,
  }]);
  assert.deepEqual(pruneOrphanedRelationEdgeIds([
    { id: 'ok', a: '甲', b: '乙' }, { id: 'orphan', a: '甲', b: 'gone' },
  ], ['甲', '乙']), ['orphan']);
}

console.log('V20.16 authoritative transaction lifecycle and relationship projection tests passed');

