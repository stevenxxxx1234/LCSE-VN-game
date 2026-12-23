import assert from 'node:assert/strict';
import path from 'node:path';
const root = process.cwd();
const { inspectRelationshipPairReadback, assertRelationshipPairReadback } = await import(path.join(root, '.test-build/domain/relationshipPairReadback.js'));
const { runTransactionLifecycle } = await import(path.join(root, '.test-build/domain/transactionBoundary.js'));

const clone = value => structuredClone(value);
function fixture() {
  return {
    characters: {
      Alice: { name: 'Alice', relationships: [], affinities: [{ targetName: 'Bob', affinityValue: 12 }] },
      Bob: { name: 'Bob', relationships: [], affinities: [{ targetName: 'Alice', affinityValue: -4 }] },
    },
    edges: {}, commits: 0,
  };
}
function readback(state, a = 'Alice', b = 'Bob', types = ['姐妹']) {
  const ca = state.characters[a]; const cb = state.characters[b];
  const edge = state.edges[[a, b].sort().join('::')];
  return inspectRelationshipPairReadback({
    aName: a, bName: b, expectedTypes: types,
    aRelationships: ca.relationships, bRelationships: cb.relationships, edge,
    aAffinity: ca.affinities.find(row => row.targetName === b)?.affinityValue,
    bAffinity: cb.affinities.find(row => row.targetName === a)?.affinityValue,
  });
}
async function commitPair(state, a, b, types, { failAfterA = false, corruptEdge = false } = {}) {
  return runTransactionLifecycle({
    begin: async () => { state.before = clone({ characters: state.characters, edges: state.edges }); return `tx:${a}:${b}`; },
    commit: async () => { state.commits += 1; delete state.before; },
    rollback: async () => {
      state.characters = clone(state.before.characters);
      state.edges = clone(state.before.edges);
      delete state.before;
    },
  }, async () => {
    state.characters[a].relationships = [...state.characters[a].relationships.filter(row => row.with !== b), ...types.map(type => ({ with: b, type }))];
    if (failAfterA) throw new Error('injected between Character projection writes');
    state.characters[b].relationships = [...state.characters[b].relationships.filter(row => row.with !== a), ...types.map(type => ({ with: a, type }))];
    const [x, y] = [a, b].sort();
    const affinityAB = state.characters[a].affinities.find(row => row.targetName === b)?.affinityValue ?? 0;
    const affinityBA = state.characters[b].affinities.find(row => row.targetName === a)?.affinityValue ?? 0;
    state.edges[[x, y].join('::')] = {
      a: x, b: y, tags: corruptEdge ? ['错误标签'] : [...types],
      aToB: a === x ? affinityAB : affinityBA,
      bToA: a === x ? affinityBA : affinityAB,
    };
    assertRelationshipPairReadback({
      aName: a, bName: b, expectedTypes: types,
      aRelationships: state.characters[a].relationships,
      bRelationships: state.characters[b].relationships,
      edge: state.edges[[x, y].join('::')], aAffinity: affinityAB, bAffinity: affinityBA,
    });
  });
}

// A healthy readback requires both Character directions and the RelationEdge.
{
  const state = fixture();
  await commitPair(state, 'Alice', 'Bob', ['姐妹', '师徒']);
  assert.deepEqual(readback(state, 'Alice', 'Bob', ['姐妹', '师徒']), { ok: true, issues: [] });
  assert.equal(state.commits, 1);
}

// A failure after the first Character projection must restore every touched projection.
{
  const state = fixture();
  const before = clone({ characters: state.characters, edges: state.edges });
  await assert.rejects(commitPair(state, 'Alice', 'Bob', ['姐妹'], { failAfterA: true }), /injected between/);
  assert.deepEqual({ characters: state.characters, edges: state.edges }, before);
  assert.equal(state.commits, 0);
}

// A successful write with a bad Edge readback is also rolled back, not committed.
{
  const state = fixture();
  const before = clone({ characters: state.characters, edges: state.edges });
  await assert.rejects(commitPair(state, 'Alice', 'Bob', ['姐妹'], { corruptEdge: true }), /读回校验失败/);
  assert.deepEqual({ characters: state.characters, edges: state.edges }, before);
  assert.equal(state.commits, 0);
}

// A failed pair is isolated from the next independently transacted pair.
{
  const state = fixture();
  state.characters.Cara = { name: 'Cara', relationships: [], affinities: [{ targetName: 'Dan', affinityValue: 7 }] };
  state.characters.Dan = { name: 'Dan', relationships: [], affinities: [{ targetName: 'Cara', affinityValue: 8 }] };
  await assert.rejects(commitPair(state, 'Alice', 'Bob', ['姐妹'], { failAfterA: true }));
  await commitPair(state, 'Cara', 'Dan', ['同事']);
  assert.deepEqual(readback(state, 'Alice', 'Bob', ['姐妹']), { ok: false, issues: ['A_CHARACTER_RELATIONSHIP_MISMATCH', 'B_CHARACTER_RELATIONSHIP_MISMATCH', 'RELATION_EDGE_MISSING'] });
  assert.deepEqual(readback(state, 'Cara', 'Dan', ['同事']), { ok: true, issues: [] });
  assert.equal(state.commits, 1);
}

// Fail-closed diagnostics for stale or mismatched projections.
{
  const report = inspectRelationshipPairReadback({
    aName: 'Alice', bName: 'Bob', expectedTypes: ['姐妹'],
    aRelationships: [{ with: 'Bob', type: '姐妹' }], bRelationships: [],
    edge: { a: 'Alice', b: 'Bob', tags: ['姐妹'], aToB: 12, bToA: -4 },
  });
  assert.equal(report.ok, false);
  assert.deepEqual(report.issues, ['B_CHARACTER_RELATIONSHIP_MISMATCH']);
}

// Directed affinity readback respects the Edge's sorted endpoint orientation.
{
  const report = inspectRelationshipPairReadback({
    aName: 'Alice', bName: 'Bob', expectedTypes: ['姐妹'],
    aRelationships: [{ with: 'Bob', type: '姐妹' }],
    bRelationships: [{ with: 'Alice', type: '姐妹' }],
    edge: { a: 'Alice', b: 'Bob', tags: ['姐妹'], aToB: 11, bToA: -4 },
    aAffinity: 12, bAffinity: -4,
  });
  assert.equal(report.ok, false);
  assert.deepEqual(report.issues, ['A_AFFINITY_PROJECTION_MISMATCH']);

  const reversed = inspectRelationshipPairReadback({
    aName: 'Alice', bName: 'Bob', expectedTypes: ['姐妹'],
    aRelationships: [{ with: 'Bob', type: '姐妹' }],
    bRelationships: [{ with: 'Alice', type: '姐妹' }],
    edge: { a: 'Bob', b: 'Alice', tags: ['姐妹'], aToB: -4, bToA: 12 },
    aAffinity: 12, bAffinity: -4,
  });
  assert.equal(reversed.ok, true, 'directed values are mapped correctly when the edge endpoints are reversed');
}

console.log('V20.61.17 relationship pair readback and failure-injection contracts passed.');
