import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const transactions = require('../.test-build/domain/itemTransaction.js');
const abilityCatalog = require('../.test-build/domain/abilityCatalog.js');
const insight = require('../.test-build/domain/techniqueInsightDefinitionRules.js');
const library = require('../.test-build/domain/techniqueLibraryRules.js');
const templates = require('../.test-build/domain/techniqueTemplateRules.js');
const techniqueRules = require('../.test-build/domain/techniqueRules.js');
const service = readFileSync(new URL('../services/abilityService.ts', import.meta.url), 'utf8');
const itemService = readFileSync(new URL('../services/itemTransactionService.ts', import.meta.url), 'utf8');
const characterPanel = readFileSync(new URL('../components/CharacterScreen.tsx', import.meta.url), 'utf8');

const protagonistId = 'char_v552_player';
const npcId = 'char_v552_female';
const characters = [
  { characterId: protagonistId, name: '主角', lifeStatus: 'alive', equipment: {} },
  { characterId: npcId, name: '女性 NPC', gender: '女性', lifeStatus: 'alive', equipment: {} },
];
for (const effectMode of ['state', 'active', 'passive']) {
  const metadata = templates.resolveTechniqueDefinitionMetadata({
    category: 'technique', subCategory: '辅助功法', effectKind: 'dualCultivation', effectMode,
  });
  assert.equal(metadata.effectMode, effectMode);
  assert.equal(metadata.effectScope, 'dual_scene');
  assert.equal(metadata.femaleOnly, true);
  assert.equal(metadata.femaleNpcOnly, true);
  const secretMetadata = templates.resolveTechniqueDefinitionMetadata({
    category: 'secret_art', subCategory: '双修', effectMode,
  });
  assert.equal(secretMetadata.effectMode, effectMode);
  assert.equal(secretMetadata.effectScope, 'dual_scene');
  assert.equal(secretMetadata.dualCultivation, true);
}
assert.throws(() => templates.resolveTechniqueDefinitionMetadata({
  category: 'technique', subCategory: '辅助功法', effectKind: 'amplification', effectMode: 'active',
}), /模板|模式|状态/);
const dualProfile = techniqueRules.createTechniqueEffectProfile({
  category: 'technique', subCategory: '辅助功法', tier: 5, qualityTier: 3, techniqueEffectKind: 'dualCultivation',
});
assert.ok(dualProfile.dualCultivationGrowthBonusBps > 0);

const definition = library.buildTechniqueDefinition({
  definitionId: 'techdef:insight:v552-dual-aux', definitionVersion: 1,
  name: '合意辅修篇', description: '女性 NPC 专属的双修场景辅修功法，提供双修增益。',
  category: 'technique', subCategory: '辅助功法', potentialTier: 5, qualityTier: 3,
  effectKind: 'dualCultivation', effectMode: 'active', effectScope: 'dual_scene',
  femaleOnly: true, dualCultivation: true, femaleNpcOnly: true,
  source: 'insight', createdAtWorldHours: 72, updatedAtWorldHours: 72, createdBy: 'test:v552',
});
const ability = {
  id: 'technique:v552-dual-aux', name: definition.name, description: definition.description,
  category: 'technique', subCategory: '辅助功法', tier: 1, potentialTier: 5, qualityTier: 3,
  effectMode: 'active', effectScope: 'dual_scene', femaleOnly: true, dualCultivation: true,
  femaleNpcOnly: true, effectProfile: { techniqueEffectKind: 'dualCultivation', dualCultivationGrowthBonusBps: 1200 },
};
const linked = insight.linkInsightAbilityToDefinition(ability, definition);
assert.equal(linked.definitionId, definition.definitionId);
assert.equal(linked.effectMode, 'active');
assert.equal(linked.effectScope, 'dual_scene');
const book = library.buildTechniqueDefinitionBook({
  definition, bookInstanceId: 'insight-technique-book:v552-npc', price: 0,
});
assert.equal(book.type, '功法书');
assert.equal(book.femaleOnly, true);
assert.equal(book.effects.abilityDefinition.definitionId, definition.definitionId);
assert.equal(book.effects.abilityDefinition.effectMode, 'active');
const resolvedBookAbility = abilityCatalog.resolveBookAbility(book);
assert.deepEqual(resolvedBookAbility.elementalAffinity, [], 'book resolution normalizes absent elemental affinity to an empty list');
assert.equal(resolvedBookAbility.minimumAptitudeTier, 1, 'book resolution applies the canonical default aptitude requirement');
assert.equal(library.resolveAndValidateTechniqueDefinitionReference([definition], resolvedBookAbility), definition,
  'strict book snapshot validation normalizes an omitted aptitude requirement to the same default');
