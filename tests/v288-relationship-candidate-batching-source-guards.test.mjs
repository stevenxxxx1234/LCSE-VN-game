import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const presentation = read('domain/relationshipPresentation.ts');
const service = read('services/authoritativeRelationshipService.ts');
const action = read('services/actionHandler.ts');
const identity = read('domain/characterIdentityRules.ts');
const projection = read('domain/relationshipProjection.ts');
const store = read('stores/useRelationStore.ts');
const interaction = read('services/interactionEngine.ts');
const bonus = read('domain/relationshipBonusRules.ts');
const policy = read('domain/characterPolicyRules.ts');
const pkg = JSON.parse(read('package.json'));
const cardinality = read('domain/relationshipCardinalityReadiness.ts');

assert.match(presentation, /MAX_RELATIONSHIP_TYPES_PER_PAIR = 32/);
assert.match(presentation, /proposals\.length > 64/);
assert.doesNotMatch(presentation, /proposals\.slice\(0, 64\)/);
assert.match(presentation, /normalizeRelationshipTypeLabels/);
assert.match(presentation, /types\.length > MAX_RELATIONSHIP_TYPES_PER_PAIR/);
assert.doesNotMatch(presentation, /slice\(0, 32\)/);
assert.match(presentation, /normalizedNameCounts\.get\(normalizeCharacterDisplayName\(source\)\) !== 1/);
assert.match(presentation, /normalizedNameCounts\.get\(normalizeCharacterDisplayName\(target\)\) !== 1/);
assert.match(presentation, /JSON\.stringify\(\[endpointA, endpointB, type\]\)/);
assert.match(presentation, /groupRelationshipProposalsByPair/);
assert.match(presentation, /buildRelationshipProposalWritePlan/);
assert.match(presentation, /filterRelationshipProposalBatchForMarriageConflict/);
assert.match(presentation, /rejectAllForExistingMarriageConflict/);
assert.match(presentation, /exceedsTypeLimit/);
assert.match(identity, /normalizeCharacterDisplayName/);

assert.match(service, /normalizeRelationshipTypeLabels\(relationTypes\)/);
assert.match(service, /for \(const originalBatch of groupRelationshipProposalsByPair\(proposals\)\)/);
assert.match(service, /validateRelationshipProposals\([\s\S]*?evidenceText[\s\S]*?characters\.map\(character => character\.name\)/);
assert.match(service, /buildRelationshipProposalWritePlan\(liveBatch, existingTypes\)/);
assert.match(service, /if \(plan\.exceedsTypeLimit\)/);
assert.match(service, /syncRelationshipPair\(acceptedPlan\.source, acceptedPlan\.target, acceptedPlan\.nextTypes, acceptedPlan\.details\)/);
assert.match(service, /getMarriageExclusivityError\(source, target, characters/);
assert.match(service, /filterRelationshipProposalBatchForMarriageConflict/);
assert.doesNotMatch(service, /existingTypes\.length >= 32/);

assert.match(action, /for \(const originalBatch of groupRelationshipProposalsByPair\(candidates\)\)/);
assert.match(action, /validateRelationshipProposals\([\s\S]*?segment\.story \|\| ''[\s\S]*?current\.map\(character => character\.name\)/);
assert.match(action, /buildRelationshipProposalWritePlan\(liveBatch, existingTypes\)/);
assert.match(action, /if \(plan\.exceedsTypeLimit\)/);
assert.match(action, /syncRelationshipPair\(acceptedPlan\.source, acceptedPlan\.target, acceptedPlan\.nextTypes, acceptedPlan\.details\)/);
assert.match(action, /getMarriageExclusivityError\(source, target, current/);
assert.match(action, /filterRelationshipProposalBatchForMarriageConflict/);
assert.doesNotMatch(action, /existingTypes\.length >= 32/);
assert.doesNotMatch(action, /plan\.types\.length >= 32\) continue/);
assert.match(action, /normalizeRelationshipTypeLabels\(plan\.types\)/);
assert.match(action, /initial pair batch exceeds the 32-label limit/);

assert.match(projection, /JSON\.stringify\(\[a, b\]\)/);
assert.match(projection, /endpointNameAmbiguous/);
assert.match(service, /if \(change\.endpointNameAmbiguous\)[\s\S]*?已拒绝好感投影/);
assert.match(store, /setAffinityProjection/);
assert.match(interaction, /updateAffinitiesFromStory/);
assert.match(interaction, /applyPassiveAffinityDrift/);
assert.match(bonus, /isMarriageRelationshipType/);
assert.match(policy, /isRelationshipBlockedByProtagonistExclusive/);
assert.match(cardinality, /超过上限 fail-closed 拒绝整次写入，不截断/);
assert.match(cardinality, /Story\/NPC 候选最多 64 条原始输入/);
assert.ok(pkg.scripts['test:v288-relationship-candidate-batching']);

console.log('V20.61.14 relationship candidate batch source guards passed: fail-closed label limit, normalized endpoint ambiguity, tuple keys and authoritative pair-batched writes with existing gameplay policy intact.');
