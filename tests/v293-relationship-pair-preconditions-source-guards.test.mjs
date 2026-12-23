import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const service = readFileSync('services/authoritativeRelationshipService.ts', 'utf8');
const helper = readFileSync('domain/relationshipPairPreconditions.ts', 'utf8');
const pairWriter = service.slice(service.indexOf('export async function syncRelationshipPair'), service.indexOf('/**\n * Collect the currently observed labels'));
assert.match(pairWriter, /assertRelationshipPairPreconditions\([\s\S]*?endpointA: a, endpointB: b/);
assert.match(pairWriter, /expectedWorldVersion,[\s\S]*?actualWorldVersion: useGameStore\.getState\(\)\.worldVersion/);
assert.match(pairWriter, /_internal_updateCharacter\(latestA\.characterId!/);
assert.match(pairWriter, /_internal_updateCharacter\(latestB\.characterId!/);
assert.match(pairWriter, /character\.characterId === latestA\.characterId/);
assert.match(helper, /isValidCharacterId\(captured\.characterId\)/);
assert.match(helper, /latest\.entityVersion !== captured\.entityVersion/);
assert.match(helper, /normalizeCharacterDisplayName/);
assert.match(helper, /latest\.name !== captured\.name/);
assert.doesNotMatch(pairWriter, /character\.characterId \|\| character\.name/,
  'the authoritative pair writer must not fall back to display-name identity resolution');
console.log('V20.61.19 production relationship pair identity-precondition source guards passed.');
