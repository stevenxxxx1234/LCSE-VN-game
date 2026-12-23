import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const fieldModule = path.join(root, 'domain/relationshipFieldAuthorityReadiness.ts');
const contractModule = path.join(root, 'domain/relationshipReversibleMigrationContract.ts');
const journalModule = path.join(root, 'domain/relationshipJournalEvidence.ts');
const fieldSource = fs.readFileSync(fieldModule, 'utf8');
const contractSource = fs.readFileSync(contractModule, 'utf8');
const journalSource = fs.readFileSync(journalModule, 'utf8');

assert.match(fieldSource, /from '\.\/relationshipAuthorityMatrix'/);
assert.match(fieldSource, /RELATIONSHIP_AUTHORITY_AUDIT/);
assert.match(fieldSource, /from '\.\/relationshipJournalEvidence'/);
assert.match(fieldSource, /buildRelationshipJournalEvidenceAudit/);
assert.match(fieldSource, /PARTIAL_DUAL_SOURCE_REMAINS/);
assert.match(fieldSource, /NOT_OBSERVED_IN_SUPPLIED_SNAPSHOT/);
assert.match(fieldSource, /possibleUndisclosedCharacterPayloadEntrances/);
assert.match(fieldSource, /character-store:upsert/);
assert.match(fieldSource, /character-store:set-protagonist/);
assert.match(fieldSource, /absenceFromSuppliedJournalProvesNoEvent: false/);
assert.match(fieldSource, /directEdgeWritesHavePerEdgeDomainEvent: false/);
assert.match(fieldSource, /stableRelationIdEstablished: false/);
assert.match(fieldSource, /realSaveCompatibilityEstablished: false/);
assert.doesNotMatch(fieldSource, /^\s*import\s.*(?:stores|services)\//m);
assert.doesNotMatch(fieldSource, /executeAuthoritativeMutation\s*\(/);
assert.doesNotMatch(fieldSource, /useRelationStore\.(?:getState|setState)\s*\(|useCharacterStore\.(?:getState|setState)\s*\(/);
assert.doesNotMatch(fieldSource, /localStorage|indexedDB|crypto\.randomUUID|Date\.now\s*\(|new Date\s*\(/);

assert.match(contractSource, /DRAFT_NOT_EXECUTABLE/);
assert.match(contractSource, /commandRegistered: false/);
assert.match(contractSource, /migrationExecuted: false/);
assert.match(contractSource, /authoritySwitchApproved: false/);
assert.match(contractSource, /commitAllowed: false/);
assert.match(contractSource, /raw SHA-256/);
assert.match(contractSource, /OUTCOME_UNKNOWN/);
assert.doesNotMatch(contractSource, /^\s*import\s/m);
assert.doesNotMatch(contractSource, /executeAuthoritativeMutation\s*\(/);
assert.doesNotMatch(contractSource, /useRelationStore\.(?:getState|setState)\s*\(|useCharacterStore\.(?:getState|setState)\s*\(/);
assert.doesNotMatch(contractSource, /localStorage|indexedDB|crypto\.randomUUID|Date\.now\s*\(|new Date\s*\(/);

assert.match(journalSource, /POSSIBLE_CHARACTER_CREATE_OR_UPSERT_WITH_UNDISCLOSED_RELATION_FIELDS/);
assert.match(journalSource, /character-store:upsert/);
assert.match(journalSource, /character-store:set-protagonist/);
assert.match(journalSource, /characterPayloadFieldsUndisclosed/);
assert.match(journalSource, /opaqueCharacterPayloadRecordCount/);
assert.doesNotMatch(journalSource, /^\s*import\s.*(?:stores|services)\//m);
assert.doesNotMatch(journalSource, /executeAuthoritativeMutation|useRelationStore|useCharacterStore|\.setState\s*\(/);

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
for (const [moduleName, modulePath] of [['field authority', fieldModule], ['migration contract', contractModule]]) {
  const moduleStem = path.basename(modulePath, '.ts');
  const importPattern = new RegExp(`(?:from\\s+['\"][^'\"]*${moduleStem}|import\\s+.*${moduleStem})`);
  const consumers = productionFiles.filter(file => file !== modulePath && importPattern.test(fs.readFileSync(file, 'utf8')));
  assert.deepEqual(consumers, [], `${moduleName} must remain disconnected from production consumers: ${consumers.join(', ')}`);
}
const journalConsumers = productionFiles.filter(file => file !== journalModule && fs.readFileSync(file, 'utf8').includes('relationshipJournalEvidence'));
assert.deepEqual(journalConsumers, [fieldModule, path.join(root, 'domain/relationshipEndpointIdentityAudit.ts')].filter(file => fs.existsSync(file)).sort(),
  `journal audit may only be consumed by bounded read-only audit modules: ${journalConsumers.join(', ')}`);

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const script = pkg.scripts['test:v278-relationship-field-authority'];
assert.match(script, /relationshipAuthorityMatrix\.ts/);
assert.match(script, /relationshipJournalEvidence\.ts/);
assert.match(script, /relationshipFieldAuthorityReadiness\.ts/);
assert.match(script, /relationshipReversibleMigrationContract\.ts/);
assert.match(script, /v278-relationship-field-authority\.test\.mjs/);
assert.match(script, /v278-relationship-field-authority-source-guards\.test\.mjs/);

const test = fs.readFileSync(path.join(__dirname, 'v278-relationship-field-authority.test.mjs'), 'utf8');
assert.match(test, /SYNTHETIC_ONLY_NOT_REAL_SAVE_OR_LIVE_JOURNAL/);
assert.match(test, /DRAFT_NOT_EXECUTABLE/);
console.log('V20.61.4 source guards passed: audit-only reuse, no Store/service integration, non-executable migration contract, source crosswalk and synthetic provenance explicit.');
