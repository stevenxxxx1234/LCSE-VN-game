import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const moduleSource = read('domain/relationshipCardinalityReadiness.ts');
const packageJson = JSON.parse(read('package.json'));

assert.match(moduleSource, /source-backed, read-only architecture proposal/i);
assert.match(moduleSource, /PAIR_PLUS_TYPED_RELATIONS/);
assert.match(moduleSource, /CANDIDATE_NOT_APPROVED/);
assert.match(moduleSource, /relationIdMintingAllowed: false/);
assert.match(moduleSource, /productionWriteAllowed: false/);
assert.match(moduleSource, /worldScope: 'NOT_RESOLVED'/);
assert.doesNotMatch(moduleSource, /from ['"]\.\.\/stores\//);
assert.doesNotMatch(moduleSource, /from ['"]\.\.\/services\//);
assert.doesNotMatch(moduleSource, /(?:useRelationStore|useCharacterStore|executeAuthoritativeMutation)\s*\(/, 'proposal must not invoke production Store or mutation APIs');
assert.doesNotMatch(moduleSource, /(?:localStorage|indexedDB)\s*\./, 'proposal must not perform persistence I/O');
assert.doesNotMatch(moduleSource, /relationIdMintAllowed:\s*true|productionWriteAllowed:\s*true/);

// Verify catalog entries remain anchored to the actual current predicates,
// while implementation and gameplay modules stay untouched by this proposal.
const bonus = read('domain/relationshipBonusRules.ts');
const ability = read('services/abilityService.ts');
const service = read('services/authoritativeRelationshipService.ts');
const store = read('stores/useRelationStore.ts');
const projection = read('domain/relationshipProjection.ts');
const transfer = read('domain/itemTransferPolicy.ts');
const template = read('services/templateApplier.ts');
const gemini = read('services/geminiProvider.ts');
const openAi = read('services/openAICompatibleProvider.ts');
assert.ok(bonus.includes('const MARRIAGE_TYPE = /夫妻|配偶|妻子|丈夫|婚姻|结婚|正妻|夫君/u;'));
assert.ok(bonus.includes('const ROMANTIC_TYPE = /男女朋友'));
assert.ok(bonus.includes('const KINSHIP_TYPE = /亲属'));
assert.ok(ability.includes('relationship?.tags.some(tag => /夫妻|配偶|伴侣|情人|男友|女友/u.test(tag))'));
assert.match(service, /normalizeRelationshipTypeLabels\(relationTypes\)/);
const presentation = read('domain/relationshipPresentation.ts');
assert.match(presentation, /MAX_RELATIONSHIP_TYPES_PER_PAIR = 32/);
assert.match(presentation, /types\.length > MAX_RELATIONSHIP_TYPES_PER_PAIR/);
assert.doesNotMatch(service, /slice\(0, 32\)/, 'pair writer must reject over-limit input, not silently discard relationship labels');
assert.match(service, /getRelationTypes[\s\S]*?character\.relationships/);
assert.match(store, /function edgeId\(a: string, b: string\)/);
assert.match(store, /return \[a, b\]\.sort\(\)\.join\('::'\)/);
assert.match(projection, /\.sort\(\(x, y\) => x\.localeCompare\(y\)\)/);
assert.match(projection, /renameRelationEdgeEndpoints/);
assert.match(transfer, /relationship\?\.met === true && relationship\.senderLinked === true && relationship\.recipientLinked === true/);
assert.ok(template.includes('function isProtagonistRelationText'));
assert.ok(gemini.includes('type: { type: Type.STRING, description: \"关系类型'));
assert.ok(openAi.includes('relationships\" (Array of Objects)'));
assert.ok(packageJson.scripts['test:v281-relationship-cardinality-readiness']);

function sourceFiles(directory) {
  return fs.readdirSync(path.join(root, directory), { withFileTypes: true }).flatMap(entry => {
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(relative);
    return /\.(ts|tsx)$/.test(entry.name) ? [relative] : [];
  });
}
for (const directory of ['domain', 'services', 'stores', 'components']) {
  for (const file of sourceFiles(directory)) {
    if (file === 'domain/relationshipCardinalityReadiness.ts') continue;
    const source = read(file);
    assert.doesNotMatch(source, /(?:from\s*|import\s*\()\s*['"][^'"]*relationshipCardinalityReadiness['"]/, `${file} must not consume the read-only proposal`);
  }
}

console.log('V20.61.7 source guards passed: cardinality proposal is isolated/read-only and current tag, reader, pair and preflight semantics remain source-anchored.');
