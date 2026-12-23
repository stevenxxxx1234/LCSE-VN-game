import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT } = require('../.test-build/domain/lcse/domainOperationRegistry.js');
const { evaluateTrustedDomainOperationShadow, previewDomainOperationShadow } = require('../.test-build/domain/lcse/domainOperationKernel.js');
const { LCSE_STRUCTURAL_OPERATOR_CATALOG, validateStructuralOperatorSet } = require('../.test-build/domain/lcse/structuralOperatorCatalog.js');

const META_DIMS = ['IDENTITY', 'RELATION', 'CONSTRAINT', 'EVIDENCE', 'TARGET', 'RESULT_CORRESPONDENCE'];
function operatorContracts(contract) {
  const pId = contract.obligations.pId.map(row => row.obligationRef);
  const pExec = contract.obligations.pExec.map(row => row.obligationRef);
  const facts = [...contract.result.expectedFacts];
  return [
    { operationId:'test.identify', operator:'IDENTIFY', operationVersion:'1.0.0', inputStructureTypes:['character'], outputStructureTypes:[], preconditionRefs:[], postconditionRefs:pId, identityPolicy:'PRESERVE', reversibility:'READ_ONLY', sideEffect:'READ_ONLY', domainEvaluatorRef:'test.identity.evaluator', deterministic:true, resourceBudget:{maxSteps:10,maxDurationMs:100} },
    { operationId:'test.relate', operator:'RELATE', operationVersion:'1.0.0', inputStructureTypes:['character','faction'], outputStructureTypes:[], preconditionRefs:[], postconditionRefs:['test.relation.exists'], identityPolicy:'NOT_APPLICABLE', reversibility:'READ_ONLY', sideEffect:'READ_ONLY', domainEvaluatorRef:'test.relation.evaluator', deterministic:true, resourceBudget:{maxSteps:10,maxDurationMs:100} },
    { operationId:'test.constrain', operator:'CONSTRAIN', operationVersion:'1.0.0', inputStructureTypes:['character'], outputStructureTypes:[], preconditionRefs:[], postconditionRefs:pExec, identityPolicy:'NOT_APPLICABLE', reversibility:'READ_ONLY', sideEffect:'READ_ONLY', domainEvaluatorRef:'test.constraint.evaluator', deterministic:true, resourceBudget:{maxSteps:10,maxDurationMs:100} },
    { operationId:'test.transform', operator:'TRANSFORM', operationVersion:'1.0.0', inputStructureTypes:['character'], outputStructureTypes:['profession-contract'], preconditionRefs:[...pId,...pExec], postconditionRefs:facts, identityPolicy:'PRESERVE', reversibility:'COMPENSATABLE', sideEffect:'DOMAIN_WRITE', domainEvaluatorRef:'test.transform.evaluator', deterministic:true, resourceBudget:{maxSteps:10,maxDurationMs:100} },
    { operationId:'test.verify', operator:'VERIFY', operationVersion:'1.0.0', inputStructureTypes:['profession-contract'], outputStructureTypes:[], preconditionRefs:facts, postconditionRefs:facts, identityPolicy:'NOT_APPLICABLE', reversibility:'READ_ONLY', sideEffect:'READ_ONLY', domainEvaluatorRef:'test.verify.evaluator', deterministic:true, resourceBudget:{maxSteps:10,maxDurationMs:100} },
  ];
}
function makeInput(patch = {}) {
  const contract = PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT;
  const evidence = Array.from({ length: 17 }, (_, index) => ({
    obligationRef: [...contract.obligations.pId, ...contract.obligations.pExec, ...contract.obligations.pTask][index].obligationRef,
    verdict: 'TRUE', evidenceRefs: [`evidence-${index + 1}`],
  }));
  const scope = {
    schemaVersion: 1, computationId: 'hire-computation-001', computationVersion: 1,
    logicLevel: 'OPERATION', semanticScope: { scopeId: contract.scope.scopeId, version: '1.0.0', description: 'profession.hire declared operation scope' },
    precision: 'FUNCTIONAL', mode: 'FINITE_CLOSED',
    targetAnchors: [{ targetRef: 'char-001', structureType: 'character', anchorKind: 'KNOWN_SEMANTIC', sourceRef: 'store.character', semanticBaseRef: 'identity.character.contract', isProofPremise: false }],
    includedStructureRefs: ['char-001'], excludedStructureRefs: [], unknownBoundaryRefs: [],
    dimensions: ['IDENTITY', 'CORE_ELEMENTS', 'ATTRIBUTES', 'RELATIONS', 'TEMPORAL', 'ENVIRONMENT'],
    temporalBoundary: { from: 100, to: 100, timeModel: 'game.world-time.v1' },
    spatialBoundary: { mode: 'LOCAL', regionRefs: [] },
    invalidatedBy: ['TARGET_VERSION', 'RULE_VERSION', 'EVIDENCE_VERSION', 'SCOPE_CHANGE', 'TIME_ADVANCE'],
    budget: { maxStructures: 5, maxRelations: 8, maxCandidateEvaluations: 16 },
    nonPromotionRule: 'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS',
  };
  const snapshot = {
    schemaVersion: 1, snapshotId: 'snapshot-hire-001', canonicalizerId: 'game-lcse.canonical-structure-snapshot',
    canonicalizerVersion: '1.0.0', capturedAt: 100, worldTime: 100, worldVersion: 12,
    completeness: 'CLOSED_FOR_OPERATION_SCOPE', missingStructureRefs: [], limitations: [],
    structures: [{ structureId: 'char-001', structureType: 'character', schemaVersion: 1, lifecycleStatus: 'active',
      entityVersion: 3, versionScope: 'ENTITY', owner: 'character-domain', sourceRef: 'store.character', payload: { characterId: 'char-001' } }],
  };
  const structuralInput = {
    scope, snapshot, relations: [],
    candidates: [{ candidateId: 'hire-employee-identity', description: 'employee identity continuity', dimension: 'IDENTITY', evidenceRefs: ['structural-evidence'],
      applicability: 'TRUE', necessity: 'NECESSARY', alternativeCheck: 'NO_VALID_ALTERNATIVE', redundancy: 'NON_REDUNDANT' }],
    candidateSetSufficiency: 'TRUE', minimalityChecked: true, targetIdentityChecked: true,
    categoryBoundaryChecked: true, resultCorrespondenceChecked: true, evidenceClosure: 'TRUE',
  };
  const metaLogicContext = {
    schemaVersion: 1, contextId: 'hire-meta-logic-001', contextVersion: 1,
    ruleSetRef: 'profession.hire.rules', ruleSetVersion: 'profession-rules.v1',
    scopeId: contract.scope.scopeId, scopeVersion: '1.0.0', logicLevel: 'OPERATION', precision: 'FUNCTIONAL',
    dimensions: [...META_DIMS], identityPolicy: 'PRESERVE',
    constraintVerdicts: { pId: 'TRUE', pExec: 'TRUE', pTask: 'TRUE' },
    inputVersions: [{ structureRef: 'char-001', structureType: 'character', version: 'entity:3' }],
    requiredOutputTypes: ['profession-contract'], evidenceRefs: [...Array.from({ length: 17 }, (_, i) => `evidence-${i + 1}`), 'structural-evidence'],
    nonPromotionRule: 'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS',
  };
  const metaLogicObligations = META_DIMS.map((dimension, index) => ({
    obligationId: `meta-obligation-${index + 1}`, dimension, description: `${dimension} obligation`, verdict: 'TRUE', evidenceRefs: [`evidence-${index + 1}`],
  }));
  const base = {
    operationType: 'profession.hire', adapterVersion: '1.0.0', policyVersion: '1.0.0', descriptorVersion: '1.0.0',
    structuralInput, operatorContracts: operatorContracts(contract), metaLogicContext, metaLogicObligations, obligationEvidence: evidence,
  };
  if (patch.pExecVerdict) {
    const targetRef = contract.obligations.pExec[0].obligationRef;
    base.obligationEvidence = evidence.map(row => row.obligationRef === targetRef ? { ...row, verdict: patch.pExecVerdict } : row);
    base.metaLogicContext = { ...base.metaLogicContext, constraintVerdicts: { ...base.metaLogicContext.constraintVerdicts, pExec: patch.pExecVerdict } };
  }
  if (patch.pTaskVerdict) {
    const targetRef = contract.obligations.pTask[0].obligationRef;
    base.obligationEvidence = evidence.map(row => row.obligationRef === targetRef ? { ...row, verdict: patch.pTaskVerdict } : row);
    base.metaLogicContext = { ...base.metaLogicContext, constraintVerdicts: { ...base.metaLogicContext.constraintVerdicts, pTask: patch.pTaskVerdict } };
  }
  if (patch.scopeMismatch) base.structuralInput = { ...structuralInput, scope: { ...scope, semanticScope: { ...scope.semanticScope, scopeId: 'wrong.scope' } } };
  if (patch.missingObligation) base.obligationEvidence = evidence.slice(1);
  return base;
}

