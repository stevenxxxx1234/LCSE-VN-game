import {
  deepFreezeDomainOperation,
  DOMAIN_OPERATION_CALCULATION_PROFILE_V1,
  validateDomainOperationContract,
  type DomainOperationContract,
} from './domainOperationContract';
import { PROFESSION_HIRE_ADAPTER_VERSION } from './professionHireAdapterVersion';

export interface DomainOperationRegistryResolution {
  readonly status: 'FOUND' | 'OPERATION_NOT_REGISTERED' | 'OPERATION_VERSION_MISMATCH' | 'ADAPTER_VERSION_UNSUPPORTED' | 'POLICY_VERSION_MISMATCH' | 'OPERATION_RETIRED' | 'REGISTRY_INVALID';
  readonly contract?: DomainOperationContract;
  readonly blockers: readonly string[];
}

export interface DomainOperationRegistry {
  readonly valid: boolean;
  readonly issues: readonly string[];
  readonly contracts: readonly DomainOperationContract[];
  resolve(operationType: string, adapterVersion: string, policyVersion: string, descriptorVersion?: string): DomainOperationRegistryResolution;
}

/**
 * Creates an immutable registry from app-owned descriptors. Invalid definitions
 * disable the registry as a whole; partial registration is never silently accepted.
 */
export function createDomainOperationRegistry(definitions: readonly DomainOperationContract[]): DomainOperationRegistry {
  const issues: string[] = [];
  if (!Array.isArray(definitions)) issues.push('DOMAIN_OPERATION_REGISTRY_NOT_ARRAY');
  const rows = Array.isArray(definitions) ? definitions : [];
  const operations = new Set<string>();
  const descriptors = new Set<string>();
  for (const row of rows) {
    const validation = validateDomainOperationContract(row);
    issues.push(...validation.issues.map(issue => `${row?.operationType || 'UNKNOWN'}:${issue}`));
    if (row && typeof row === 'object') {
      if (operations.has(row.operationType)) issues.push(`DOMAIN_OPERATION_DUPLICATE:${row.operationType}`);
      operations.add(row.operationType);
      const key = `${row.descriptorId}@${row.descriptorVersion}`;
      if (descriptors.has(key)) issues.push(`DOMAIN_OPERATION_DESCRIPTOR_DUPLICATE:${key}`);
      descriptors.add(key);
    }
  }
  const frozen = Object.freeze(rows.filter(row => row && typeof row === 'object')
    .map(row => deepFreezeDomainOperation(structuredClone(row))));
  const registry: DomainOperationRegistry = {
    valid: issues.length === 0,
    issues: Object.freeze(issues),
    contracts: frozen,
    resolve(operationType: string, adapterVersion: string, policyVersion: string, descriptorVersion?: string): DomainOperationRegistryResolution {
      if (issues.length) return { status: 'REGISTRY_INVALID', blockers: Object.freeze([...issues]) };
      if (!operationType || !adapterVersion || !policyVersion) return { status: 'OPERATION_NOT_REGISTERED', blockers: ['DOMAIN_OPERATION_LOOKUP_INPUT_INVALID'] };
      const matches = frozen.filter(row => row.operationType === operationType);
      if (!matches.length) return { status: 'OPERATION_NOT_REGISTERED', blockers: [`DOMAIN_OPERATION_NOT_REGISTERED:${operationType}`] };
      const compatibleAdapter = matches.filter(row => row.adapterVersion === adapterVersion);
      if (!compatibleAdapter.length) return { status: 'ADAPTER_VERSION_UNSUPPORTED', blockers: [`DOMAIN_OPERATION_ADAPTER_VERSION_UNSUPPORTED:${operationType}:${adapterVersion}`] };
      const compatiblePolicy = compatibleAdapter.filter(row => row.policyVersion === policyVersion);
      if (!compatiblePolicy.length) return { status: 'POLICY_VERSION_MISMATCH', blockers: [`DOMAIN_OPERATION_POLICY_VERSION_MISMATCH:${operationType}:${policyVersion}`] };
      const compatibleDescriptor = descriptorVersion === undefined ? compatiblePolicy
        : compatiblePolicy.filter(row => row.descriptorVersion === descriptorVersion);
      if (!compatibleDescriptor.length) return { status: 'OPERATION_VERSION_MISMATCH', blockers: [`DOMAIN_OPERATION_DESCRIPTOR_VERSION_MISMATCH:${operationType}:${descriptorVersion}`] };
      if (compatibleDescriptor.length !== 1) return { status: 'REGISTRY_INVALID', blockers: [`DOMAIN_OPERATION_MATCH_AMBIGUOUS:${operationType}`] };
      if (compatibleDescriptor[0].lifecycle.status !== 'ACTIVE' || compatibleDescriptor[0].admission === 'RETIRED') {
        return { status: 'OPERATION_RETIRED', blockers: [`DOMAIN_OPERATION_RETIRED:${operationType}`] };
      }
      return { status: 'FOUND', contract: compatibleDescriptor[0], blockers: Object.freeze([]) };
    },
  };
  return Object.freeze(registry);
}

