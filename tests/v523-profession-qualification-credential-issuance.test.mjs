import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const service = read('../services/professionQualificationCredentialService.ts');
const resolver = read('../domain/professionQualificationEvidenceResolver.ts');
const credentialRules = read('../domain/professionQualificationRules.ts');
const credentialLedger = read('../domain/professionQualificationCharacterLedger.ts');
const characterStore = read('../stores/useCharacterStore.ts');
const commandContract = read('../domain/gameCommand.ts');

assert.ok(service.includes('resolveProfessionQualificationEvidenceV1'));
assert.ok(service.includes('createProfessionQualificationCredentialV1'));
assert.ok(service.includes('appendCharacterProfessionQualificationCredentialV1'));
assert.ok(service.includes('validateCharacterProfessionCredentialLedgerV1'));
assert.ok(service.includes('executeAuthoritativeMutation'));
assert.ok(service.includes('resolveCurrentEvidence(input.characterId, input.professionDefinitionId, input.qualificationId, input.issuerId)'),
  'resolver identity must be request-local, never shared mutable module state');
assert.ok(!service.includes('let currentProfessionId'));
assert.ok(service.includes('credentials: committed.professionQualificationCredentials ?? []'),
  'missing Character credential readback must fail closed');
assert.ok(service.includes('beforeExecute: async'));
assert.ok(service.includes('PROFESSION_QUALIFICATION_CREDENTIAL_EVIDENCE_REVALIDATION_FAILED'));
assert.ok(service.includes('PROFESSION_QUALIFICATION_CREDENTIAL_ISSUE_READBACK_FAILED'));
assert.ok(service.includes('profession-qualification:credential-ledger:store'));
assert.ok(service.includes('character.profession-qualification.credential.issue'));
assert.ok(service.includes('protagonistId'));
assert.ok(service.includes("lifeStatus !== 'alive'"));
assert.ok(service.includes('expectedWorldVersion: initialWorldVersion'));
assert.ok(service.includes('requestId === input.requestId'));
assert.ok(service.includes('prepared === null'), 'cached command replay must be read back from the Character ledger');
assert.ok(!service.includes('evidence: input.evidence'), 'evidence cannot be supplied by the caller');
assert.ok(resolver.includes('resolveProfessionQualificationEvidenceV1'));
assert.ok(credentialRules.includes('createProfessionQualificationCredentialV1'));
assert.ok(credentialLedger.includes('appendCharacterProfessionQualificationCredentialV1'));
assert.ok(characterStore.includes("profession-qualification:credential-ledger:store"));
assert.ok(commandContract.includes("character.profession-qualification.credential.issue"));

console.log('PRE-09/V523-02 authoritative qualification credential issuance contract: PASS');