const success = evaluateTrustedDomainOperationShadow(makeInput());
assert.equal(success.status, 'SHADOW_CANDIDATE_VALIDATED', success.blockers.join('|'));
const compoundIdentityScope = makeInput();
compoundIdentityScope.structuralInput.scope.targetAnchors[0].semanticBaseRef = 'FactionJobOpening.id@factionId';
assert.deepEqual(require('../.test-build/domain/lcse/structuralComputation.js').validateStructuralComputationScope(compoundIdentityScope.structuralInput.scope), []);

assert.equal(success.trustSource, 'TRUSTED_APPLICATION_REGISTRY');
assert.equal(success.structuralVerdict, 'CLOSED_SCOPE_ESTABLISHED');
assert.equal(success.metaLogicVerdict, 'TRUE');
assert.equal(success.pId, 'TRUE'); assert.equal(success.pExec, 'TRUE'); assert.equal(success.pTask, 'TRUE');
assert.equal(success.globalCompleteness, false);
assert.equal(success.executionAuthorized, false);
assert.equal(success.productionWriteEnabled, false);
assert.equal(success.operatorKindsValidated.join(','), 'IDENTIFY,RELATE,CONSTRAIN,TRANSFORM,VERIFY');
assert.equal(LCSE_STRUCTURAL_OPERATOR_CATALOG.length, 10, 'all ten reusable structural operator kinds must be registered');
assert.deepEqual(LCSE_STRUCTURAL_OPERATOR_CATALOG.map(row => row.operator), ['IDENTIFY','DECOMPOSE','COMPOSE','RELATE','CONSTRAIN','PROPAGATE','TRANSFORM','EVOLVE','VERIFY','RECOVER']);
const allOperatorContracts = LCSE_STRUCTURAL_OPERATOR_CATALOG.map((definition, index) => ({
  operationId: `catalog.operator.${definition.operator.toLowerCase()}`,
  operator: definition.operator,
  operationVersion: '1.0.0',
  inputStructureTypes: Array.from({ length: definition.minimumInputTypes }, () => 'structure'),
  outputStructureTypes: Array.from({ length: definition.minimumOutputTypes }, () => 'derived-structure'),
  preconditionRefs: definition.requiresPreconditions ? ['precondition.required'] : [],
  postconditionRefs: definition.requiresPostconditions ? ['postcondition.required'] : [],
  identityPolicy: definition.allowedIdentityPolicies[0],
  reversibility: definition.allowedSideEffects[0] === 'READ_ONLY' ? 'READ_ONLY' : definition.allowedSideEffects[0] === 'DOMAIN_WRITE' ? 'COMPENSATABLE' : 'REVERSIBLE',
  sideEffect: definition.allowedSideEffects[0],
  domainEvaluatorRef: `catalog.operator.evaluator.${index}`,
  deterministic: true,
  resourceBudget: { maxSteps: 10, maxDurationMs: 100 },
}));
assert.equal(validateStructuralOperatorSet(allOperatorContracts).valid, true, 'all ten generic operators must have a valid reusable contract form');
assert.equal(validateStructuralOperatorSet(operatorContracts(PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT)).valid, true);
const invalidTransform = operatorContracts(PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT);
invalidTransform.find(row => row.operator === 'TRANSFORM').postconditionRefs = [];
assert.equal(validateStructuralOperatorSet(invalidTransform).valid, false, 'transform without postconditions must fail closed');

