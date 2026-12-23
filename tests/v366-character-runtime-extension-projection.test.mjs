import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ensureCharacterActivityTimeline,
  appendRecordedCharacterEvent,
  appendCharacterSceneEntryWithResult,
  isCharacterSceneTimelineReadbackConsistent,
} from '../.test-build/domain/characterTimelineRules.js';
import { projectCharacterRuntimeExtensions } from '../.test-build/domain/characterRuntimeExtensions.js';
import { COMBAT_POLICY_DEFAULTS_V1, getBattleSkillTierProjection } from '../.test-build/domain/combatEncounterPolicy.js';

const nowHours = 24000;
const characterId = 'char_v366-runtime-projection';
const skills = [
  { id: 'cultivation-id', category: 'technique', subCategory: '主修心法' },
  { id: 'spirit-id', category: 'spirit_technique', subCategory: '精神修炼' },
  { id: 'defense-id', category: 'technique', subCategory: '防御' },
  { id: 'movement-id', category: 'technique', subCategory: '身法' },
];
const projected = {
  characterId,
  name: '扩展字段投影测试角色',
  gender: '男性',
  description: '初始简介',
  personalityTraitsText: '初始性格',
  preferences: { text: '初始喜好', isLocked: false },
  skills,
  npcAgent: { schemaVersion: 1, goals: [], memories: [], lastDecisionAtHours: 100 },
};

let timeline = ensureCharacterActivityTimeline(projected, nowHours);
timeline = appendRecordedCharacterEvent(timeline, {
  characterId, worldHour: 120, title: '既有世界事件', description: '已经发生并确认的世界事件', sourceRef: 'v366-existing-event',
});
const appended = appendCharacterSceneEntryWithResult(timeline, {
  characterId, worldHour: nowHours, segmentId: 'v366-first-story', mode: 'story',
  story: '这是一段通过既有叙事验证后提交的剧情。',
  location: { countryName: '测试国', cityName: '测试城' },
});
assert.equal(appended.status, 'retained');

const source = {
  ...projected,
  activityTimeline: appended.timeline,
  profileMemory: {
    schemaVersion: 1,
    ruleId: 'character-profile-memory-v1',
    policyId: 'character-profile-policy',
    policyVersion: 1,
    initial: {
      description: '不可变初始简介',
      personalityTraitsText: '不可变初始性格',
      preferencesText: '不可变初始喜好',
      locked: { description: true, personalityTraitsText: false, preferencesText: false },
    },
    current: {
      description: '经历后的现状简介',
      personalityTraitsText: '经历后的性格变化',
      preferencesText: '经历后的现状喜好',
    },
    updateMode: { description: 'consolidate', personalityTraitsText: 'evidence-add', preferencesText: 'consolidate' },
    lastProfileUpdateAtHours: 200,
  },
  activeCultivationMethodId: 'cultivation-id',
  activeSpiritMethodId: 'spirit-id',
  activeDefenseTechniqueId: 'defense-id',
  activeMovementTechniqueId: 'movement-id',
  battleSkillProgression: {
    schemaVersion: 1,
    ruleId: COMBAT_POLICY_DEFAULTS_V1.battleSkill.ruleId,
    experience: 1250,
    ...getBattleSkillTierProjection(1250),
    settlementReceipts: ['combat-session-1', 'combat-session-2'],
  },
  sparringInterest: 65,
  captivity: {
    schemaVersion: 1,
    captureId: 'capture-1',
    captorCharacterId: 'char_captor-1',
    capturedAtHours: 300,
    status: 'captured',
    custodyLocationKind: 'captor-residence',
    custodyLocationId: 'captor-residence:char_captor-1',
    rescueEligible: true,
  },
  combatDispositionReceiptId: 'combat-death-receipt-1',
  receivedRansomAssetCredentials: [{
    schemaVersion: 1,
    credentialId: 'ransom-credential-1',
    assetKind: 'real_estate',
    assetId: 'asset-1',
    issuerCharacterId: 'char_issuer-1',
    beneficiaryCharacterId: characterId,
    captiveCharacterId: 'char_captive-1',
    issuedAtHours: 400,
    status: 'issued',
    ruleId: 'ransom-asset-transfer-v1',
    transferAuthority: 'asset-ownership',
  }],
};

// This is the exact projection boundary used by CharacterStore: the newly built
// core object has no extension fields, while `source` carries the merged old state.
const result = projectCharacterRuntimeExtensions(source, projected, nowHours);
assert.equal(result.activityTimeline.entries.some(row => row.id === appended.entryId), true,
  'scene evidence must survive CharacterStore canonical reconstruction');
assert.equal(result.activityTimeline.entries.some(row => row.id === 'event:' + characterId + ':v366-existing-event'), true,
  'existing timeline evidence must not be erased by an unrelated Character update');
