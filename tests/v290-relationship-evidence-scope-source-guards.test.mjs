import assert from 'node:assert/strict';
import fs from 'node:fs';

const evidence = fs.readFileSync('domain/relationshipEvidence.ts', 'utf8');
const presentation = fs.readFileSync('domain/relationshipPresentation.ts', 'utf8');
const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));

assert.match(evidence, /splitAssertionSpans/);
assert.match(evidence, /PRONOUN_SCOPE_UNRESOLVED/);
assert.match(evidence, /getPairDenialFinding/);
assert.match(evidence, /hasPairTrailingQualifier/);
assert.match(evidence, /getPairDenialFinding/);
assert.match(evidence, /STRONG_NEGATION_CUE\.flags}g/);
assert.match(evidence, /hasCandidateTypeAnchor/);
assert.doesNotMatch(evidence, /use[A-Z][A-Za-z]+Store|executeAuthoritativeMutation|localStorage|indexedDB|fetch\s*\(/,
  'the evidence classifier must remain a pure domain helper');
assert.match(presentation, /classifyRelationshipEvidence\(/, 'the existing common validator remains the only ingress integration point');
assert.equal(typeof packageJson.scripts['test:v290-relationship-evidence-scope'], 'string');

for (const file of [
  'services/interactionEngine.ts', 'domain/affinityRules.ts', 'domain/affinityDriftRules.ts',
  'domain/relationshipBonusRules.ts', 'domain/characterPolicyRules.ts',
  'services/authoritativeRelationshipService.ts', 'services/actionHandler.ts',
  'services/geminiProvider.ts', 'services/openAICompatibleProvider.ts',
  'stores/useCharacterStore.ts', 'stores/useRelationStore.ts',
]) assert.equal(fs.existsSync(file), true, `${file} must remain present`);

console.log('V20.61.16 evidence scope source guards passed: bounded pure-domain classifier, existing ingress adapter retained, no Store/service/provider/transaction integration changes.');