assert.equal(evaluateTrustedDomainOperationShadow(makeInput({ pExecVerdict: 'UNKNOWN' })).status, 'BLOCKED_UNRESOLVED');
assert.equal(evaluateTrustedDomainOperationShadow(makeInput({ pExecVerdict: 'CONFLICT' })).status, 'BLOCKED_CONFLICT');
assert.equal(evaluateTrustedDomainOperationShadow(makeInput({ pTaskVerdict: 'FALSE' })).status, 'REJECTED');
assert.equal(evaluateTrustedDomainOperationShadow(makeInput({ scopeMismatch: true })).status, 'INVALID_SCOPE');
assert.equal(evaluateTrustedDomainOperationShadow(makeInput({ missingObligation: true })).status, 'INVALID_INPUT');
assert.equal(evaluateTrustedDomainOperationShadow({ ...makeInput(), operationType: 'inventory.transfer' }).status, 'OPERATION_NOT_REGISTERED');

const localContract = structuredClone(PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT);
localContract.scope.mode = 'LOCAL_OPEN';
localContract.scope.unknownBoundaryRefs = ['unobserved.neighbouring-structures'];
const localInput = makeInput();
localInput.structuralInput.scope = { ...localInput.structuralInput.scope, mode: 'LOCAL_OPEN', unknownBoundaryRefs: ['unobserved.neighbouring-structures'] };
localInput.structuralInput.snapshot = { ...localInput.structuralInput.snapshot, completeness: 'OPEN_LOCAL_SCOPE' };
const localReport = previewDomainOperationShadow(localContract, localInput);
assert.equal(localReport.status, 'LOCAL_SCOPE_ONLY', localReport.blockers.join('|'));
assert.equal(localReport.trustSource, 'UNTRUSTED_PREVIEW_CONTRACT');
assert.equal(localReport.globalCompleteness, false);
assert.equal(localReport.executionAuthorized, false);

const invalidProfile = structuredClone(PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT);
invalidProfile.calculation.metaLogicDimensions = ['IDENTITY'];
assert.equal(previewDomainOperationShadow(invalidProfile, makeInput()).status, 'INVALID_CONTRACT');
console.log('V312 unified domain-operation kernel: structural scope + meta-logic + P_id/P_exec/P_task + four-valued evidence + shadow-only gate tests passed.');
