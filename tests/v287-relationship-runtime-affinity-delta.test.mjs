import assert from 'node:assert/strict';
import path from 'node:path';

const root = process.cwd();
const { buildChangedAffinityPairProjections } = await import(path.join(root, '.test-build/domain/relationshipProjection.js'));
const character = (name, characterId, affinities = [], relationships = []) => ({ name, characterId, affinities, relationships });

// 1. One changed direction is projected alone; an unchanged reverse direction,
// Edge tags, met and sources are outside this delta contract.
{
  const before = [
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 10 }]),
    character('Bob', 'char_BBBBBBBB', [{ targetName: 'Alice', affinityValue: 22 }]),
    character('Carol', 'char_CCCCCCCC', [{ targetName: 'Dave', affinityValue: -5 }], [{ with: 'Dave', type: '旧友' }]),
    character('Dave', 'char_DDDDDDDD'),
  ];
  const after = [
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 17 }]),
    character('Bob', 'char_BBBBBBBB', [{ targetName: 'Alice', affinityValue: 22 }]),
    character('Carol', 'char_CCCCCCCC', [{ targetName: 'Dave', affinityValue: -5 }], [{ with: 'Dave', type: '旧友' }]),
    character('Dave', 'char_DDDDDDDD'),
  ];
  assert.deepEqual(buildChangedAffinityPairProjections(before, after), [{ a: 'Alice', b: 'Bob', aToB: 17 }]);
}

// 2. Creating a real zero-value row is still a change; missing and zero are not equivalent.
{
  const before = [character('Alice', 'char_AAAAAAAA'), character('Bob', 'char_BBBBBBBB')];
  const after = [
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 0 }]),
    character('Bob', 'char_BBBBBBBB'),
  ];
  assert.deepEqual(buildChangedAffinityPairProjections(before, after), [{ a: 'Alice', b: 'Bob', aToB: 0 }]);
}

// 3. A same-name target with a new CharacterId is explicitly marked as identity-conflicted.
{
  const before = [
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 9 }]),
    character('Bob', 'char_BBBBBBBB'),
  ];
  const after = [
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 9 }]),
    character('Bob', 'char_ZZZZZZZZ'),
  ];
  assert.deepEqual(buildChangedAffinityPairProjections(before, after), [{ a: 'Alice', b: 'Bob', aToB: 9, endpointIdentityChanged: true }]);
}

// 4. Removed rows do not imply a directed Edge deletion. Deletion uses the explicit pair-removal/policy path.
{
  const before = [
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 9 }]),
    character('Bob', 'char_BBBBBBBB'),
  ];
  const after = [character('Alice', 'char_AAAAAAAA'), character('Bob', 'char_BBBBBBBB')];
  assert.deepEqual(buildChangedAffinityPairProjections(before, after), []);
}

// 5. Relationship tag / presentation-only changes do not enter an affinity delta.
{
  const before = [
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 9 }], [{ with: 'Bob', type: '姐妹', selfIdentity: '姐姐' }]),
    character('Bob', 'char_BBBBBBBB'),
  ];
  const after = [
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 9 }], [{ with: 'Bob', type: '姐妹', selfIdentity: '妹妹' }]),
    character('Bob', 'char_BBBBBBBB'),
  ];
  assert.deepEqual(buildChangedAffinityPairProjections(before, after), []);
}

// 6. Last-write-wins duplicate normalization is shared with the existing runtime affinity contract.
{
  const before = [character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 1 }, { targetName: 'Bob', affinityValue: 5 }]), character('Bob', 'char_BBBBBBBB')];
  const after = [character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 1 }, { targetName: 'Bob', affinityValue: 6 }]), character('Bob', 'char_BBBBBBBB')];
  assert.deepEqual(buildChangedAffinityPairProjections(before, after), [{ a: 'Alice', b: 'Bob', aToB: 6 }]);
}

// 7. Multiple independent pairs are deterministically ordered and preserve each side's direction.
{
  const before = [
    character('Zoe', 'char_ZZZZZZZZ', [{ targetName: 'Alice', affinityValue: 2 }]),
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Zoe', affinityValue: 4 }, { targetName: 'Bob', affinityValue: 6 }]),
    character('Bob', 'char_BBBBBBBB'),
  ];
  const after = [
    character('Zoe', 'char_ZZZZZZZZ', [{ targetName: 'Alice', affinityValue: 7 }]),
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Zoe', affinityValue: 8 }, { targetName: 'Bob', affinityValue: 9 }]),
    character('Bob', 'char_BBBBBBBB'),
  ];
  assert.deepEqual(buildChangedAffinityPairProjections(before, after), [
    { a: 'Alice', b: 'Bob', aToB: 9 },
    { a: 'Alice', b: 'Zoe', aToB: 8, bToA: 7 },
  ]);
}

// 8. No effective change produces no projection; two changed directions travel together.
{
  const unchanged = [
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 15 }]),
    character('Bob', 'char_BBBBBBBB', [{ targetName: 'Alice', affinityValue: 20 }]),
  ];
  assert.deepEqual(buildChangedAffinityPairProjections(unchanged, unchanged), []);
  const changedBoth = [
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 18 }]),
    character('Bob', 'char_BBBBBBBB', [{ targetName: 'Alice', affinityValue: 24 }]),
  ];
  assert.deepEqual(buildChangedAffinityPairProjections(unchanged, changedBoth), [
    { a: 'Alice', b: 'Bob', aToB: 18, bToA: 24 },
  ]);
}

// 9. Same-name entities that collide under the Character identity normalizer
// must not be used as unambiguous affinity projection endpoints.
{
  const before = [
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 1 }]),
    character('Bob', 'char_BBBBBBBB'),
  ];
  const after = [
    character('Alice', 'char_AAAAAAAA', [{ targetName: 'Bob', affinityValue: 2 }]),
    character('Ａlice', 'char_ZZZZZZZZ'),
    character('Bob', 'char_BBBBBBBB'),
  ];
  const delta = buildChangedAffinityPairProjections(before, after);
  assert.equal(delta.length, 1);
  assert.equal(delta[0].endpointNameAmbiguous, true);
}

// 10. Pair tuple keys are collision-safe even when imported legacy names contain NUL.
{
  const before = [
    character('A\u0000B', 'char_AAAAAAAA', [{ targetName: 'C', affinityValue: 1 }]),
    character('C', 'char_CCCCCCCC'),
    character('A', 'char_DDDDDDDD', [{ targetName: 'B\u0000C', affinityValue: 2 }]),
    character('B\u0000C', 'char_EEEEEEEE'),
  ];
  const after = [
    character('A\u0000B', 'char_AAAAAAAA', [{ targetName: 'C', affinityValue: 3 }]),
    character('C', 'char_CCCCCCCC'),
    character('A', 'char_DDDDDDDD', [{ targetName: 'B\u0000C', affinityValue: 4 }]),
    character('B\u0000C', 'char_EEEEEEEE'),
  ];
  const delta = buildChangedAffinityPairProjections(before, after);
  assert.equal(delta.length, 2, 'distinct tuples must not collide through a delimiter embedded in a legacy name');
}

console.log('V20.61.13 directed affinity delta tests passed: scoped directions, zero-row creation, identity and normalized-name conflicts, no inferred deletions, metadata isolation, duplicate normalization, pair-key safety and deterministic ordering.');
