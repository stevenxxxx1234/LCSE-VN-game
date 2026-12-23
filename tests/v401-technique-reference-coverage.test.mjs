import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const library = require('../.test-build/domain/techniqueLibraryRules.js');

const definitionId = 'techdef:v401:referenced-book';
const references = library.collectTechniqueDefinitionReferences([
  { ownerType: 'owned-book', ownerId: 'player-character-001', description: 'player inventory',
    value: { inventory: [{ id: 'book-player-001', type: 'TECHNIQUE_BOOK',
      effects: { abilityDefinition: { definitionId, definitionVersion: 1 } } }] } },
  { ownerType: 'owned-book', ownerId: 'npc-character-001', description: 'NPC inventory',
    value: { inventory: [{ id: 'book-npc-001', type: 'TECHNIQUE_BOOK',
      effects: { abilityDefinition: { definitionId, definitionVersion: 2 } } }] } },
  { ownerType: 'character-ability', ownerId: 'npc-character-001', description: 'learned runtime ability',
    value: { skills: [{ definitionId, definitionVersion: 3 }] } },
  { ownerType: 'faction-course', ownerId: 'faction-001', description: 'faction course',
    value: { learningOffers: [{ definitionId, definitionVersion: 4 }] } },
  { ownerType: 'story-archive', ownerId: 'scene-001', description: 'archived scene',
    value: { technique: { definitionId, definitionVersion: 5 } } },
]);
assert.deepEqual(references.map(row => [row.ownerType, row.ownerId, row.definitionVersion]), [
  ['owned-book', 'player-character-001', 1],
  ['owned-book', 'npc-character-001', 2],
  ['character-ability', 'npc-character-001', 3],
  ['faction-course', 'faction-001', 4],
  ['story-archive', 'scene-001', 5],
]);

const worldStore = readFileSync(new URL('../stores/useWorldStore.ts', import.meta.url), 'utf8');
assert.ok(worldStore.includes("import('./useInventoryStore')"));
assert.ok(worldStore.includes("import('./useCharacterInventoryStore')"));
assert.ok(worldStore.includes('useInventoryStore.getState().inventory'));
assert.ok(worldStore.includes('useCharacterInventoryStore.getState().inventories'));
assert.ok(worldStore.includes("ownerType: 'owned-book' as const"));
assert.ok(worldStore.includes('getStoryArchiveTechniqueDefinitionReferences(definitionId)'));
assert.ok(worldStore.includes('unknown historical references must block hard delete'),
  'a failed archive scan must never be interpreted as an empty reference set');

console.log('V401 hard-delete reference coverage includes protagonist/NPC books and append-only history — PASS');
