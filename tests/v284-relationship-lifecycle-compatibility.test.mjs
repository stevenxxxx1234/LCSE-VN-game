import assert from 'node:assert/strict';
import path from 'node:path';

const root = process.cwd();
const projection = await import(path.join(root, '.test-build/domain/relationshipProjection.js'));
const { renameRelationEdgeEndpoints } = projection;

// A lexicographic endpoint flip must retain directed values attached to the same names.
// Edge-only tags and provenance survive because rename is a re-key, not reconciliation.
{
  const source = {
    'Alice::Zoe': {
      id: 'Alice::Zoe', a: 'Alice', b: 'Zoe', aToB: 17, bToA: -24,
      tags: ['Edge-only legacy tag', '姊妹'], sources: ['legacy-import', 'story'], met: true,
    },
  };
  const result = renameRelationEdgeEndpoints(source, 'Zoe', 'Aaron');
  assert.deepEqual(result['Aaron::Alice'], {
    id: 'Aaron::Alice', a: 'Aaron', b: 'Alice', aToB: -24, bToA: 17,
    tags: ['Edge-only legacy tag', '姊妹'], sources: ['legacy-import', 'story'], met: true,
  });
  assert.deepEqual(source['Alice::Zoe'].tags, ['Edge-only legacy tag', '姊妹'], 'rename helper must not mutate source edge');
}

// A rename that would collapse two existing pairs remains rejected rather than merged.
{
  const one = { id: 'A::Z', a: 'A', b: 'Z', aToB: 1, bToA: 2, tags: ['x'], sources: [], met: true };
  const two = { id: 'A::B', a: 'A', b: 'B', aToB: 3, bToA: 4, tags: ['y'], sources: [], met: true };
  assert.throws(() => renameRelationEdgeEndpoints({ 'A::Z': one, 'A::B': two }, 'Z', 'B'), /合并/);
}

console.log('V20.61.10 relationship lifecycle compatibility tests passed');
