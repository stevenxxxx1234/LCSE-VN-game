import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const saves = require('../.test-build/domain/saveBundleContract.js');
const graph = require('../.test-build/domain/persistentGraphPreflight.js');

const wrap = state => JSON.stringify({ state, version: 0 });
const baseData = () => Object.fromEntries(saves.CURRENT_GAME_SAVE_KEYS.map(key => [key, null]));
const makeBundle = data => saves.createSaveBundle({ data, createdAt: '2026-12-06T00:00:00.000Z' });
const snapshot = (id = 'erotic-snapshot-0001') => ({
  id, mode: 'story', createdAt: 1, status: 'committed',
  game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 0, startYear: 1, lastNpcUpdateInHours: 0, worldVersion: 0, isStoryCruising: false },
  characters: { protagonistId: null, ecsState: {} },
  inventory: { inventory: [] }, world: { worldEvents: [], countries: [], cultivationSystemMap: {} },
  relations: { edges: {} }, journal: { goals: [], rumors: [], trackedGoalId: null },
  eroticStatus: { cards: { Alice: { desireValue: 35, bodyDetails: { lips: 'description' }, stats: { sceneOrgasms: 2 } } } },
  interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
});

// Legacy cards may omit recently-added display fields, details and counters;
// defaults are deterministic and match createEmptyEroticCard.
const normalizedLegacy = graph.normalizeEroticStatusCards({
  Alice: { desireValue: 0, bodyDetails: { lips: 'old detail' }, stats: { sceneOrgasms: 2 } },
  Bob: { characterName: 'Bob' },
});
assert.equal(normalizedLegacy.Alice.characterName, 'Alice', 'legacy display name is derived from the stable map key');
assert.equal(normalizedLegacy.Alice.desireValue, 0, 'zero desire is a valid persisted value');
assert.equal(normalizedLegacy.Alice.identity, '');
assert.equal(normalizedLegacy.Alice.bodyDetails.lips, 'old detail');
assert.equal(normalizedLegacy.Alice.bodyDetails.pose, '');
assert.deepEqual(normalizedLegacy.Alice.stats, {
  totalOrgasmsWithProtagonist: 0, sceneOrgasms: 2, totalCreampies: 0, sceneCreampies: 0,
});
assert.equal(normalizedLegacy.Bob.desireValue, 20);
assert.equal(normalizedLegacy.Bob.characterName, 'Bob');
assert.throws(() => graph.normalizeEroticStatusCards({ Alice: { characterName: 'Mallory' } }), /characterName 与映射键不一致/);
assert.throws(() => graph.normalizeEroticStatusCards({ Alice: { desireValue: 101 } }), /desireValue 必须是 0 至 100/);
assert.throws(() => graph.normalizeEroticStatusCards({ Alice: { desireValue: -1 } }), /desireValue 必须是 0 至 100/);
assert.throws(() => graph.normalizeEroticStatusCards({ Alice: { stats: { sceneOrgasms: -1 } } }), /非负安全整数/);
assert.throws(() => graph.normalizeEroticStatusCards({ Alice: { stats: { sceneOrgasms: 1.5 } } }), /非负安全整数/);
assert.throws(() => graph.normalizeEroticStatusCards({ Alice: { bodyDetails: { pose: 1 } } }), /bodyDetails\.pose/);
assert.throws(() => graph.normalizeEroticStatusCards({ Alice: { extraUnrecognizedField: 'do-not-drop-silently' } }), /不支持字段/);

// Prototype-sensitive display-name keys remain ordinary own properties.
const trickyCards = Object.create(null);
trickyCards['__proto__'] = { characterName: '__proto__', desireValue: 10 };
const tricky = graph.normalizeEroticStatusCards(trickyCards);
assert.equal(Object.hasOwn(tricky, '__proto__'), true);
assert.equal(tricky['__proto__'].characterName, '__proto__');

// Main save exports and imports pass through the exact same normalizer.
const mainData = baseData();
mainData.visualNovelEroticStatus_v9 = wrap({ cards: { Alice: { desireValue: 45, stats: { totalCreampies: 1 } } } });
const mainBundle = makeBundle(mainData);
const mainCards = JSON.parse(mainBundle.data.visualNovelEroticStatus_v9).state.cards;
assert.equal(mainCards.Alice.characterName, 'Alice');
assert.equal(mainCards.Alice.bodyDetails.legs, '');
assert.equal(mainCards.Alice.stats.totalCreampies, 1);
assert.equal(saves.validateSaveBundle(mainBundle).ok, true);

// Imported undo snapshots must also be migrated, not merely shape-checked.
const historyData = baseData();
historyData.visualNovelTurnHistory_v1 = wrap({ snapshots: [snapshot()] });
const historyBundle = makeBundle(historyData);
const migratedSnapshot = JSON.parse(historyBundle.data.visualNovelTurnHistory_v1).state.snapshots[0];
assert.equal(migratedSnapshot.eroticStatus.cards.Alice.characterName, 'Alice');
assert.equal(migratedSnapshot.eroticStatus.cards.Alice.desireValue, 35);
assert.equal(migratedSnapshot.eroticStatus.cards.Alice.stats.totalOrgasmsWithProtagonist, 0);

const badSnapshot = snapshot('erotic-snapshot-bad-0001');
badSnapshot.eroticStatus.cards.Alice.stats.totalCreampies = -3;
const badHistoryData = baseData();
badHistoryData.visualNovelTurnHistory_v1 = wrap({ snapshots: [badSnapshot] });
assert.throws(() => makeBundle(badHistoryData), /回合快照.*非负安全整数/);

// A valid checksum never bypasses semantic card validation.
const tampered = structuredClone(mainBundle);
tampered.data.visualNovelEroticStatus_v9 = wrap({ cards: { Alice: { desireValue: 101 } } });
tampered.includedKeys = Object.keys(tampered.data).sort();
tampered.checksum = saves.calculateSaveBundleChecksum({
  format: tampered.format, formatVersion: tampered.formatVersion,
  gameSchemaVersion: tampered.gameSchemaVersion, createdAt: tampered.createdAt,
  includedKeys: tampered.includedKeys, data: tampered.data,
});
assert.equal(saves.validateSaveBundle(tampered).ok, false);

console.log('V20.30 P1-A erotic status preflight: legacy defaults, name-key consistency, desire bounds, non-negative counters, body field typing, prototype-safe keys, main save and undo snapshot normalization passed.');
