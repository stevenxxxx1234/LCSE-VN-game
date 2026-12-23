import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveNpcSocialEncounterCandidate } from '../.test-build/domain/npcSocialRules.js';

const countries = [{ id: 'country-1', name: '东洲', cities: [
  { id: 'city-1', name: '临江城', factions: [] },
  { id: 'city-2', name: '京城', factions: [] },
] }];
const actor = { characterId: 'char_actor_00000001', name: '社交NPC', lifeStatus: 'alive', gender: '女性',
  location: { countryName: '东洲', cityName: '临江城' } };
const sameCity = { characterId: 'char_target_0000001', name: '同城NPC', lifeStatus: 'alive', gender: '男性',
  location: { countryName: '东洲', cityName: '临江城' } };
const otherCity = { characterId: 'char_other_00000001', name: '异城NPC', lifeStatus: 'alive', gender: '男性',
  location: { countryName: '东洲', cityName: '京城' } };

const candidate = resolveNpcSocialEncounterCandidate({ actor, candidates: [otherCity, sameCity], countries,
  protagonistId: 'char_player_00000001', worldTimeHours: 48 });
assert.equal(candidate.targetCharacterId, sameCity.characterId);
assert.equal(candidate.worldDay, 2);
assert.match(candidate.commandId, /^npc\.social\.encounter:/);
assert.equal(resolveNpcSocialEncounterCandidate({ actor: { ...actor, location: undefined }, candidates: [sameCity], countries,
  protagonistId: null, worldTimeHours: 48 }), null, 'missing location identity fails closed');
assert.equal(resolveNpcSocialEncounterCandidate({ actor, candidates: [otherCity], countries,
  protagonistId: null, worldTimeHours: 48 }), null, 'cross-city partner is not guessed or teleported');
const exclusive = { ...sameCity, gender: '男性' };
const exclusiveActor = { ...actor, protagonistExclusive: true };
assert.equal(resolveNpcSocialEncounterCandidate({ actor: exclusiveActor, candidates: [exclusive], countries,
  protagonistId: 'char_player_00000001', worldTimeHours: 48 }), null,
  'female protagonist-exclusive policy blocks non-protagonist male NPC social links');
assert.equal(resolveNpcSocialEncounterCandidate({ actor, candidates: [sameCity], countries,
  protagonistId: null, worldTimeHours: 48 }).commandId,
  resolveNpcSocialEncounterCandidate({ actor, candidates: [sameCity], countries,
    protagonistId: null, worldTimeHours: 71 }).commandId, 'same pair/day identity is stable');

const service = fs.readFileSync(new URL('../services/abilityService.ts', import.meta.url), 'utf8');
const actionHandler = fs.readFileSync(new URL('../services/actionHandler.ts', import.meta.url), 'utf8');
assert.match(service, /await markCharactersAsMet\(\[liveActor\.name, liveTarget\.name\]\)/);
assert.match(service, /NPC_SOCIAL_RELATIONSHIP_READBACK_FAILED/);
assert.match(service, /reverseSourceRef/);
assert.match(service, /NPC_SOCIAL_EXISTING_EVENT_PAIR_MISMATCH/);
assert.match(service, /NPC_SOCIAL_FINAL_READBACK_FAILED/);
assert.match(service, /addNpcMemory\(profile,[\s\S]*?type: 'relationship'/);
assert.match(service, /appendRecordedCharacterEvent\(timeline,[\s\S]*?kind|appendRecordedCharacterEvent\(timeline/);
assert.doesNotMatch(service.slice(service.indexOf('export async function executeNpcSocialEncounterDuringWorldTick'), service.indexOf('export async function studyAbilityBook')),
  /setAffinity\(|affinityValue\s*[:=].*\+|syncRelationshipPair\(/,
  'NPC social encounter must not invent affinity deltas or relationship labels');
assert.match(actionHandler, /currentIntent\?.action === 'socialize'/);
assert.match(actionHandler, /resolveNpcSocialEncounterCandidate\(/);
assert.match(actionHandler, /socialActions >= NPC_SOCIAL_RULESET_V1\.maxActionsPerTick/);
console.log('V20.71 NPC social encounter: same-city identity, deterministic daily pair, protagonist-exclusive guard, bounded execution, relationship authority reuse, verified timeline/memory — PASS');
