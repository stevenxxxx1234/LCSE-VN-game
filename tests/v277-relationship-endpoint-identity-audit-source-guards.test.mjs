import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const modulePath = path.join(root, 'domain/relationshipEndpointIdentityAudit.ts');
const source = fs.readFileSync(modulePath, 'utf8');

assert.match(source, /from '\.\/characterIdentity'/);
assert.match(source, /isValidCharacterId/);
assert.match(source, /from '\.\/characterIdentityRules'/);
assert.match(source, /normalizeCharacterDisplayName/);
assert.match(source, /from '\.\/persistentGraphPreflight'/);
assert.match(source, /normalizeRelationEdges/);
assert.match(source, /from '\.\/relationshipJournalEvidence'/);
assert.match(source, /buildRelationshipJournalEvidenceAudit/);
assert.match(source, /from '\.\/domainEvent'/);
assert.match(source, /validateDomainEvent/);
assert.match(source, /renameAliasesAreDiagnosticOnly: true/);
assert.match(source, /renameAliasSourceOrigin: 'character:rename-authoritative'/);
assert.match(source, /purgeSignalSourceOrigin: 'character-lifecycle:purge-completely'/);
assert.match(source, /deceasedCharactersRemainEligibleEndpoints: true/);
assert.match(source, /negativeAbsenceInferenceAllowed: false/);
assert.match(source, /eventHistoryCompleteness: 'NOT_ESTABLISHED'/);
assert.match(source, /rekeysRelationEdges: false/);
assert.match(source, /changesGameplayDirection: false/);
assert.match(source, /deletesOrRestoresEdges: false/);
assert.match(source, /authorizesMigration: false/);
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
const consumers = productionFiles.filter(file => file !== modulePath && /(?:from\s+['"][^'"]*relationshipEndpointIdentityAudit|import\s+.*relationshipEndpointIdentityAudit)/.test(fs.readFileSync(file, 'utf8')));
assert.deepEqual(consumers, [], `endpoint identity audit must remain without production consumers: ${consumers.join(', ')}`);

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const script = pkg.scripts['test:v277-relationship-endpoint-identity-audit'];
assert.match(script, /relationshipEndpointIdentityAudit\.ts/);
assert.match(script, /v277-relationship-endpoint-identity-audit\.test\.mjs/);
assert.match(script, /v277-relationship-endpoint-identity-audit-source-guards\.test\.mjs/);
const test = fs.readFileSync(path.join(__dirname, 'v277-relationship-endpoint-identity-audit.test.mjs'), 'utf8');
assert.match(test, /SYNTHETIC_ONLY_NOT_REAL_SAVE_OR_LIVE_JOURNAL/);
assert.match(test, /does not use a real save|synthetic-only/i);
console.log('V20.61.3 source guards passed: read-only source reuse, no runtime consumers/writes, no rekey/lifecycle changes and synthetic provenance explicit.');
