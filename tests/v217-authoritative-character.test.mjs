import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [action, gameScreen, characterScreen, relationship] = await Promise.all([
  read('services/actionHandler.ts'), read('components/GameScreen.tsx'), read('components/CharacterScreen.tsx'),
  read('domain/relationshipProjection.ts'),
]);
assert.match(action, /export async function followNewNpc[\s\S]*?executeAuthoritativeMutation\(/);
assert.match(action, /beforeExecute: async \(\) => \{ await _ensureCharacterExists\(npcName, npcGender\); \}/);
assert.match(action, /export async function unfollowNpc[\s\S]*?executeAuthoritativeMutation\(/);
assert.match(action, /interaction\.removeInteractionTarget\(npcName\)[\s\S]*?interaction\.removeStoryInteractionTarget\(npcName\)/);
assert.match(action, /export async function changeCharacterGender[\s\S]*?executeAuthoritativeMutation\(/);
assert.match(action, /export async function renameCharacter[\s\S]*?executeAuthoritativeMutation\(/);
assert.match(action, /ownedFactions/);
assert.match(action, /faction\.applications/);
assert.match(action, /renameInteractionTarget\(oldName, newName\)/);
assert.match(action, /renameStoryInteractionTarget\(oldName, newName\)/);
assert.match(action, /cards\[newName\] = \{ \.\.\.previous, characterName: newName \}/);
assert.match(action, /eventBus\.emit\('character:renamed'/);
assert.match(relationship, /export function renameRelationEdgeEndpoints/);
assert.match(relationship, /aToB: directionUnchanged \? edge\.aToB : edge\.bToA/);
assert.match(gameScreen, /await actionHandler\.followNewNpc/);
assert.match(gameScreen, /await actionHandler\.unfollowNpc/);
assert.match(characterScreen, /void actionHandler\.unfollowNpc/);
console.log('V20.17 standalone character writes and cross-domain rename source guards passed');
