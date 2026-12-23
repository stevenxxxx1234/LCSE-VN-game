import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assertWorldTextAllowed, assertFemaleDescriptionTextAllowed } from '../.test-build/domain/worldContentPolicy.js';

// Context-sensitive distinction: the character 乳 itself is not a global ban.
assert.match(assertWorldTextAllowed('她有丰满的双乳，正处于母乳期。'), /双乳,正处于母乳期/);
assert.match(assertFemaleDescriptionTextAllowed('她有丰满的双乳，正处于母乳期。'), /双乳,正处于母乳期/);
assert.throws(() => assertWorldTextAllowed('她拿着一瓶牛奶。'), (error) => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');
assert.throws(() => assertWorldTextAllowed('商店出售乳制品。'), (error) => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');
assert.throws(() => assertWorldTextAllowed('仓库里有鸡蛋。'), (error) => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');
assert.throws(() => assertWorldTextAllowed('一个丰满的双乳的性感女性到了女性的母乳期，手里拿了瓶牛奶和乳制品。'), (error) => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const all = [
  read('types.ts'), read('domain/v214ModelExtensions.ts'), read('domain/itemTransaction.ts'),
  read('domain/craftingRules.ts'), read('services/itemTransactionService.ts'),
  read('services/actionHandler.ts'), read('stores/useCharacterStore.ts'),
].join('\n');
for (const token of ['ConsumableDefinition', 'feedNpc', 'planConsumeItem', 'consumeItem(', 'npcNeeds', 'staminaRestore', 'hungerRelief', 'fatigueRelief', 'restCharacterId']) {
  assert.equal(all.includes(token), false, `obsolete food/life-needs implementation remains: ${token}`);
}
assert.match(read('services/actionHandler.ts'), /Rest is a neutral time-passage action only/);
assert.match(read('services/actionHandler.ts'), /export async function restCharacter/);
assert.match(read('types.ts'), /PILL = '丹药'/, 'general medicine/pill item type remains available');
assert.match(read('types.ts'), /CONSUMABLE = '消耗品'/, 'generic consumable item category remains available');
console.log('V352 no-food/no-life-needs/no-stamina and contextual dairy policy: PASS');