/** First real operation contract. It is deliberately SHADOW_ONLY, not a write permit. */
export const PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT: DomainOperationContract = deepFreezeDomainOperation({
  schemaVersion: 1,
  calculation: DOMAIN_OPERATION_CALCULATION_PROFILE_V1,
  descriptorId: 'profession.hire.domain-operation',
  descriptorVersion: '1.0.0',
  domainId: 'profession',
  operationType: 'profession.hire',
  adapterVersion: PROFESSION_HIRE_ADAPTER_VERSION,
  policyVersion: '1.0.0',
  admission: 'SHADOW_ONLY',
  productionWriteEnabled: false,
  scope: {
    scopeId: 'profession.hire.operation-scope.v1',
    mode: 'FINITE_CLOSED',
    precision: 'FUNCTIONAL',
    includedStructureTypes: ['character', 'faction', 'job-opening', 'ability', 'organization', 'player-principal'],
    excludedStructureTypes: ['unobserved-world-structure', 'narrative-projection'],
    unknownBoundaryRefs: [],
    invalidatedBy: ['TARGET_VERSION', 'RULE_VERSION', 'EVIDENCE_VERSION', 'SCOPE_CHANGE', 'TIME_ADVANCE'],
    localResultNeverImpliesGlobalCompleteness: true,
  },
  structures: {
    inputTypes: ['character', 'faction', 'job-opening', 'ability', 'organization', 'player-principal'],
    outputTypes: ['profession-contract', 'faction-membership', 'faction-enrollment', 'job-opening-capacity'],
    identityContracts: [
      { structureType: 'character', identityContractRef: 'domain.identityContracts.character-id', identitySourceRef: 'stores/useCharacterStore.ts#getAllCharacters(characterId)', versionSourceRef: 'character.entityVersion', owner: 'Character domain', status: 'IMPLEMENTED' },
      { structureType: 'faction', identityContractRef: 'domain.factionIdentityRules.faction-id', identitySourceRef: 'stores/useWorldStore.ts#countries.cities.factions(id)', versionSourceRef: 'game.worldVersion', owner: 'World/Organization domain', status: 'IMPLEMENTED' },
      { structureType: 'job-opening', identityContractRef: 'FactionJobOpening.id@factionId', identitySourceRef: 'Faction.jobOpenings[].id', versionSourceRef: 'game.worldVersion', owner: 'Profession/Organization domain', status: 'IMPLEMENTED' },
      { structureType: 'ability', identityContractRef: 'CharacterSkill.id@characterId', identitySourceRef: 'Character.skills[].id', versionSourceRef: 'character.entityVersion', owner: 'Character/Ability domain', status: 'IMPLEMENTED' },
      { structureType: 'organization', identityContractRef: 'Faction.id', identitySourceRef: 'Faction.id', versionSourceRef: 'game.worldVersion', owner: 'Organization domain', status: 'IMPLEMENTED' },
      { structureType: 'player-principal', identityContractRef: 'session.activePrincipalId', identitySourceRef: 'LcseOperationRequest.principalId+activePrincipalId', versionSourceRef: 'session.principalVersion', owner: 'Session/Application boundary', status: 'PARTIAL' },
    ],
  },
  obligations: {
    pId: [
      { obligationRef: 'hire.pid.character', sourceRef: 'services/professionalService.ts#findCharacter' , required: true },
      { obligationRef: 'hire.pid.faction', sourceRef: 'services/professionalService.ts#locateFaction', required: true },
      { obligationRef: 'hire.pid.opening', sourceRef: 'services/professionalService.ts#hireCharacterToFaction(jobOpeningId)', required: true },
      { obligationRef: 'hire.pid.skill', sourceRef: 'services/professionalService.ts#hireCharacterToFaction(skillId)', required: true },
      { obligationRef: 'hire.pid.contract', sourceRef: 'services/professionalService.ts#hireCharacterToFaction(contractId)', required: true },
    ],
    pExec: [
      { obligationRef: 'hire.pexec.employee.alive', sourceRef: 'services/professionalService.ts#hireCharacterToFaction', required: true },
      { obligationRef: 'hire.pexec.skill.qualification', sourceRef: 'domain/professionRules.ts#validateProfessionRoleSkill', required: true },
      { obligationRef: 'hire.pexec.faction.tier', sourceRef: 'services/professionalService.ts#hireCharacterToFaction.beforeExecute', required: true },
      { obligationRef: 'hire.pexec.opening.capacity', sourceRef: 'domain/professionRules.ts#validateFactionJobOpening', required: true },
      { obligationRef: 'hire.pexec.payroll.coverage', sourceRef: 'domain/professionRules.ts#calculateOneMonthPayrollCommitment', required: true },
      { obligationRef: 'hire.pexec.schedule.valid', sourceRef: 'services/professionalService.ts#validateProfessionSchedule', required: true },
      { obligationRef: 'hire.pexec.contract.unique', sourceRef: 'services/professionalService.ts#hireCharacterToFaction', required: true },
    ],
    pTask: [
      { obligationRef: 'hire.ptask.active-profession', sourceRef: 'hire.result.profession-active', required: true },
      { obligationRef: 'hire.ptask.faction-member', sourceRef: 'hire.result.faction-member', required: true },
      { obligationRef: 'hire.ptask.faction-enrollment', sourceRef: 'hire.result.faction-enrollment', required: true },
      { obligationRef: 'hire.ptask.opening-decrement', sourceRef: 'hire.result.opening-capacity-decremented', required: true },
      { obligationRef: 'hire.ptask.success', sourceRef: 'domain/goalContract.ts#verifyGoalResult', required: true },
    ],
  },
  authorities: [
    { factRef: 'hire.result.profession-active', authorityRef: 'character.professions', sourceRef: 'stores/useCharacterStore.ts#getAllCharacters', sourceKind: 'AUTHORITATIVE_STORE', fieldPath: 'Character.professions[contractId].contractStatus', versionSourceRef: 'Character.entityVersion', owner: 'Character domain' },
    { factRef: 'hire.result.faction-member', authorityRef: 'faction.memberCharacterIds', sourceRef: 'stores/useWorldStore.ts#countries.cities.factions', sourceKind: 'AUTHORITATIVE_STORE', fieldPath: 'Faction.memberCharacterIds[characterId]', versionSourceRef: 'Game.worldVersion', owner: 'World/Organization domain' },
    { factRef: 'hire.result.faction-enrollment', authorityRef: 'faction.enrollments', sourceRef: 'stores/useWorldStore.ts#countries.cities.factions', sourceKind: 'AUTHORITATIVE_STORE', fieldPath: 'Faction.enrollments[characterId]', versionSourceRef: 'Game.worldVersion', owner: 'World/Organization domain' },
    { factRef: 'hire.result.opening-capacity-decremented', authorityRef: 'faction.jobOpenings', sourceRef: 'stores/useWorldStore.ts#countries.cities.factions.jobOpenings', sourceKind: 'AUTHORITATIVE_STORE', fieldPath: 'Faction.jobOpenings[openingId].openingsRemaining', versionSourceRef: 'Game.worldVersion', owner: 'World/Profession domain' },
  ],
  relations: [
    { relationType: 'employment-contract', sourceStructureType: 'character', targetStructureType: 'faction', authorityRef: 'character.professions', identityPolicyRef: 'profession-contract.id', cardinalityPolicyRef: 'character-active-employment-contract-policy', lifecyclePolicyRef: 'profession.contractStatus' },
    { relationType: 'member-of', sourceStructureType: 'character', targetStructureType: 'faction', authorityRef: 'faction.memberCharacterIds', identityPolicyRef: 'characterId+factionId', cardinalityPolicyRef: 'faction.memberCharacterIds.unique', lifecyclePolicyRef: 'faction membership lifecycle' },
    { relationType: 'enrolled-in', sourceStructureType: 'character', targetStructureType: 'faction', authorityRef: 'faction.enrollments', identityPolicyRef: 'characterId+factionId', cardinalityPolicyRef: 'faction.enrollments.characterId.unique', lifecyclePolicyRef: 'enrollment lifecycle' },
    { relationType: 'opens-position', sourceStructureType: 'faction', targetStructureType: 'job-opening', authorityRef: 'faction.jobOpenings', identityPolicyRef: 'jobOpeningId@factionId', cardinalityPolicyRef: 'jobOpening.openingsRemaining>=0', lifecyclePolicyRef: 'jobOpening.active/capacity lifecycle' },
  ],
  command: {
    commandType: 'profession.hire',
    commandFactoryRef: 'services/authoritativeMutation.ts#createGameCommand',
    executorBoundaryRef: 'domain/gameCommand.ts#gameCommandExecutor.execute',
    idempotencyKeyRef: 'profession-hire:${contractId}',
    expectedWorldVersionRef: 'useGameStore.worldVersion',
    expectedEntityVersionRefs: ['useCharacterStore.character.entityVersion'],
    actorIdentityRef: 'GameCommand.actorId=characterId',
    targetIdentityRefs: ['GameCommand.targetId=characterId', 'Faction.id', 'JobOpening.id', 'Skill.id', 'contractId'],
    writeEntryPointRef: 'services/professionalService.ts#hireCharacterToFaction',
    writesOnlyThroughExistingDomainService: true,
  },
  transaction: {
    strategy: 'ATOMIC',
    transactionBoundaryRef: 'services/authoritativeMutation.ts#executeAuthoritativeMutation -> domain/transactionBoundary.ts#runTransactionLifecycle -> services/turnTransaction.ts',
    transactionIdRequired: true,
    affectedDomains: ['profession', 'character', 'organization'],
    affectedEntityRoles: ['employee-character', 'employer-faction', 'job-opening', 'enrollment-edge', 'profession-contract'],
    emittedEventTypes: ['profession.hire'],
    eventJournalRef: 'services/domainEventJournal.ts#getDomainEventJournalReadSnapshot',
  },
  result: {
    expectedFacts: ['hire.result.profession-active', 'hire.result.faction-member', 'hire.result.faction-enrollment', 'hire.result.opening-capacity-decremented'],
    readbackObservations: [
      { expectedFactRef: 'hire.result.profession-active', authorityRef: 'character.professions', sourceRef: 'stores/useCharacterStore.ts#getAllCharacters', sourceKind: 'AUTHORITATIVE_STORE', fieldPath: 'Character.professions[contractId].contractStatus', versionSourceRef: 'Character.entityVersion', owner: 'Character domain' },
      { expectedFactRef: 'hire.result.faction-member', authorityRef: 'faction.memberCharacterIds', sourceRef: 'stores/useWorldStore.ts#countries.cities.factions', sourceKind: 'AUTHORITATIVE_STORE', fieldPath: 'Faction.memberCharacterIds[characterId]', versionSourceRef: 'Game.worldVersion', owner: 'World/Organization domain' },
      { expectedFactRef: 'hire.result.faction-enrollment', authorityRef: 'faction.enrollments', sourceRef: 'stores/useWorldStore.ts#countries.cities.factions', sourceKind: 'AUTHORITATIVE_STORE', fieldPath: 'Faction.enrollments[characterId]', versionSourceRef: 'Game.worldVersion', owner: 'World/Organization domain' },
      { expectedFactRef: 'hire.result.opening-capacity-decremented', authorityRef: 'faction.jobOpenings', sourceRef: 'stores/useWorldStore.ts#countries.cities.factions.jobOpenings', sourceKind: 'AUTHORITATIVE_STORE', fieldPath: 'Faction.jobOpenings[openingId].openingsRemaining', versionSourceRef: 'Game.worldVersion', owner: 'World/Profession domain' },
    ],
    completionRequiresAllFacts: true,
  },
  unknownPolicy: {
    missing: 'UNRESOLVED_BLOCK', unknown: 'UNRESOLVED_BLOCK', conflict: 'CONFLICT_BLOCK',
    stale: 'INVALIDATE_AND_RECOMPUTE', unavailable: 'UNRESOLVED_BLOCK', unknownIsNotFalse: true, conflictIsNotTrue: true,
  },
  evaluator: {
    deterministicRuleRefs: [
      'domain/professionRules.ts#validateProfessionRoleSkill',
      'domain/professionRules.ts#validateFactionJobOpening',
      'domain/professionRules.ts#calculateOneMonthPayrollCommitment',
      'services/professionalService.ts#validateProfessionSchedule',
    ],
    rulesetVersion: 'profession-rules.v1',
    schemaVersionRef: 'domain/transitionSpecification.ts#TransitionSpecification/1',
    testSetRefs: ['tests/v305-profession-hire-shadow.test.mjs', 'tests/v306-persisted-provenance-resolver.test.mjs', 'tests/v308-profession-hire-runtime-isolation.test.mjs'],
  },
  lifecycle: { status: 'ACTIVE', owner: 'Profession domain', reviewedBy: 'VN Simulator LCSE architecture', },
});

export const TRUSTED_DOMAIN_OPERATION_REGISTRY = createDomainOperationRegistry([
  PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT,
]);

export function resolveTrustedDomainOperationContract(
  operationType: string,
  adapterVersion: string,
  policyVersion: string,
  descriptorVersion?: string,
): DomainOperationRegistryResolution {
  return TRUSTED_DOMAIN_OPERATION_REGISTRY.resolve(operationType, adapterVersion, policyVersion, descriptorVersion);
}
