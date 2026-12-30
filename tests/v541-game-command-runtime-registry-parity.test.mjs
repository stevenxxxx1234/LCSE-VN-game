import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../domain/gameCommand.ts', import.meta.url), 'utf8');
const union = source.match(/export type GameCommandType\\s*=\\s*([\\s\\S]*?);/)?.[1] || '';
const registry = source.match(/export const GAME_COMMAND_TYPES:[\\s\\S]*?=\\s*\\[([\\s\\S]*?)\\];/)?.[1] || '';
const declaredTypes = [...union.matchAll(/'([^']+)'/g)].map(match => match[1]);
const registeredTypes = [...registry.matchAll(/'([^']+)'/g)].map(match => match[1]);

assert.ok(declaredTypes.length > 0, 'the GameCommandType union must remain discoverable');
assert.equal(new Set(declaredTypes).size, declaredTypes.length, 'the GameCommandType union must not contain duplicates');
assert.equal(new Set(registeredTypes).size, registeredTypes.length, 'GAME_COMMAND_TYPES must not contain duplicates');
assert.deepEqual([...registeredTypes].sort(), [...declaredTypes].sort(),
  'every statically valid GameCommandType must be accepted by the runtime whitelist, and no undeclared command may be accepted');
assert.ok(registeredTypes.includes('faction.admission.interview.salary.accept'),
  'the applicant salary acceptance command must pass runtime GameCommand validation');
console.log('PRE-CORE/V541 GameCommand union/runtime whitelist parity (' + declaredTypes.length + ' commands) — PASS');
