import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const service = readFileSync(new URL('../services/playerJobInterviewCandidateService.ts', import.meta.url), 'utf8');
const genesis = readFileSync(new URL('../services/genesisEngine.ts', import.meta.url), 'utf8');
const lifecycle = readFileSync(new URL('../services/characterLifecycle.ts', import.meta.url), 'utf8');

assert.ok(service.includes('preparePlayerJobInterviewerCharacterDrafts'));
assert.ok(service.includes('genesisEngine.forgeCharacter(seed.name, seed.gender'));
assert.ok(service.includes('store.sanitizeAndCalculateStats(candidateInput, {})'));
assert.ok(service.includes('age: seed.age'));
assert.ok(service.includes('ageInDays: seed.age * 365'));
assert.ok(service.includes('assertUniqueCharacterDisplayName'));
assert.ok(service.includes('assertGeneratedWorldPayload(character'));
assert.ok(service.includes('assertFemaleDescriptionPayload(character'));
assert.ok(service.includes('delete character.characterId'));
assert.ok(service.includes('delete character.entityVersion'));
assert.ok(service.includes('character.relationships = []'));
assert.ok(service.includes('character.professions = []'));
assert.ok(service.includes('character.isFollowed = false'));
assert.ok(service.includes('character.affinities = []'));
assert.ok(service.includes('(character as any).professionQualifications = []'));
assert.ok(service.includes('character.assets = {'));
assert.ok(service.includes('currency: 0, incomeAccrualRemainder: 0'));
assert.ok(service.includes('ownedFactions: []'));
assert.ok(service.includes('(character as any).inheritanceEstate = []'));
assert.ok(service.includes('(character as any).serviceHistory = []'));
assert.ok(service.includes('PLAYER_JOB_INTERVIEW_CHARACTER_NAME_COLLISION_AFTER_GENERATION'));
assert.ok(genesis.includes('export async function forgeCharacter('));
assert.ok(lifecycle.includes('executeAuthoritativeMutation'));

// Profile generation must remain a preview. No CharacterStore insertion,
// authoritative mutation or relationship write occurs in this service.
for (const forbidden of [
  'executeAuthoritativeMutation',
  '_internal_addOrUpdateCharacter',
  '_internal_updateCharacter',
  'applyGeneratedRelationshipCandidatesForCharacter',
  'useRelationshipStore',
  '.setState(',
]) {
  assert.ok(!service.includes(forbidden), `candidate preview service must not commit world state: ${forbidden}`);
}
console.log('V448 full interviewer Character profile previews, adult gate, content policy and no-world-write boundary — PASS');