assert.equal(library.resolveAndValidateTechniqueDefinitionReference([definition], resolvedBookAbility), definition,
  'strict book snapshot validation treats absent and empty elemental affinity as the same canonical value');

const emptyState = { inventory: [], characterInventories: {}, systemInventory: [] };
const npcPlan = transactions.planGrantCreatedItemToCharacter({
  state: emptyState, characters, protagonistId, item: book, toCharacterId: npcId,
});
assert.equal(npcPlan.ok, true, npcPlan.error);
assert.deepEqual(npcPlan.characterInventories[npcId], [book]);
assert.deepEqual(npcPlan.inventory, []);
const playerBook = { ...book, id: 'insight-technique-book:v552-player' };
const playerPlan = transactions.planGrantCreatedItemToCharacter({
  state: emptyState, characters, protagonistId, item: playerBook, toCharacterId: protagonistId,
});
assert.equal(playerPlan.ok, true, playerPlan.error);
assert.deepEqual(playerPlan.inventory, [playerBook]);
const repeatPlan = transactions.planGrantCreatedItemToCharacter({
  state: npcPlan, characters, protagonistId, item: book, toCharacterId: npcId,
});
assert.equal(repeatPlan.ok, true, repeatPlan.error);
assert.equal(repeatPlan.characterInventories[npcId].length, 1, 'same generated book grant is idempotent');
const conflictPlan = transactions.planGrantCreatedItemToCharacter({
  state: npcPlan, characters, protagonistId, item: { ...book, name: '冲突物品' }, toCharacterId: npcId,
});
assert.equal(conflictPlan.ok, false);
const otherOwnerPlan = transactions.planGrantCreatedItemToCharacter({
  state: { ...emptyState, inventory: [book] }, characters, protagonistId, item: book, toCharacterId: npcId,
});
assert.equal(otherOwnerPlan.ok, false);
const deceasedPlan = transactions.planGrantCreatedItemToCharacter({
  state: emptyState, characters: characters.map(row => row.characterId === npcId ? { ...row, lifeStatus: 'deceased' } : row),
  protagonistId, item: book, toCharacterId: npcId,
});
assert.equal(deceasedPlan.ok, false);

assert.ok(itemService.includes('export async function grantCreatedItemToCharacter'));
assert.ok(service.includes('buildTechniqueDefinitionBook'));
assert.ok(service.includes('grantCreatedItemToCharacter'));
assert.ok(service.includes('ensureInsightTechniqueBook'));
assert.ok(service.includes('resolveAndValidateTechniqueAbilityReference(rows, ability)'), 'runtime AbilityRecord snapshots must use the narrower immutable-reference validator');
assert.ok(!service.includes('resolveAndValidateTechniqueDefinitionReference(rows, ability)'), 'full definition snapshot validation is reserved for canonical books, not runtime ability projections');
assert.ok(service.includes("import { buildTechniqueDefinitionBook, resolveAndValidateTechniqueDefinitionReference"), 'insight book issuance must import the canonical Item builder from techniqueLibraryRules');
assert.ok(service.includes('buildTechniqueDefinitionBook({ definition, bookInstanceId, price: 0 })'), 'insight issuance must construct a physical owned-book Item from the exact definition version');
assert.ok(!service.includes('buildBookTechniqueDefinition({ definition, bookInstanceId, price: 0 })'), 'the canonical-definition builder must not be confused with the owned-book Item builder');
assert.ok(characterPanel.includes('双修技能效果模式'));
assert.ok(characterPanel.includes('effectMode: insightSupportsDualSkillMode ? insightDualSkillMode'));
console.log('V552 insight technique book issuance, per-character ownership, idempotency, and dual skill-mode wiring — PASS');
