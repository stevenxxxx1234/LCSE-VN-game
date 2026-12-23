import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { EquipmentSlot, ItemType } = require('../.test-build/types.js');
const transaction = require('../.test-build/domain/itemTransaction.js');
const audio = require('../.test-build/domain/storyAudioProjection.js');

function item(id, type) {
  return {
    id, name: id, description: '测试情爱装备', category: '情爱妆扮', type,
    grade: { name: '一阶普通', tier: 1, rarityTier: 1 }, stats: {}, value: 10,
  };
}
const lingerie = item('lingerie_001', ItemType.LINGERIE);
const stockings = item('stockings_001', ItemType.STOCKINGS);
const femaleNpc = { characterId: 'char_female_0001', name: '女性 NPC', gender: '女性', charm: 70, equipment: {} };
const maleNpc = { characterId: 'char_male_0001', name: '男性 NPC', gender: '男性', charm: 100, equipment: {} };
const protagonist = { characterId: 'char_hero_0001', name: '主角', gender: '女性', charm: 100, equipment: {} };
function state(inventory, ownerId = null) { return { inventory: ownerId ? [] : inventory, characterInventories: ownerId ? { [ownerId]: inventory } : {}, systemInventory: [] }; }

const femaleLingerie = transaction.planEquipItem({ state: state([lingerie], femaleNpc.characterId), characters: [femaleNpc], protagonistId: protagonist.characterId, targetCharacterId: femaleNpc.characterId, itemId: lingerie.id, slot: EquipmentSlot.LINGERIE });
assert.equal(femaleLingerie.ok, true, 'female NPCs can equip lingerie');
assert.equal(femaleLingerie.targetEquipment[EquipmentSlot.LINGERIE].id, lingerie.id);

const femaleStockings = transaction.planEquipItem({ state: state([stockings], femaleNpc.characterId), characters: [femaleNpc], protagonistId: protagonist.characterId, targetCharacterId: femaleNpc.characterId, itemId: stockings.id, slot: EquipmentSlot.STOCKINGS });
assert.equal(femaleStockings.ok, true, 'female NPCs with charm 70 can equip stockings');

const femaleBelowThreshold = { ...femaleNpc, charm: 69 };
const lockedLingerie = transaction.planEquipItem({ state: state([lingerie], femaleBelowThreshold.characterId), characters: [femaleBelowThreshold], protagonistId: protagonist.characterId, targetCharacterId: femaleBelowThreshold.characterId, itemId: lingerie.id, slot: EquipmentSlot.LINGERIE });
assert.equal(lockedLingerie.ok, false, 'female NPCs below charm 70 cannot equip erotic attire');
assert.match(lockedLingerie.error, /魅力值必须达到 70/);
const femaleAboveThreshold = { ...femaleNpc, charm: 100 };
const unlockedLingerie = transaction.planEquipItem({ state: state([lingerie], femaleAboveThreshold.characterId), characters: [femaleAboveThreshold], protagonistId: protagonist.characterId, targetCharacterId: femaleAboveThreshold.characterId, itemId: lingerie.id, slot: EquipmentSlot.LINGERIE });
assert.equal(unlockedLingerie.ok, true, 'female NPCs above charm 70 can equip erotic attire');

const maleLingerie = transaction.planEquipItem({ state: state([lingerie], maleNpc.characterId), characters: [maleNpc], protagonistId: protagonist.characterId, targetCharacterId: maleNpc.characterId, itemId: lingerie.id, slot: EquipmentSlot.LINGERIE });
assert.equal(maleLingerie.ok, false);
assert.match(maleLingerie.error, /仅允许女性 NPC/);
const protagonistStockings = transaction.planEquipItem({ state: state([stockings]), characters: [protagonist], protagonistId: protagonist.characterId, targetCharacterId: protagonist.characterId, itemId: stockings.id, slot: EquipmentSlot.STOCKINGS });
assert.equal(protagonistStockings.ok, false, 'the protagonist never receives erotic-attire slots, regardless of gender');
const wrongEroticSlot = transaction.planEquipItem({ state: state([stockings], femaleNpc.characterId), characters: [femaleNpc], protagonistId: protagonist.characterId, targetCharacterId: femaleNpc.characterId, itemId: stockings.id, slot: EquipmentSlot.LINGERIE });
assert.equal(wrongEroticSlot.ok, false, 'the lingerie slot cannot accept stockings');

const history = [{ id: 'story-old', story: 'old' }, { id: 'story-new', story: 'new' }];
const attached = audio.attachAudioToStorySegment(history, 'story-new', 'data:audio/test');
assert.equal(attached[0], history[0], 'unrelated story segments remain referentially unchanged');
assert.equal(attached[1].audioUrl, 'data:audio/test');
assert.equal(audio.attachAudioToStorySegment(history, 'missing-id', 'data:audio/test'), history, 'stale audio results cannot mutate another segment');

console.log('V20.43 regression: post-commit audio projection and female-NPC-only erotic attire equipment domain checks passed.');
