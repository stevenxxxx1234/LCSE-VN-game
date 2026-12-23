import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const lifecycle = read('services/characterLifecycle.ts');
const purgeStart = lifecycle.indexOf('export async function purgeCharacterCompletely');
const purgeEnd = lifecycle.indexOf('/** 根据临时面板 + 故事上下文生成新角色 */', purgeStart);
assert.ok(purgeStart >= 0 && purgeEnd > purgeStart, 'purge function boundaries must be discoverable');
const purge = lifecycle.slice(purgeStart, purgeEnd);
assert.match(purge, /_internal_removeCharacter\(characterName, true\)[\s\S]*?pruneOrphanedRelationEdgesAfterCharacterRemoval\(\)/,
  'purge must prune orphan endpoints after removing the character');
assert.doesNotMatch(purge, /synchronizeRelationEdgesFromCharacters\s*\(/,
  'purge must not globally rebuild active relation projections');

const relationshipService = read('services/authoritativeRelationshipService.ts');
const helperStart = relationshipService.indexOf('export async function pruneOrphanedRelationEdgesAfterCharacterRemoval');
const helperEnd = relationshipService.indexOf('/** Mark mutually present characters as having met', helperStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, 'targeted orphan-pruning service boundaries must be discoverable');
const helper = relationshipService.slice(helperStart, helperEnd);
assert.match(helper, /executeAuthoritativeMutation/);
assert.match(helper, /commandType: 'relationship\.remove'/);
assert.match(helper, /origin: 'relationship:purge-orphan-edges'/);
assert.match(helper, /pruneOrphanedRelationEdgeIds/);
assert.match(helper, /liveNames/);
assert.match(helper, /liveOrphanIds/);
assert.match(helper, /relationStore\.removeEdge\(edge\.a, edge\.b\)/);
assert.doesNotMatch(helper, /upsertEdge|setTags|setAffinity|buildRelationshipPairProjections/,
  'orphan-only cleanup cannot rewrite active pair facts');

const pkg = JSON.parse(read('package.json'));
assert.match(pkg.scripts['test:v286-relationship-purge-edge-preservation'], /v286-relationship-purge-edge-preservation\.test\.mjs/);
assert.match(pkg.scripts['test:v286-relationship-purge-edge-preservation'], /v286-relationship-purge-edge-preservation-source-guards/);
console.log('V20.61.12 relationship purge edge-preservation source guards passed');
