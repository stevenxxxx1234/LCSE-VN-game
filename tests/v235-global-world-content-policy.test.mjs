import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const policy = require('../.test-build/domain/worldContentPolicy.js');
const { ecsManager } = require('../.test-build/services/ecsManager.js');

// The user's explicitly cited leakage cases must be rejected character-by-character.
for (const text of ['狐媚', '心猿意马', '龙蛇混杂', '蛛丝马迹', '狐狸精', '牲畜', '驴友', '羽化登仙', '尸体', '克苏鲁式恐怖', '克鲁苏式恐怖', 'Cthulhu', '重口恶心', '猎奇场景']) {
  assert.throws(() => policy.assertWorldTextAllowed(text), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', `must reject: ${text}`);
}
assert.throws(() => policy.assertWorldTextAllowed('狐\u200B媚'), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'zero-width insertion must not bypass the scanner');
assert.throws(() => policy.assertWorldTextAllowed('狐\u202E媚'), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'bidi format insertion must not bypass the scanner');
assert.throws(() => policy.assertWorldTextAllowed('狐\u034F媚'), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'combining grapheme insertion must not bypass the scanner');
assert.equal(policy.assertWorldTextAllowed('眼\u200D尾'), '眼尾', 'ordinary body-position words are not global animal-topic bans');
assert.throws(() => policy.assertFemaleDescriptionTextAllowed('她的眼\u200D尾很明显。'), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'female-description-only tail wording remains prohibited after normalization');
assert.equal(policy.assertWorldTextAllowed('尾款将在月底结清。'), '尾款将在月底结清。', 'the character 尾 is not globally banned outside female descriptions');
assert.doesNotThrow(() => policy.assertFemaleDescriptionTextAllowed('她在月底结算尾款。'), 'a financial term containing 尾 is not a female body metaphor');
assert.throws(() => policy.assertWorldTextAllowed('她像猫一样'), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');
assert.throws(() => policy.assertFemaleDescriptionPayload({ description: '魔鬼身材、天使容颜' }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');
assert.equal(policy.assertWorldTextAllowed('柳姓教授负责学院管理。'), '柳姓教授负责学院管理。', 'female-only metaphor rules must not globally ban a literal family name');
assert.throws(() => policy.assertFemaleDescriptionPayload({ description: '她的声音沙哑而磁性。' }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');
assert.throws(() => policy.assertFemaleDescriptionPayload({ description: '她的容貌如画。' }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'female comparison keywords must be rejected');
assert.throws(() => policy.assertFemaleContentPayload({ characterName: '林静', appearance: '面容如画。', bodyDetails: { lips: '自然', pose: '像花一样' } }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'nested female status-card fields must pass female-description rules');
assert.equal(policy.assertFemaleContentPayload({ characterName: '林静', appearance: '面容清秀。', bodyDetails: { lips: '自然' } }).characterName, '林静');
const legacyCard = policy.sanitizeLegacyFemaleContentPayload({ characterName: '林静', appearance: '她有狐媚的眼尾。她的面容清秀。', bodyDetails: { pose: '她像花一样。她站姿自然。' } });
assert.equal(legacyCard.appearance, '她的面容清秀。');
assert.equal(legacyCard.bodyDetails.pose, '她站姿自然。');
assert.doesNotThrow(() => policy.assertFemaleContentPayload(legacyCard));
assert.throws(() => policy.assertGeneratedWorldPayload({ gender: '女性', bodyType: '像花一样。' }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'female descriptive fields beyond the summary must be checked');
assert.throws(() => policy.assertGeneratedWorldPayload({ character: { gender: '女性', profile: { appearance: '她的眼尾很明显。' } } }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'female language context must propagate through nested generated profile objects');
assert.throws(() => policy.assertFemaleDescriptionPayload({ profile: { description: '她是一朵花。' } }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'female profile validation must inspect nested description objects');
assert.doesNotThrow(() => policy.assertGeneratedWorldPayload({ gender: '女性', inventory: [{ description: '花瓶是普通装饰物。' }] }), 'female context must not leak into literal inventory item descriptions');
assert.doesNotThrow(() => policy.assertFemaleDescriptionPayload({ inventory: [{ description: '花瓶是普通装饰物。' }], profile: { description: '她手持一束花。' } }), 'female character inventory is not a female metaphor field');
const nestedLegacyProfile = policy.sanitizeLegacyWorldPayload({ character: { gender: '女性', profile: { appearance: '她有明显眼尾。她的举止端庄。' } } });
assert.equal(nestedLegacyProfile.character.profile.appearance, '她的举止端庄。', 'legacy female profile scrub must preserve nested female context');
assert.throws(() => policy.assertFemaleContentPayload({ characterName: '林静', notes: '眼尾明显。' }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'female status-card notes are subject to the female-only tail rule');
assert.throws(() => policy.assertFemaleDescriptionTextAllowed('她是一朵花。'), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'a flower metaphor for a woman is prohibited even without a comparison keyword');
assert.doesNotThrow(() => policy.assertFemaleDescriptionTextAllowed('她手持一束花，站在庭院里。'), 'literal flower/object scene references are allowed when not used as a metaphor');
assert.equal(policy.assertWorldTextAllowed('花朵是常见物品，摆在房间里。'), '花朵是常见物品,摆在房间里。', 'ordinary items remain valid world content');
assert.throws(() => policy.assertWorldTextAllowed('学院供奉天使神明与精灵族。'), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'non-human world entities are globally excluded');
assert.throws(() => policy.assertGeneratedWorldPayload({ gender: '女性', description: '她以柳枝作比。' }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');
assert.equal(policy.assertGeneratedWorldPayload({ gender: '男性', description: '他使用水壶。' }).description, '他使用水壶。');
assert.equal(policy.normalizeWorldText('马路、馬路'), '马路、馬路');
assert.throws(() => policy.assertWorldTextAllowed('沿着马路前进。'), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'animal-character rules must not be bypassed by a normalization that is not committed to payload data');
assert.equal(policy.assertWorldTextAllowed('她在学院任教，人物资料清晰。'), '她在学院任教,人物资料清晰。');

// The complete structured response is inspected, not only the story paragraph.
const badPayloads = [
  { storySegment: { story: '她在学院任教。' }, protagonist: { description: '她有狐媚的眼尾。' } },
  { worldEvents: [{ title: '学院活动', description: '蛛丝马迹出现在记录里。' }] },
  { skills: [{ name: '普通训练', description: '龙蛇混杂的训练方法。' }] },
  { dynamicMap: { '狐媚组织': 1 } },
];
for (const payload of badPayloads) {
  assert.throws(() => policy.assertGeneratedWorldPayload(payload, 'test-response'), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');
}
const nestedError = (() => {
  try {
    policy.assertGeneratedWorldPayload({ protagonist: { description: '她有狐媚的眼尾。' } }, 'response');
  } catch (error) { return error; }
  return null;
})();
assert.equal(nestedError.fieldPath, 'response.protagonist.description');

// Legacy character hydration removes the offending sentence but keeps valid data and identity.
const oldSave = {
  entity_old: {
    id: 'entity_old',
    components: {
      character: {
        characterId: 'char_12345678',
        name: '林静',
        gender: '女性',
        description: '她有狐媚的眼尾。她在学院任教。',
        personalityTraitsText: '心猿意马。她做事认真。',
      },
    },
  },
};
ecsManager.fromJSON(oldSave);
const hydrated = ecsManager.getAllEntitiesWithComponent('character')[0].components.character;
assert.equal(hydrated.characterId, 'char_12345678');
assert.equal(hydrated.description, '她在学院任教。');
assert.equal(hydrated.personalityTraitsText, '她做事认真。');
const retainedId = hydrated.characterId;
assert.throws(() => ecsManager.fromJSON({ bad: { id: 'bad', components: { character: { characterId: 'char_87654321', name: '狐媚' } } } }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');
assert.equal(ecsManager.getAllEntitiesWithComponent('character')[0].components.character.characterId, retainedId, 'failed hydration must not partially replace the live ECS map');


// ECS is the final authority boundary: callers that bypass the character Store
// still cannot create or update a character with prohibited content.
ecsManager.addEntity({ id: 'char_87654321', components: { character: {
  characterId: 'char_87654321', name: '周明', gender: '男性', description: '普通人物。',
} } });
assert.throws(() => ecsManager.updateComponent('char_87654321', 'character', { description: '出现狐媚描述。' }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');
assert.equal(ecsManager.getComponent('char_87654321', 'character').description, '普通人物。', 'rejected ECS update must preserve previous authoritative state');
assert.throws(() => ecsManager.addEntity({ id: 'char_abcdefgh', components: { character: {
  characterId: 'char_abcdefgh', name: '苏晴', gender: '女性', description: '她的声线沙哑。',
} } }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');
assert.throws(() => ecsManager.addEntity({ id: 'char_qwerty12', components: { character: {
  characterId: 'char_qwerty12', name: '狐媚', gender: '女性', description: '普通简介。',
} } }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');

console.log('V20.36 scoped world-content policy tests passed');
