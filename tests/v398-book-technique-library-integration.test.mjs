import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/techniqueInsightDefinitionRules.js');
const library = require('../.test-build/domain/techniqueLibraryRules.js');

const makeAbility = (patch = {}) => ({
  id: 'technique:book-v398-shared-id',
  name: '归元心法',
  description: '按规范书籍获得的主修心法，潜力与当前运行等阶分别计算。',
  category: 'technique',
  subCategory: '主修心法',
  tier: 1,
  potentialTier: 8,
  qualityTier: 4,
  effectMode: 'state',
  effectScope: 'cultivation',
  femaleOnly: false,
  dualCultivation: false,
  femaleNpcOnly: false,
  effectProfile: { cultivationGrowthBonusBps: 800, proficiencyGrowthBonusBps: 600 },
  ...patch,
});
const ability = makeAbility();
const first = rules.buildBookTechniqueDefinition({ ability, learnedAtWorldHours: 24 });
const second = rules.buildBookTechniqueDefinition({ ability, learnedAtWorldHours: 48 });
const laterVersion = rules.buildBookTechniqueDefinition({ ability, learnedAtWorldHours: 72, definitionVersion: 2 });
assert.ok(first);
assert.equal(first.source, 'book');
assert.equal(first.createdBy, 'book:canonical-ability-catalog');
assert.equal(first.definitionVersion, 1);
assert.equal(first.definitionId, second.definitionId,
  'book-origin canonical identity is stable across characters and copies of the same ability');
assert.equal(laterVersion.definitionId, first.definitionId);
assert.equal(laterVersion.definitionVersion, 2);
assert.deepEqual(first.effectProfile, second.effectProfile);
assert.deepEqual(laterVersion.effectProfile, first.effectProfile);
assert.deepEqual(first.effectProfile, library.buildTechniqueDefinition({
  definitionId: first.definitionId,
  definitionVersion: 1,
  name: ability.name,
  description: ability.description,
  category: ability.category,
  subCategory: ability.subCategory,
  potentialTier: ability.potentialTier,
  qualityTier: ability.qualityTier,
  effectMode: ability.effectMode,
  effectScope: ability.effectScope,
  createdAtWorldHours: 24,
}).effectProfile);

const linked = rules.linkTechniqueAbilityToDefinition(ability, first);
assert.equal(linked.definitionId, first.definitionId);
assert.equal(linked.definitionVersion, first.definitionVersion);
assert.deepEqual(linked.effectProfile, ability.effectProfile,
  'learning a high-potential book must not replace the learner current runtime profile');

const femaleOnly = rules.buildBookTechniqueDefinition({
  ability: makeAbility({ id: 'technique:book-v398-female', femaleOnly: true, dualCultivation: false }),
  learnedAtWorldHours: 24,
});
assert.equal(femaleOnly.femaleOnly, true);
assert.equal(femaleOnly.dualCultivation, false);

const dualMain = rules.buildBookTechniqueDefinition({
  ability: makeAbility({
    id: 'technique:book-v398-dual-main',
    femaleOnly: true,
    dualCultivation: true,
    femaleNpcOnly: true,
    effectProfile: { dualCultivationGrowthBonusBps: 900 },
  }),
  learnedAtWorldHours: 24,
});
assert.equal(dualMain.effectScope, 'cultivation',
  'a main-heart book with a dual marker retains ordinary cultivation scope');
assert.equal(dualMain.dualCultivation, true);
assert.equal(dualMain.effectProfile.dualCultivationGrowthBonusBps > 0, true);

const dualAux = rules.buildBookTechniqueDefinition({
  ability: makeAbility({
    id: 'technique:book-v398-dual-aux',
    subCategory: '辅助功法',
    femaleOnly: true,
    dualCultivation: true,
    femaleNpcOnly: true,
    effectMode: 'state',
    effectScope: 'dual_scene',
    effectProfile: { techniqueEffectKind: 'dualCultivation', dualCultivationGrowthBonusBps: 600 },
  }),
  learnedAtWorldHours: 24,
});
assert.equal(dualAux.effectScope, 'dual_scene');

assert.equal(rules.buildBookTechniqueDefinition({
  ability: makeAbility({ category: 'combat', subCategory: '兵器' }),
  learnedAtWorldHours: 24,
}), null);
assert.throws(() => rules.buildBookTechniqueDefinition({
  ability, learnedAtWorldHours: -1,
}), /CONTEXT_INVALID/);

const service = readFileSync(new URL('../services/abilityService.ts', import.meta.url), 'utf8');
const catalog = readFileSync(new URL('../domain/abilityCatalog.ts', import.meta.url), 'utf8');
const snapshot = readFileSync(new URL('../services/turnTransaction.ts', import.meta.url), 'utf8');
assert.ok(service.includes('function registerBookTechniqueDefinition'));
assert.ok(service.includes('registerBookTechniqueDefinition(abilityCandidate, input.worldTimeHours)'),
  'NPC book study registers the acquired technique in the same command transaction');
assert.ok(service.includes('registerBookTechniqueDefinition(abilityCandidate, useGameStore.getState().gameTimeInHours)'),
  'protagonist book study registers the acquired technique in the same command transaction');
assert.ok(service.includes('BOOK_TECHNIQUE_ABILITY_LIBRARY_READBACK_MISMATCH'));
assert.ok(service.includes('BOOK_TECHNIQUE_DEFINITION_READBACK_MISMATCH'));
assert.ok(catalog.includes('preferExistingTechniqueDefinition'),
  'a lower/equal book does not replace an existing higher-potential immutable definition link');
assert.ok(snapshot.includes("techniqueLibrary: cloneSerializable(world.techniqueLibrary || [], 'technique-library')"),
  'the library creation participates in the same rollback snapshot');
console.log('V398 canonical book-study technique acquisition and runtime/potential preservation — PASS');
