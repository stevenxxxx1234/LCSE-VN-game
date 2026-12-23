import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const modulePath = path.join(root, 'domain/relationshipConflictAdjudication.ts');
const source = fs.readFileSync(modulePath, 'utf8');

assert.match(source, /READ_ONLY_RELATIONSHIP_FIELD_CONFLICT_REVIEW/);
assert.match(source, /DRAFT_ONLY/);
assert.match(source, /FNV1A32_UTF16_CODE_UNITS_NON_CRYPTOGRAPHIC/);
assert.match(source, /NOT_COMPARABLE/);
assert.match(source, /OUTCOME_UNKNOWN/);
assert.match(source, /ROLLBACK_STATE_READBACK_MATCHES_SOURCE/);
assert.match(source, /resolvesNoConflictsAutomatically: true/);
assert.match(source, /authorizesNoMigration: true/);
assert.match(source, /characterRawValues/);
assert.match(source, /emptyDraftRowCount/);
assert.match(source, /sources.*event provenance/s);
assert.match(source, /RELATIONSHIP_CONFLICT_READER_INVENTORY/);
assert.doesNotMatch(source, /^\s*import\s.*(?:stores|services)\//m);
assert.doesNotMatch(source, /executeAuthoritativeMutation\s*\(|useRelationStore\.(?:getState|setState)\s*\(|useCharacterStore\.(?:getState|setState)\s*\(|gameCommandExecutor\./);
assert.doesNotMatch(source, /localStorage|indexedDB|crypto\.randomUUID|Date\.now\s*\(|new Date\s*\(/);
assert.doesNotMatch(source, /\.setState\s*\(|\.removeEdge\s*\(|\.setAffinity\s*\(/);

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const script = pkg.scripts['test:v279-relationship-conflict-adjudication'];
assert.match(script, /relationshipConflictAdjudication\.ts/);
assert.match(script, /v279-relationship-conflict-adjudication\.test\.mjs/);
assert.match(script, /v279-relationship-conflict-adjudication-source-guards\.test\.mjs/);

const protectedSources = [
  'stores/useRelationStore.ts',
  'stores/useCharacterStore.ts',
  'services/authoritativeRelationshipService.ts',
  'services/relationshipSync.ts',
  'domain/relationshipProjection.ts',
  'domain/relationshipBonusRules.ts',
  'services/abilityService.ts',
  'services/characterLifecycle.ts',
  'services/characterPolicyService.ts',
  'services/actionHandler.ts',
  'services/itemTransactionService.ts',
  'services/turnTransaction.ts',
  'services/domainEventJournal.ts',
  'domain/gameCommand.ts',
  'types.ts',
];
for (const relative of protectedSources) assert.ok(fs.existsSync(path.join(root, relative)), `protected source missing: ${relative}`);

const readers = [
  ['services/authoritativeRelationshipService.ts', 'getRelationTypes'],
  ['domain/relationshipBonusRules.ts', 'getMarriageExclusivityError'],
  ['services/abilityService.ts', 'spouseOrPartner'],
  ['domain/characterPolicyRules.ts', 'assertCharacterRelationshipProjectionAllowed'],
  ['services/characterPolicyService.ts', 'setCharacterProtagonistExclusive'],
  ['components/CharacterScreen.tsx', 'type: \'\''],
  ['services/templateApplier.ts', 'applyConfirmedTemplateInternal'],
  ['services/characterLifecycle.ts', 'createCharacterFromTempForm'],
  ['services/actionHandler.ts', 'startGame'],
  ['services/actionHandler.ts', 'processSimulationAction'],
  ['services/factionIdentityService.ts', 'forgeCharacter'],
  ['stores/useCharacterStore.ts', '_internal_addOrUpdateCharacter'],
];
for (const [relative, expected] of readers) {
  const content = fs.readFileSync(path.join(root, relative), 'utf8');
  assert.ok(content.includes(expected), `reader/ingress evidence missing: ${relative} -> ${expected}`);
}

const productionFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.test-build', 'node_modules', 'tests'].includes(entry.name)) continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (/\.(ts|tsx)$/.test(entry.name)) productionFiles.push(file);
  }
}
walk(root);
const moduleConsumers = productionFiles.filter(file => file !== modulePath
  && /(?:from\s+['"][^'"]*relationshipConflictAdjudication|import\s+.*relationshipConflictAdjudication)/.test(fs.readFileSync(file, 'utf8')));
assert.deepEqual(moduleConsumers, [], 'conflict review module must remain disconnected from production runtime');

console.log('V20.61.5 source guards passed: read-only domain module, no Store/service/runtime integration, real source inventory paths and explicit protected module boundaries.');
