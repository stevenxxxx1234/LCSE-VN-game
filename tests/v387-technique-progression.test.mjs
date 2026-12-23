import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/techniqueProgressionRules.js');

const context = { cultivationTier: 7, spiritTier: 5, enlightenmentTier: 1 };
const bookLearned = {
  id: 'technique_heart_01', category: 'technique', subCategory: '主修心法',
  tier: 1, potentialTier: 7, progressionModelVersion: 2, proficiency: 0,
  masteryRealm: 1, creditedUseCount: 0, uses: 0, qualityTier: 3,
};
assert.equal(rules.resolveTechniqueCapabilityCeiling('technique', context), 7);
assert.equal(rules.resolveTechniqueCapabilityCeiling('spirit_technique', context), 5,
  'spirit methods cannot outrun the lesser of cultivation and spirit ranks');
assert.equal(rules.resolveTechniqueRuntimeState(bookLearned, context).effectiveRuntimeTier, 1,
  'a seventh-rank manual starts at runtime rank one');
assert.equal(rules.resolveTechniqueRuntimeState(bookLearned, context).potentialTier, 7);

const growth = rules.calculateTechniqueProgression({
  ability: { ...bookLearned, subCategory: '杀法', uses: 3, creditedUseCount: 1 },
  context,
  hours: 1,
});
assert.equal(growth.progressGained, 4.2,
  'one hour gives 2.2 time progress at a six-rank gap and two newly credited successful active uses');
assert.equal(growth.tier, 1);
assert.equal(growth.proficiency, 4.2);
assert.equal(growth.creditedUseCount, 3);
assert.equal(growth.usesCredited, 2);

const overflow = rules.calculateTechniqueProgression({
  ability: { ...bookLearned, potentialTier: 3, tier: 1, proficiency: 99 },
  context: { cultivationTier: 3, spiritTier: 3, enlightenmentTier: 1 },
  hours: 1,
});
assert.equal(overflow.tier, 2);
assert.equal(overflow.proficiency, 0.4,
  'progress beyond the 100-point bar carries into the next rank instead of being discarded');

const atCeiling = rules.calculateTechniqueProgression({
  ability: { ...bookLearned, potentialTier: 3, tier: 3, proficiency: 99 },
  context: { cultivationTier: 3, spiritTier: 3, enlightenmentTier: 1 },
  hours: 1,
});
assert.equal(atCeiling.tier, 3);
assert.equal(atCeiling.proficiency, 100);
assert.equal(atCeiling.masteryRealm, 5, 'completing the current capability ceiling unlocks 超然境');

const breakthrough = rules.resolveTechniqueRuntimeState(
  { ...bookLearned, potentialTier: 7, tier: 3, proficiency: 100, masteryRealm: 5 },
  { cultivationTier: 4, spiritTier: 4, enlightenmentTier: 2 },
);
assert.equal(breakthrough.effectiveRuntimeTier, 4);
assert.equal(breakthrough.masteryRealm, 1);
assert.equal(breakthrough.proficiency, 0);
assert.equal(breakthrough.needsRolloverPersistence, true,
  'a realm-five technique rolls forward to 初境 after the character ceiling rises');

const spiritCapped = rules.resolveTechniqueRuntimeState(
  { ...bookLearned, category: 'spirit_technique', potentialTier: 7, tier: 4, proficiency: 40 },
  { cultivationTier: 6, spiritTier: 2, enlightenmentTier: 2 },
);
assert.equal(spiritCapped.effectiveCeiling, 2);
assert.equal(spiritCapped.effectiveRuntimeTier, 2);

const legacy = { id: 'legacy', category: 'technique', tier: 7, proficiency: 65, uses: 9 };
const legacyRead = rules.resolveTechniqueRuntimeState(legacy, { cultivationTier: 3, spiritTier: 2, enlightenmentTier: 1 });
assert.equal(legacyRead.model, 'legacy-v1');
assert.equal(legacyRead.potentialTier, 7);
assert.equal(legacyRead.effectiveRuntimeTier, 3);
assert.equal(legacy.progressionModelVersion, undefined, 'read-only normalization must not mutate the legacy record');
const migrated = rules.migrateLegacyTechniqueForExplicitWrite({
  ability: legacy,
  context: { cultivationTier: 3, spiritTier: 2, enlightenmentTier: 1 },
});
assert.equal(migrated.progressionModelVersion, 2);
assert.equal(migrated.potentialTier, 7);
assert.equal(migrated.tier, 3,
  'the first explicit migration writes the current capability-capped attained rank');
assert.equal(migrated.potentialTier, 7,
  'the former legacy tier remains preserved as technique potential');
assert.equal(rules.resolveTechniqueRuntimeState(migrated, {
  cultivationTier: 3, spiritTier: 2, enlightenmentTier: 1,
}).effectiveRuntimeTier, 3);
const migratedTraining = rules.calculateTechniqueProgression({
  ability: migrated,
  context: { cultivationTier: 3, spiritTier: 2, enlightenmentTier: 1 },
  hours: 1,
});
assert.equal(migratedTraining.tier, 3,
  'a legacy high-rank save can train at the bounded current runtime rank after migration');
assert.equal(migratedTraining.proficiency, 66,
  'legacy proficiency is retained and continues from the capability-capped attained rank');
assert.equal(migrated.proficiency, 65);
assert.equal(migrated.creditedUseCount, 9, 'legacy uses are watermarked on explicit migration, not retroactively credited');

assert.throws(() => rules.calculateTechniqueProgression({
  ability: { ...bookLearned, uses: 1, creditedUseCount: 2 }, context, hours: 1,
}), /TECHNIQUE_USE_CREDIT_WATERMARK_INVALID/);
assert.throws(() => rules.calculateTechniqueProgression({ ability: bookLearned, context, hours: 25 }),
  /TECHNIQUE_TRAINING_HOURS_INVALID/);
assert.throws(() => rules.migrateLegacyTechniqueForExplicitWrite({
  ability: { ...legacy, category: 'spirit_technique' },
  context: { cultivationTier: 3, enlightenmentTier: 1 },
}), /TECHNIQUE_LEGACY_MIGRATION_CONTEXT_INVALID/);

console.log('V387 technique potential/runtime/mastery progression contracts — PASS');
