import assert from 'node:assert/strict';
import path from 'node:path';

const root = process.cwd();
const { renameRelationEdgeEndpoints } = await import(path.join(root, '.test-build/domain/relationshipProjection.js'));

function edge(a, b, aToB, bToA, extra = {}) {
  const [x, y] = [a, b].sort();
  return {
    id: `${x}::${y}`, a: x, b: y,
    aToB: a === x ? aToB : bToA,
    bToA: a === x ? bToA : aToB,
    tags: ['朋友', 'Edge-only legacy tag'], sources: ['story', 'manual'], met: true,
    ...extra,
  };
}

function directedValuesAfterRename(source, oldName, newName) {
  const result = renameRelationEdgeEndpoints(source, oldName, newName);
  const sourceRows = Object.values(source);
  const resultRows = Object.values(result);
  assert.equal(resultRows.length, sourceRows.length, 're-key must preserve pair count');
  for (const before of sourceRows) {
    const renamedA = before.a === oldName ? newName : before.a;
    const renamedB = before.b === oldName ? newName : before.b;
    const [a, b] = [renamedA, renamedB].sort();
    const after = result[`${a}::${b}`];
    assert.ok(after, `renamed pair ${a}::${b} must exist`);
    assert.equal(after.a, a);
    assert.equal(after.b, b);
    assert.equal(after.id, `${a}::${b}`);
    // The value attached to the same named endpoint direction must remain unchanged.
    const beforeAB = before.aToB;
    const beforeBA = before.bToA;
    if (renamedA === a) {
      assert.equal(after.aToB, beforeAB);
      assert.equal(after.bToA, beforeBA);
    } else {
      assert.equal(after.aToB, beforeBA);
      assert.equal(after.bToA, beforeAB);
    }
    assert.deepEqual(after.tags, before.tags);
    assert.deepEqual(after.sources, before.sources);
    assert.equal(after.met, before.met);
  }
  return result;
}

// Cover both endpoint positions and both lexical-order outcomes, including Unicode names.
const cases = [
  { a: 'Alice', b: 'Zoe', oldName: 'Zoe', newName: 'Aaron' },
  { a: 'Alice', b: 'Zoe', oldName: 'Alice', newName: 'Zed' },
  { a: 'Mira', b: 'Nora', oldName: 'Mira', newName: 'Ari' },
  { a: 'Mira', b: 'Nora', oldName: 'Nora', newName: 'Zuri' },
  { a: '乙', b: '龟', oldName: '乙', newName: '丙' },
  { a: 'Alpha', b: 'βeta', oldName: 'βeta', newName: 'Aardvark' },
];
for (const item of cases) {
  const source = { [`${item.a}::${item.b}`]: edge(item.a, item.b, 31, -47) };
  const original = structuredClone(source);
  const renamed = directedValuesAfterRename(source, item.oldName, item.newName);
  assert.deepEqual(source, original, 'source graph must remain immutable');
  assert.equal(Object.keys(renamed).length, 1);
}

// Multi-edge rename preserves each neighbor's independent directed values.
{
  const source = {
    'Alice::Zoe': edge('Alice', 'Zoe', 12, -21),
    'Bob::Zoe': edge('Bob', 'Zoe', 37, -44),
    'Zoe::Yuki': edge('Zoe', 'Yuki', -8, 63),
  };
  const renamed = directedValuesAfterRename(source, 'Zoe', 'Aaron');
  assert.deepEqual(Object.keys(renamed).sort(), ['Aaron::Alice', 'Aaron::Bob', 'Aaron::Yuki']);
}

// Invalid self-relations and pair collisions must fail closed, never merge or overwrite.
{
  const self = { 'Aaron::Zoe': edge('Aaron', 'Zoe', 1, 2) };
  assert.throws(() => renameRelationEdgeEndpoints(self, 'Zoe', 'Aaron'), /自我关系/);
  const collision = {
    'Alice::Zoe': edge('Alice', 'Zoe', 1, 2),
    'Alice::Aaron': edge('Alice', 'Aaron', 3, 4),
  };
  assert.throws(() => renameRelationEdgeEndpoints(collision, 'Zoe', 'Aaron'), /合并/);
}

console.log('V20.61.21 relationship rename directed-value differential tests passed');
