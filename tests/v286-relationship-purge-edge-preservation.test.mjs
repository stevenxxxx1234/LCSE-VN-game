import assert from 'node:assert/strict';
import path from 'node:path';

const root = process.cwd();
const projection = await import(path.join(root, '.test-build/domain/relationshipProjection.js'));
const { pruneOrphanedRelationEdgeIds } = projection;

// Purging one identity must prune every edge to that absent endpoint, including
// Edge-only rows, without touching any unrelated active pair.
{
  const edges = {
    'A::B': {
      id: 'A::B', a: 'A', b: 'B', tags: ['Edge-only legacy label'],
      aToB: -13, bToA: 42, met: false, sources: ['legacy-edge-import'],
    },
    'A::Former': {
      id: 'A::Former', a: 'A', b: 'Former', tags: ['旧关系'],
      aToB: 5, bToA: 6, met: true, sources: ['story'],
    },
    'Former::Z': {
      id: 'Former::Z', a: 'Former', b: 'Z', tags: ['Edge-only target relation'],
      aToB: 7, bToA: 8, met: true, sources: ['legacy-edge-import'],
    },
  };
  const activeNames = ['A', 'B', 'Z'];
  const orphanIds = pruneOrphanedRelationEdgeIds(
    Object.values(edges).map(({ id, a, b }) => ({ id, a, b })), activeNames,
  );
  assert.deepEqual(orphanIds, ['A::Former', 'Former::Z']);

  const remaining = Object.fromEntries(Object.entries(edges).filter(([key]) => !orphanIds.includes(key)));
  assert.deepEqual(remaining, { 'A::B': edges['A::B'] }, 'unrelated Edge-only tags and all edge metadata must remain byte-for-byte equivalent');
  assert.deepEqual(remaining['A::B'], {
    id: 'A::B', a: 'A', b: 'B', tags: ['Edge-only legacy label'],
    aToB: -13, bToA: 42, met: false, sources: ['legacy-edge-import'],
  });
}

// Display-name reuse after a completed purge must not inherit the previous
// identity's stale edge. Only the old endpoint edge is removed before reuse.
{
  const edges = {
    'Keeper::Reused': {
      id: 'Keeper::Reused', a: 'Keeper', b: 'Reused', tags: ['旧身份关系'],
      aToB: 12, bToA: 34, met: true, sources: ['old-character'],
    },
    'Keeper::Witness': {
      id: 'Keeper::Witness', a: 'Keeper', b: 'Witness', tags: ['Edge-only active'],
      aToB: -2, bToA: 3, met: false, sources: ['legacy'],
    },
  };
  const afterPurgeNames = ['Keeper', 'Witness'];
  const orphanIds = pruneOrphanedRelationEdgeIds(
    Object.values(edges).map(({ id, a, b }) => ({ id, a, b })), afterPurgeNames,
  );
  assert.deepEqual(orphanIds, ['Keeper::Reused']);
  const afterPurge = Object.fromEntries(Object.entries(edges).filter(([key]) => !orphanIds.includes(key)));
  const afterNameReuse = ['Keeper', 'Witness', 'Reused'];
  assert.deepEqual(pruneOrphanedRelationEdgeIds(
    Object.values(afterPurge).map(({ id, a, b }) => ({ id, a, b })), afterNameReuse,
  ), [], 'new CharacterId with a reused display name starts without the old identity edge');
  assert.equal(afterPurge['Keeper::Reused'], undefined);
  assert.deepEqual(afterPurge['Keeper::Witness'], edges['Keeper::Witness']);
}

// If no endpoint is orphaned, this targeted operation selects nothing and does
// not turn into a full graph rewrite.
{
  const edges = [
    { id: 'A::B', a: 'A', b: 'B' },
    { id: 'A::C', a: 'A', b: 'C' },
  ];
  assert.deepEqual(pruneOrphanedRelationEdgeIds(edges, ['A', 'B', 'C']), []);
}

console.log('V20.61.12 purge edge preservation, orphan-only cleanup and display-name reuse tests passed');
