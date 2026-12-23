import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const modulePath = path.join(root, 'domain/relationshipJournalEvidence.ts');
const source = fs.readFileSync(modulePath, 'utf8');

assert.match(source, /from '\.\/domainEvent'/);
assert.match(source, /validateDomainEvent/);
assert.match(source, /completeness: 'NOT_ESTABLISHED'/);
assert.match(source, /UNCLASSIFIED_RELATIONSHIP_COMMAND/);
assert.match(source, /beforeAfterEdgeValuesObserved: false/);
assert.match(source, /edgeTombstoneObserved: false/);
assert.match(source, /eventIdIsRelationEdgeSource: false/);
assert.doesNotMatch(source, /^\s*import\s.*(?:stores|services)\//m);
assert.doesNotMatch(source, /executeAuthoritativeMutation|useRelationStore|useCharacterStore|\.setState\s*\(/);
assert.doesNotMatch(source, /localStorage|indexedDB|crypto\.randomUUID|Date\.now\s*\(|new Date\s*\(/);

const productionFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.test-build', 'node_modules', 'tests'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) productionFiles.push(full);
  }
}
walk(root);
const consumers = productionFiles.filter(file => file !== modulePath && /relationshipJournalEvidence/.test(fs.readFileSync(file, 'utf8')));
const allowedReadOnlyAuditConsumers = [
  path.join(root, 'domain/relationshipEndpointIdentityAudit.ts'),
  path.join(root, 'domain/relationshipFieldAuthorityReadiness.ts'),
].filter(file => fs.existsSync(file)).sort();
assert.deepEqual(
  [...consumers].sort(),
  allowedReadOnlyAuditConsumers,
  `journal evidence audit may only be reused by the explicitly listed read-only audit modules, never production runtime: ${consumers.join(', ')}`,
);
for (const consumer of allowedReadOnlyAuditConsumers) {
  const consumerSource = fs.readFileSync(consumer, 'utf8');
  assert.match(consumerSource, /relationshipJournalEvidence/);
  assert.match(consumerSource, /buildRelationshipJournalEvidenceAudit/);
  assert.doesNotMatch(consumerSource, /^\s*import\s.*(?:stores|services)\//m);
  assert.doesNotMatch(consumerSource, /executeAuthoritativeMutation\s*\(/);
  assert.doesNotMatch(consumerSource, /useRelationStore\.(?:getState|setState)\s*\(|useCharacterStore\.(?:getState|setState)\s*\(/);
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.match(pkg.scripts['test:v276-relationship-journal-evidence'], /relationshipJournalEvidence\.ts/);
assert.match(pkg.scripts['test:v276-relationship-journal-evidence'], /v276-relationship-journal-evidence\.test\.mjs/);
assert.match(pkg.scripts['test:v276-relationship-journal-evidence'], /v276-relationship-journal-evidence-source-guards\.test\.mjs/);

const test = fs.readFileSync(path.join(__dirname, 'v276-relationship-journal-evidence.test.mjs'), 'utf8');
assert.match(test, /SYNTHETIC_ONLY_NOT_REAL_SAVE_OR_JOURNAL/);
assert.match(test, /does not use a real save or live journal/i);
console.log('V20.61.2 source guards passed: read-only DomainEvent reuse, no runtime consumers/writes, and synthetic journal provenance explicit.');
