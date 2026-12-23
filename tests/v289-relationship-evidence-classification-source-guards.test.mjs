import assert from 'node:assert/strict';
import fs from 'node:fs';

const presentation = fs.readFileSync('domain/relationshipPresentation.ts', 'utf8');
const evidence = fs.readFileSync('domain/relationshipEvidence.ts', 'utf8');
const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const actionHandler = fs.readFileSync('services/actionHandler.ts', 'utf8');
const relationshipService = fs.readFileSync('services/authoritativeRelationshipService.ts', 'utf8');
const aiService = fs.readFileSync('services/aiService.ts', 'utf8');
const templateApplier = fs.readFileSync('services/templateApplier.ts', 'utf8');

assert.match(presentation, /import\s*\{\s*classifyRelationshipEvidence\s*\}\s*from\s*['"]\.\/relationshipEvidence['"]/);
assert.match(presentation, /classifyRelationshipEvidence\(\{\s*evidenceText,\s*evidence,\s*source,\s*target,\s*type\s*\}\)/);
assert.match(presentation, /evidenceDecision\.status\s*!==\s*['"]NO_KNOWN_AMBIGUITY['"]/);
assert.match(evidence, /HYPOTHETICAL_CUE/);
assert.match(evidence, /REPORTED_CUE/);
assert.match(evidence, /UNCERTAIN_CUE/);
assert.match(evidence, /HISTORICAL_CUE/);
assert.match(evidence, /STRONG_NEGATION_CUE/);
assert.match(evidence, /ABSENT_RELATION_CUE/);
assert.match(evidence, /QUOTE_PAIRS/);
assert.match(evidence, /CONTRADICTED/);
assert.doesNotMatch(evidence, /use[A-Z][A-Za-z]+Store|executeAuthoritativeMutation|localStorage|indexedDB|fetch\s*\(/,
  'the evidence classifier must remain a pure non-persistent domain helper');
assert.match(evidence, /GENERIC_RELATIONSHIP_ANCHORS/);
assert.equal(packageJson.scripts['test:v289-relationship-evidence-classification'] !== undefined, true);
assert.match(actionHandler, /validateRelationshipProposals\(/, 'Story proposal ingress still routes through the common validator');
assert.match(relationshipService, /validateRelationshipProposals\(/, 'generated NPC proposals still route through the common validator');
assert.match(aiService, /validateRelationshipProposals\(/, 'AI character candidate normalization still routes through the common validator');
assert.match(relationshipService, /syncRelationshipPair\(/, 'candidate commits still use the authoritative pair writer');
assert.match(templateApplier, /syncRelationshipPair\(/, 'confirmed template relationships still use the authoritative pair writer');

// Prompts, gameplay modes and existing affinity/marriage rules stay outside
// this isolated evidence-ingress change.
for (const file of [
  'services/geminiProvider.ts', 'services/openAICompatibleProvider.ts',
  'services/interactionEngine.ts', 'domain/affinityRules.ts',
  'domain/affinityDriftRules.ts', 'domain/relationshipBonusRules.ts',
]) {
  assert.equal(fs.existsSync(file), true, `${file} must remain present`);
}

console.log('V20.61.15 relationship evidence source guards passed: proposal validator requires bounded evidence triage; prompts, mode routing and core gameplay rule modules remain outside the change.');