assert.equal(isCharacterSceneTimelineReadbackConsistent(appended, result.activityTimeline), true,
  'the same canonicalization used by the store must satisfy the scene readback contract');
assert.equal(result.profileMemory.initial.description, '不可变初始简介');
assert.equal(result.profileMemory.current.description, '经历后的现状简介');
assert.equal(result.profileMemory.lastProfileUpdateAtHours, 200);
assert.equal(result.activeCultivationMethodId, 'cultivation-id');
assert.equal(result.activeSpiritMethodId, 'spirit-id');
assert.equal(result.activeDefenseTechniqueId, 'defense-id');
assert.equal(result.activeMovementTechniqueId, 'movement-id');
assert.deepEqual(result.battleSkillProgression, source.battleSkillProgression);
assert.equal(result.sparringInterest, 65);
assert.deepEqual(result.captivity, source.captivity);
assert.equal(result.combatDispositionReceiptId, 'combat-death-receipt-1');
assert.deepEqual(result.receivedRansomAssetCredentials, source.receivedRansomAssetCredentials);

// Invalid optional references are never promoted into authoritative runtime state.
const invalid = projectCharacterRuntimeExtensions({
  ...source,
  activeCultivationMethodId: 'spirit-id',
  activeSpiritMethodId: 'missing-ability',
  activeDefenseTechniqueId: 'movement-id',
  activeMovementTechniqueId: 'defense-id',
  sparringInterest: 101,
  captivity: { ...source.captivity, captorCharacterId: characterId },
  combatDispositionReceiptId: '   ',
  battleSkillProgression: { ...source.battleSkillProgression, experience: -1 },
  receivedRansomAssetCredentials: [{ ...source.receivedRansomAssetCredentials[0], credentialId: '' }],
}, projected, nowHours);
assert.equal(invalid.activeCultivationMethodId, undefined);
assert.equal(invalid.activeSpiritMethodId, undefined);
assert.equal(invalid.activeDefenseTechniqueId, undefined);
assert.equal(invalid.activeMovementTechniqueId, undefined);
assert.equal(invalid.sparringInterest, undefined);
assert.equal(invalid.captivity, undefined);
assert.equal(invalid.combatDispositionReceiptId, undefined);
assert.equal(invalid.battleSkillProgression, undefined);
assert.deepEqual(invalid.receivedRansomAssetCredentials, []);

// A full bounded timeline must retain the policy-approved drop result and counter.
let full = ensureCharacterActivityTimeline(projected, nowHours);
for (let index = 0; index < 240; index += 1) {
  full = appendRecordedCharacterEvent(full, {
    characterId, worldHour: 100 + index, title: `记录事件${index}`,
    description: `重要记录${index}`, sourceRef: `v366-overflow-${index}`,
  });
}
const dropped = appendCharacterSceneEntryWithResult(full, {
  characterId, worldHour: nowHours, segmentId: 'v366-overflow-scene', mode: 'story', story: '被既有证据优先级保留策略压缩的剧情。',
});
assert.equal(dropped.status, 'dropped_by_retention');
const droppedProjection = projectCharacterRuntimeExtensions({ ...source, activityTimeline: dropped.timeline }, projected, nowHours);
assert.equal(isCharacterSceneTimelineReadbackConsistent(dropped, droppedProjection.activityTimeline), true,
  'the sanitizer must preserve the intentional retention outcome and its evidence counter');

// Integration guard: CharacterStore must pass the pre-rebuild merged source into
// the extension projection after constructing the canonical core character.
const store = readFileSync('stores/useCharacterStore.ts', 'utf8');
assert.match(store, /projectCharacterRuntimeExtensions\(\s*merged as Character,\s*finalCharacter,/);
assert.match(store, /Object\.assign\(finalCharacter, projectCharacterRuntimeExtensions/);
assert.ok(store.indexOf('Object.assign(finalCharacter, projectCharacterRuntimeExtensions')
  < store.indexOf('finalCharacter.combatStats = calculateCombatStats(finalCharacter)'),
  'selected defense/movement methods must be restored before combat-stat calculation');
assert.doesNotMatch(store, /ensureCharacterActivityTimeline\(finalCharacter,/,
  'do not reinitialize a newly reconstructed character that omitted its source timeline');

// Existing NPC practice path must still route selected-method patches through the
// authoritative Character sanitizer that now preserves their versioned references.
const abilityService = readFileSync('services/abilityService.ts', 'utf8');
assert.match(abilityService, /updateCharacterSkills\(current\.characterId!, currentSkills\.map\(skill => skill\.id === contract\.abilityId \? updated : skill\), undefined, activeMethodPatch\)/);

console.log('V366 Character runtime extension projection integration tests passed.');
