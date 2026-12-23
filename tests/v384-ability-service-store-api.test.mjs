import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../services/abilityService.ts', import.meta.url), 'utf8');
const start = source.indexOf('function updateCharacterSkills(');
assert.notEqual(start, -1, 'shared Character skill writer must exist');
const nextFunction = source.indexOf('\nasync function runAbilityCommand', start);
assert.notEqual(nextFunction, -1, 'shared writer boundary must remain identifiable');
const writer = source.slice(start, nextFunction);

assert.match(writer, /characterStore\.sanitizeAndCalculateStats/,
  'the Character Store snapshot supplies the canonical sanitizer');
assert.match(writer, /ecsManager\.updateComponent\(characterId, 'character'/,
  'the validated Character must be written to the authoritative ECS entity');
assert.match(writer, /useCharacterStore\.setState\(state\s*=>\s*\(\{\s*version:\s*state\.version\s*\+\s*1\s*\}\)\)/,
  'the Zustand StoreApi must notify subscribers only after the ECS write');
assert.doesNotMatch(writer, /characterStore\.setState\s*\(/,
  'getState() returns a snapshot, not an object exposing setState()');
assert.ok(writer.indexOf('ecsManager.updateComponent') < writer.indexOf('useCharacterStore.setState'),
  'subscriber notification must follow successful authoritative ECS write');

const callsites = (source.match(/updateCharacterSkills\(/g) || []).length - 1;
assert.ok(callsites >= 10, 'the common writer must continue serving the established skill-operation paths');
console.log(`V384 ability-service StoreApi guard: shared writer ordering and ${callsites} operation callsites passed.`);
