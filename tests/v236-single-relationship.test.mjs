import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const affinity = require('../.test-build/domain/affinityRules.js');
const projection = require('../.test-build/domain/relationshipProjection.js');
const drift = require('../.test-build/domain/affinityDriftRules.js');
const graph = require('../.test-build/domain/persistentGraphPreflight.js');
const savePreflightApi = require('../.test-build/domain/saveBundlePreflight.js');
const { ecsManager } = require('../.test-build/services/ecsManager.js');
const dualMode = require('../.test-build/services/dualModeValidator.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Legacy mode-specific duplicate rows collapse into one shared directed value.
const legacy = affinity.normalizeAffinityRecords([
  { targetName: '林澈', affinityValue: 18, track: 'normal', state: '普通' },
  { targetName: '林澈', affinityValue: 52, track: 'erotic', state: '亲密' },
  { targetName: '周明', affinityValue: 9, track: 'normal', state: '平淡' },
]);
assert.equal(legacy.length, 2);
assert.deepEqual(legacy[0], { targetName: '林澈', affinityValue: 52, state: '友好' });
assert.deepEqual(legacy[1], { targetName: '周明', affinityValue: 9, state: '普通' });
assert.equal(legacy.some(row => 'track' in row), false);
const alreadyCanonical = [{ targetName: '稳定目标', affinityValue: 25, state: '友善' }];
assert.equal(affinity.normalizeAffinityRecords(alreadyCanonical)[0], alreadyCanonical[0], 'canonical records preserve identity so no-op drift does not rewrite unrelated state');
assert.throws(() => affinity.normalizeAffinityRecords([{ targetName: '坏值', affinityValue: Number.NaN }]), /数值无效/);

// Mode changes the delta formula only; the shared value is never partitioned.
assert.equal(affinity.calculateModeAffinityDelta(10, 'story'), 10);
assert.equal(affinity.calculateModeAffinityDelta(10, 'erotic'), 15);
assert.equal(affinity.calculateModeAffinityDelta(-10, 'erotic'), -15);
assert.equal(affinity.isEroticAffinityPair('erotic', 'char_hero00001', 'char_female0001', 'char_hero00001', '男性', '女性'), true);
assert.equal(affinity.isEroticAffinityPair('erotic', 'char_npc000001', 'char_npc000002', 'char_hero00001', '男性', '女性'), false);
assert.equal(affinity.isEroticAffinityPair('erotic', 'char_hero00001', 'char_male00001', 'char_hero00001', '男性', '男性'), false);
assert.equal(affinity.isEroticAffinityPair('story', 'char_hero00001', 'char_female0001', 'char_hero00001', '男性', '女性'), false);
assert.equal(affinity.applyAffinityDelta(95, affinity.calculateModeAffinityDelta(10, 'erotic')), 100);
assert.equal(affinity.applyAffinityDelta(40, affinity.calculateModeAffinityDelta(10, 'story')), 50);

// Both action modes project to the same single edge and no edge stores a mode track.
const pair = projection.buildRelationshipPairProjections([
  { name: '主角', affinities: [
    { targetName: '林澈', affinityValue: 18 },
    { targetName: '林澈', affinityValue: 52 },
  ] },
  { name: '林澈', affinities: [{ targetName: '主角', affinityValue: 44 }] },
]);
assert.equal(pair.length, 1);
assert.equal(pair[0].aToB, 52);
assert.equal(pair[0].bToA, 44);
assert.equal('aToBTrack' in pair[0], false);
assert.equal('bToATrack' in pair[0], false);

const renamed = projection.renameRelationEdgeEndpoints({
  'Alice::Zoe': { id: 'Alice::Zoe', a: 'Alice', b: 'Zoe', tags: [], aToB: 15, bToA: 30, aToBTrack: 'normal', bToATrack: 'erotic', met: true, sources: ['legacy'] },
}, 'Zoe', 'Aaron');
assert.deepEqual(renamed['Aaron::Alice'], {
  id: 'Aaron::Alice', a: 'Aaron', b: 'Alice', tags: [], aToB: 30, bToA: 15, met: true, sources: ['legacy'],
});

const migratedEdges = graph.normalizeRelationEdges({
  'Alice::Zoe': { id: 'Alice::Zoe', a: 'Alice', b: 'Zoe', tags: [], aToB: 15, bToA: 30, aToBTrack: 'normal', bToATrack: 'erotic', met: true, sources: ['legacy'] },
});
assert.equal('aToBTrack' in migratedEdges['Alice::Zoe'], false);
assert.equal('bToATrack' in migratedEdges['Alice::Zoe'], false);

// Complete-save import/export preflight also normalizes old character-side duplicate tracks.
const saveData = {
  visualNovelInventoryState_v1: null,
  visualNovelCharacterInventories_v1: null,
  visualNovelWorldState_v2: null,
  visualNovelRelationEdges_v18: null,
  visualNovelJournalState_v1: null,
  visualNovelEroticStatus_v9: null,
  visualNovelTurnHistory_v1: null,
  visualNovelCharacterState_v10: JSON.stringify({ state: {
    protagonistId: 'char_hero00001',
    ecsState: {
      hero: { id: 'hero', components: { character: { characterId: 'char_hero00001', name: '主角', gender: '男性', affinities: [] } } },
      female: { id: 'female', components: { character: { characterId: 'char_female0001', name: '林澈', gender: '女性', affinities: [
        { targetName: '主角', affinityValue: 18, track: 'normal', state: '普通' },
        { targetName: '主角', affinityValue: 52, track: 'erotic', state: '亲密' },
      ] } } },
    },
  }, version: 0 }),
};
const migratedSave = savePreflightApi.preflightAndMigrateSaveOwnership(saveData);
const migratedCharacterState = JSON.parse(migratedSave.visualNovelCharacterState_v10).state;
const migratedFemale = migratedCharacterState.ecsState.female.components.character;
assert.deepEqual(migratedFemale.affinities, [{ targetName: '主角', affinityValue: 52, state: '友好' }]);

// Passive drift applies to the one shared relationship regardless of its legacy origin.
const drifted = drift.planPassiveAffinityDrift([
  { femaleCharacterId: 'char_female0001', targetName: '主角', maleCharm: 90, femalePrefersStrength: true,
    affinities: [
      { targetName: '主角', affinityValue: 10, state: '普通', track: 'normal' },
      { targetName: '主角', affinityValue: 50, state: '亲密', track: 'erotic' },
    ] },
], 10).get('char_female0001');
assert.equal(drifted.length, 1);
assert.equal(drifted[0].affinityValue, 51);
assert.equal('track' in drifted[0], false);

// Old ECS saves are normalized before replacing the live identity map.
ecsManager.fromJSON({
  female: { id: 'female', components: { character: {
    characterId: 'char_female0001', name: '林澈', gender: '女性', affinities: [
      { targetName: '主角', affinityValue: 18, track: 'normal', state: '普通' },
      { targetName: '主角', affinityValue: 52, track: 'erotic', state: '亲密' },
    ],
  } } },
  hero: { id: 'hero', components: { character: { characterId: 'char_hero00001', name: '主角', gender: '男性', affinities: [] } } },
});
const hydrated = ecsManager.getComponent('char_female0001', 'character');
assert.deepEqual(hydrated.affinities, [{ targetName: '主角', affinityValue: 52, state: '友好' }]);

const action = read('services/actionHandler.ts');
const engine = read('services/interactionEngine.ts');
const characterStore = read('stores/useCharacterStore.ts');
const relationStore = read('stores/useRelationStore.ts');
const savePreflight = read('domain/saveBundlePreflight.ts');
const worldPolicy = read('domain/worldContentPolicy.ts');
const dualValidator = read('services/dualModeValidator.ts');
assert.match(action, /projectCommittedNarrativeRelationships[\s\S]*?updateAffinitiesFromStory\([\s\S]*?mode === 'interaction' \? 'erotic' : 'story'/);
assert.match(engine, /calculateModeAffinityDelta\(value, deltaMode\)/);
assert.match(characterStore, /merged\.affinities = normalizeAffinityRecords\(merged\.affinities\)/);
assert.match(relationStore, /migrateRelationState/);
assert.match(relationStore, /stripLegacyTrackMetadata/);
assert.match(savePreflight, /affinities: normalizeAffinityRecords\(sourceCharacter\.affinities\)/);
assert.doesNotMatch(`${action}\n${engine}\n${characterStore}`, /affinity\.track|aff\.track|row\.track/);
assert.doesNotMatch(`${worldPolicy}\n${dualValidator}`, /尾作为全局禁字/);
assert.match(worldPolicy, /'尾'/, 'tail remains prohibited in female-description-specific rules');
assert.match(worldPolicy, /'花'/, 'flower is handled by contextual metaphor validation');
assert.match(dualValidator, /findFemaleContextHits/);
assert.match(dualValidator, /femaleNames/);
assert.match(read('services/actionHandler.ts'), /\.\.\.\(segment\.charactersInScene \|\| \[\]\)\.filter\(character => \['女性', '女'\]\.includes\(String\(character\.gender \|\| ''\)\.trim\(\)\)\)\.map\(character => character\.name\)/, 'new female NPCs in the generated scene must also be included in the female-language validation context');
assert.equal(dualMode.validateDualModeText('她手持一束花，站在庭院里。', false, ['林澈']).ok, true);
assert.equal(dualMode.validateDualModeText('林澈是一朵花。', false, ['林澈']).ok, false);
assert.equal(dualMode.validateDualModeText('尾款将在月底结清。', false, ['林澈']).ok, true);
assert.equal(dualMode.validateDualModeText('尸体出现在房间。', false).ok, false);
assert.match(engine, /isEroticAffinityPair\(mode, sourceChar\.characterId, targetChar\.characterId, protagonistId, sourceChar\.gender, targetChar\.gender\)/);

console.log('V20.36 single relationship, mode-specific delta, legacy migration, shared passive drift and scoped content policy passed');
