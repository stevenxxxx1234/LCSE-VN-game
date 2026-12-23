import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rules = await import('../.test-build/domain/relationshipBonusRules.js');
const { getInitialAffinityBonusFromRelationTypes: bonus, getMarriageExclusivityError: marriageError } = rules;

for (const relation of ['同事', '同学', '朋友', '好友']) assert.equal(bonus([relation]), 0, `${relation} is a normal social relation`);
for (const relation of ['姐妹', '母子', '养母', '父女', '兄弟', '亲属']) assert.equal(bonus([relation]), 10, `${relation} is kinship`);
for (const relation of ['性伴侣', '性爱关系', '床伴', '炮友', '男女朋友', '男朋友', '女朋友', '情人', '恋人']) assert.equal(bonus([relation]), 10, `${relation} is romantic/sexual`);
for (const relation of ['夫妻', '妻子', '丈夫', '配偶']) assert.equal(bonus([relation]), 20, `${relation} is marriage`);
assert.equal(bonus(['情人', '夫妻']), 20, 'overlapping relationship tags use the strongest single category bonus, not additive stacking');

const male1 = { name: '男甲', gender: '男性', relationships: [] };
const male2 = { name: '男乙', gender: '男性', relationships: [] };
const female1 = { name: '女甲', gender: '女性', relationships: [] };
const female2 = { name: '女乙', gender: '女性', relationships: [] };
assert.equal(marriageError(male1, female1, [male1, female1]), null, 'first marriage is allowed');
assert.equal(marriageError(male1, female2, [male1, female2]), null, 'one man may have multiple wives');
const alreadyMarried = { ...female1, relationships: [{ with: male1.name, type: '夫妻' }] };
assert.match(marriageError(male2, alreadyMarried, [male1, male2, alreadyMarried]) || '', /只能有一位男性配偶/);
assert.equal(marriageError(male1, alreadyMarried, [male1, alreadyMarried]), null, 'reaffirming the same marriage is allowed');
assert.match(marriageError(female1, female2, [female1, female2]) || '', /仅允许男性与女性/);
assert.match(marriageError(male2, female1, [male1, male2, female1], [{ a: male1.name, b: female1.name, tags: ['妻子'] }]) || '', /只能有一位男性配偶/);

const read = file => fs.readFileSync(path.join(root, file), 'utf8');
assert.match(read('stores/useRelationStore.ts'), /getInitialAffinityBonusFromRelationTypes/);
assert.match(read('services/characterLifecycle.ts'), /return getInitialAffinityBonusFromRelationTypes\(types\)/);
assert.match(read('services/templateApplier.ts'), /getInitialAffinityBonusFromRelationTypes\(\[rel\]\)/);
assert.match(read('services/authoritativeRelationshipService.ts'), /getMarriageExclusivityError/);
assert.match(read('services/authoritativeRelationshipService.ts'), /const marriageConflict = getMarriageExclusivityError/);
assert.match(read('services/authoritativeRelationshipService.ts'), /existingPairEdge\?\.tags\.some\(isMarriageRelationshipType\)/);
assert.match(read('services/authoritativeRelationshipService.ts'), /AI\/旧关系投影违反夫妻关系唯一性/);
assert.match(read('services/actionHandler.ts'), /!isFemaleSex\(targetNpc\.gender\)/);
assert.match(read('services/actionHandler.ts'), /syncRelationshipPair\(protagonist\.name, targetNpc\.name, \[relationshipType\.trim\(\)\]\)/);
assert.doesNotMatch(read('services/actionHandler.ts').slice(read('services/actionHandler.ts').indexOf('export async function establishEroticRelationship'), read('services/actionHandler.ts').indexOf('export async function followNewNpc')), /affinityValue: 50/);

console.log('V20.37 relationship initial bonuses, acquaintance-only social ties, polygynous marriage rule and female-only erotic pact path passed.');
