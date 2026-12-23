import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const {
  createProfessionHireTransitionSpecification,
  PROFESSION_HIRE_TRANSITION_MAPPING_EVIDENCE,
} = require('../.test-build/domain/transitionSpecificationExamples.js');
const { validateTransitionSpecification, canTransitionOutcome } = require('../.test-build/domain/transitionSpecification.js');
const { fingerprintGoalCoreIntent } = require('../.test-build/domain/goalContract.js');
const { createProfessionHireEventTaskDraft } = require('../.test-build/domain/eventTaskExamples.js');

function fixture() {
  const draft = createProfessionHireEventTaskDraft({
    goalId: 'goal_hire_001', eventId: 'event_hire_001', contractId: 'contract_hire_001',
    characterId: 'char_hire_001', factionId: 'faction_hire_001', jobOpeningId: 'opening_hire_001',
    skillId: 'skill_hire_001', positionName: '守备教习', description: '负责新成员基础训练',
    annualSalary: 12000, positionTier: 2, requiredSkillCategory: 'combat',
    requiredSkillSubCategory: 'sword', oneMonthPayrollCommitment: 1000,
    createdAtWorldTime: 100, actorRef: 'player:main',
  });
  draft.goalContract.status = 'validated';
  const spec = createProfessionHireTransitionSpecification(draft.goalContract, draft.task);
  return { ...draft, spec };
}

function report(spec, draft = fixture()) {
  return validateTransitionSpecification(spec, { goalContract: draft.goalContract, eventTask: draft.task });
}

// 1. The profession.hire mapping is structurally valid but cannot be executed.
{
  const draft = fixture();
  const result = report(draft.spec, draft);
  assert.equal(result.scope, 'TRANSITION_SPECIFICATION_STRUCTURE_AND_BINDING_ONLY');
  assert.equal(result.verdict, 'TRUE');
  assert.equal(result.valid, true);
  assert.equal(result.executionReadiness, 'CANDIDATE_ONLY');
  assert.equal(draft.spec.readiness.executable, false);
  assert.equal(draft.spec.readiness.status, 'CANDIDATE_ONLY');
  for (const code of [
    'AUTHORIZATION_PERMIT_GATE_NOT_ESTABLISHED',
    'COMPOSITE_DETERMINISTIC_EVALUATOR_NOT_EXTRACTED',
    'EXECUTION_ADAPTER_NOT_IMPLEMENTED',
    'POST_COMMIT_READBACK_NOT_ESTABLISHED',
    'FORWARD_COMPENSATOR_NOT_ESTABLISHED',
  ]) assert.ok(result.blockers.includes(code), `missing blocker ${code}`);
  assert.deepEqual(result.topologicalNodeOrder, [
    'hire.initial-preflight', 'hire.transaction-preflight', 'hire.faction-write',
    'hire.organization-stage-readback', 'hire.profession-write', 'hire.primary-command-record',
    'hire.transaction-commit', 'hire.postcommit-readback',
  ]);
}

// 2. All three constraint families remain explicit and non-interchangeable.
{
  const { spec } = fixture();
  assert.ok(spec.identityInvariants.every(row => row.group === 'P_ID'));
  assert.ok(spec.executionConstraints.every(row => row.group === 'P_EXEC'));
  assert.ok(spec.taskConstraints.every(row => row.group === 'P_TASK'));
  assert.ok(spec.identityInvariants.some(row => row.description.includes('稳定 characterId')));
  assert.ok(spec.executionConstraints.some(row => row.description.includes('一个月工资承诺')));
  assert.ok(spec.taskConstraints.some(row => row.sourcePredicateRefId === 'hire.result.profession-active'));
}

// 3. The actual service path has nested world and character writes plus an outer command.
{
  const { spec } = fixture();
  const commandNodes = spec.operationGraph.nodes.filter(node => node.kind === 'command');
  assert.deepEqual(commandNodes.map(node => [node.commandRole, node.commandType]), [
    ['NESTED', 'world.countries.set'],
    ['NESTED', 'character.update'],
    ['PRIMARY', 'profession.hire'],
  ]);
  assert.equal(spec.expectedEvents.length, 3);
  assert.ok(spec.expectedEvents.every(row => row.semantics === 'COMMAND_EXECUTION_FACT_ONLY'));
  assert.ok(spec.expectedEvents.every(row => row.transactionScoped === true));
  assert.ok(spec.operationGraph.edges.some(edge => edge.fromNodeId === 'hire.faction-write' && edge.toNodeId === 'hire.organization-stage-readback'));
  assert.ok(spec.operationGraph.edges.some(edge => edge.fromNodeId === 'hire.organization-stage-readback' && edge.toNodeId === 'hire.profession-write'));
  assert.ok(spec.operationGraph.edges.some(edge => edge.fromNodeId === 'hire.transaction-commit' && edge.toNodeId === 'hire.postcommit-readback'));
}

// 4. A primary command must agree with the bound GoalPlanStep and command registry.
{
  const { spec, ...draft } = fixture();
  const invalid = structuredClone(spec);
  invalid.operationGraph.nodes.find(node => node.commandRole === 'PRIMARY').commandType = 'world.countries.set';
  const result = report(invalid, draft);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(row => row.code === 'TRANSITION_PRIMARY_COMMAND_MISMATCH'));
  const unregistered = structuredClone(spec);
  unregistered.operationGraph.nodes.find(node => node.commandRole === 'PRIMARY').commandType = 'not.a.real.command';
  assert.equal(report(unregistered, draft).valid, false);
}

// 5. Goal / EventTask / version / plan binding cannot be silently altered.
{
  const { spec, ...draft } = fixture();
  for (const mutate of [
    value => { value.binding.goalId = 'goal_other'; },
    value => { value.binding.goalVersion += 1; },
    value => { value.binding.eventId = 'event_other'; },
    value => { value.binding.eventVersion += 1; },
    value => { value.binding.planId = 'plan_other'; },
  ]) {
    const invalid = structuredClone(spec); mutate(invalid);
    assert.ok(report(invalid, draft).issues.some(row => row.code === 'TRANSITION_GOAL_EVENT_BINDING_MISMATCH'));
  }
  const invalidTask = structuredClone(draft.task);
  invalidTask.goalVersion += 1;
  assert.equal(validateTransitionSpecification(spec, { goalContract: draft.goalContract, eventTask: invalidTask }).valid, false);
}

// 6. A single Transition operation may belong to a broader Goal/Event type.
{
  const { spec, ...draft } = fixture();
  const broaderGoal = structuredClone(draft.goalContract);
  broaderGoal.intent.goalType = 'faction.project.establish';
  broaderGoal.intent.coreIntentHash = fingerprintGoalCoreIntent(broaderGoal.intent);
  const broaderTask = structuredClone(draft.task);
  broaderTask.eventType = 'faction.project.establish';
  assert.equal(validateTransitionSpecification(spec, { goalContract: broaderGoal, eventTask: broaderTask }).valid, true);
  const wrongOperation = structuredClone(spec);
  wrongOperation.operationType = 'world.countries.set';
  assert.ok(validateTransitionSpecification(wrongOperation, { goalContract: draft.goalContract, eventTask: draft.task }).issues
    .some(row => row.code === 'TRANSITION_OPERATION_TYPE_NOT_BOUND_TO_PRIMARY_COMMAND'));
}

// 7. Operation graph cycles, dangling links and duplicate edges are rejected.
{
  const { spec, ...draft } = fixture();
  const cycle = structuredClone(spec);
  cycle.operationGraph.edges.push({ fromNodeId: 'hire.postcommit-readback', toNodeId: 'hire.initial-preflight' });
  assert.ok(report(cycle, draft).issues.some(row => row.code === 'TRANSITION_OPERATION_GRAPH_NOT_DAG'));
  const dangling = structuredClone(spec);
  dangling.operationGraph.edges[0].toNodeId = 'missing-node';
  assert.ok(report(dangling, draft).issues.some(row => row.code === 'TRANSITION_OPERATION_GRAPH_NOT_DAG'));
  const duplicate = structuredClone(spec);
  duplicate.operationGraph.edges.push(structuredClone(duplicate.operationGraph.edges[0]));
  assert.ok(report(duplicate, draft).issues.some(row => row.code === 'TRANSITION_OPERATION_GRAPH_NOT_DAG'));
  const missingPlanPath = structuredClone(spec);
  missingPlanPath.operationGraph.edges = missingPlanPath.operationGraph.edges.filter(edge =>
    !(edge.fromNodeId === 'hire.initial-preflight' && edge.toNodeId === 'hire.transaction-preflight'));
  assert.ok(report(missingPlanPath, draft).issues.some(row => row.code === 'TRANSITION_PLAN_DEPENDENCY_NOT_PRESERVED'));
}

// 8. DomainEventJournal records are correlation-only, never authoritative business-state readbacks.
{
  const { spec, ...draft } = fixture();
  const invalid = structuredClone(spec);
  invalid.readbackRequirements.find(row => row.source === 'DOMAIN_EVENT_JOURNAL').strength = 'AUTHORITATIVE_FINAL';
  const result = report(invalid, draft);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(row => row.code === 'TRANSITION_JOURNAL_CANNOT_PROVE_DOMAIN_STATE'));
}

// 9. Each expected fact must have a post-commit authoritative readback requirement.
{
  const { spec, ...draft } = fixture();
  const missingFinal = structuredClone(spec);
  missingFinal.readbackRequirements = missingFinal.readbackRequirements.filter(row => row.readbackId !== 'hire.readback.profession.final');
  assert.ok(report(missingFinal, draft).issues.some(row => row.code === 'TRANSITION_POSTCONDITION_FINAL_READBACK_MISSING'));
  const unmapped = structuredClone(spec);
  unmapped.postconditions = unmapped.postconditions.filter(row => row.sourcePredicateRefId !== 'hire.result.faction-member');
  assert.ok(report(unmapped, draft).issues.some(row => row.code === 'TRANSITION_GOAL_RESULT_FACT_UNMAPPED'));
}

// 10. Constraint polarity and all GoalContract permission requirements are enforced.
{
  const { spec, ...draft } = fixture();
  const wrongPolarity = structuredClone(spec);
  wrongPolarity.forbiddenOutcomes[0].expectedVerdict = 'TRUE';
  assert.ok(report(wrongPolarity, draft).issues.some(row => row.code === 'TRANSITION_FORBIDDEN_OUTCOME_POLARITY_INVALID'));
  const goalWithPermission = structuredClone(draft.goalContract);
  goalWithPermission.conditions.permissionRequirements.push({
    predicateRefId: 'hire.explicit.permission', permission: 'profession.hire',
    actorRef: { kind: 'character', id: 'char_hire_001' }, scope: 'faction_hire_001/opening_hire_001',
  });
  const taskBoundToGoal = structuredClone(draft.task);
  assert.ok(validateTransitionSpecification(spec, { goalContract: goalWithPermission, eventTask: taskBoundToGoal }).issues
    .some(row => row.code === 'TRANSITION_GOAL_PERMISSION_UNMAPPED'));
  const wrongPayrollAmount = structuredClone(spec);
  wrongPayrollAmount.resourceRequirements[0].declaredMinimumAmount += 1;
  assert.ok(report(wrongPayrollAmount, draft).issues.some(row => row.code === 'TRANSITION_RESOURCE_GOAL_BINDING_MISMATCH'));
}

// 11. Profession hire only checks one-month payroll affordability; it does not debit or reserve money.
{
  const { spec } = fixture();
  assert.equal(spec.resourceRequirements.length, 1);
  assert.equal(spec.resourceRequirements[0].mode, 'AFFORDABILITY_CHECK');
  assert.equal(spec.resourceCosts.length, 0);
  assert.equal(spec.resourceRequirements[0].resourceType, 'currency');
  assert.equal(spec.resourceRequirements[0].unit, 'game-currency');
  assert.equal(spec.permissionRequirements.length, 0);
  assert.equal(spec.authorizationAssessment.status, 'NOT_ESTABLISHED');
  assert.equal(spec.authorizationAssessment.permitGateRequiredBeforeAdapterExecution, true);
}

// 12. Identity and version declarations expose current granularity limitations.
{
  const { spec } = fixture();
  const character = spec.structureIdentityRefs.find(row => row.structureType === 'Character');
  const faction = spec.structureIdentityRefs.find(row => row.structureType === 'Faction');
  const opening = spec.structureIdentityRefs.find(row => row.structureType === 'FactionJobOpening');
  assert.equal(character.versionAnchor, 'CHARACTER_ENTITY_VERSION');
  assert.equal(character.versionStatus, 'IMPLEMENTED');
  assert.equal(faction.versionAnchor, 'GLOBAL_WORLD_VERSION');
  assert.equal(faction.versionStatus, 'PARTIALLY_IMPLEMENTED');
  assert.equal(opening.versionAnchor, 'GLOBAL_WORLD_VERSION');
  assert.equal(opening.versionStatus, 'PARTIALLY_IMPLEMENTED');
}

// 13. Transition outcome state changes are conservative and terminal states cannot be mutated.
{
  assert.equal(canTransitionOutcome(null, 'CANDIDATE'), true);
  assert.equal(canTransitionOutcome('NEW', 'APPLIED'), false);
  assert.equal(canTransitionOutcome('CANDIDATE', 'APPLIED'), true);
  assert.equal(canTransitionOutcome('CANDIDATE', 'ROLLED_BACK'), false);
  assert.equal(canTransitionOutcome('APPLIED', 'VERIFIED_COMMITTED'), true);
  assert.equal(canTransitionOutcome('APPLIED', 'OUTCOME_UNKNOWN'), true);
  assert.equal(canTransitionOutcome('OUTCOME_UNKNOWN', 'VERIFIED_COMMITTED'), true);
  assert.equal(canTransitionOutcome('COMPENSATION_REQUIRED', 'ROLLED_BACK'), true);
  assert.equal(canTransitionOutcome('VERIFIED_COMMITTED', 'ROLLED_BACK'), false);
  assert.equal(canTransitionOutcome('REJECTED', 'CANDIDATE'), false);
  assert.equal(canTransitionOutcome('not-a-state', 'APPLIED'), false);
}

// 14. Runtime input validation rejects getters, cyclic data, unknown root fields and forged readiness.
{
  const { spec, ...draft } = fixture();
  const getter = structuredClone(spec);
  Object.defineProperty(getter, 'unexpected', { enumerable: true, get() { throw new Error('getter should not run'); } });
  assert.equal(report(getter, draft).valid, false);
  const cyclic = structuredClone(spec); cyclic.self = cyclic;
  assert.ok(report(cyclic, draft).issues.some(row => row.code === 'TRANSITION_SPEC_NOT_PLAIN_JSON'));
  const unknown = structuredClone(spec); unknown.injected = true;
  assert.ok(report(unknown, draft).issues.some(row => row.code === 'TRANSITION_SPEC_ROOT_SCHEMA_INVALID'));
  const forged = structuredClone(spec); forged.readiness.executable = true;
  assert.ok(report(forged, draft).issues.some(row => row.code === 'TRANSITION_READINESS_INVALID'));
  const readyForged = structuredClone(spec); readyForged.readiness.status = 'ADAPTER_READY';
  assert.ok(report(readyForged, draft).issues.some(row => row.code === 'TRANSITION_READINESS_INVALID'));
  const nullNode = structuredClone(spec); nullNode.operationGraph.nodes.push(null);
  assert.doesNotThrow(() => report(nullNode, draft));
  const nullEdge = structuredClone(spec); nullEdge.operationGraph.edges.push(null);
  assert.doesNotThrow(() => report(nullEdge, draft));
  const contextGetter = {};
  Object.defineProperty(contextGetter, 'goalContract', { enumerable: true, get() { throw new Error('context getter should not run'); } });
  contextGetter.eventTask = draft.task;
  assert.equal(validateTransitionSpecification(spec, contextGetter).valid, false);
  assert.equal(validateTransitionSpecification(spec, null).valid, false);
  assert.equal(validateTransitionSpecification(spec, []).valid, false);
  const malformedGraph = structuredClone(spec);
  malformedGraph.operationGraph.nodes = 'not-an-array';
  assert.doesNotThrow(() => report(malformedGraph, draft));
}

// 15. Example evidence is explicitly read-only and accurately documents gaps.
{
  assert.equal(PROFESSION_HIRE_TRANSITION_MAPPING_EVIDENCE.productionIntegration, 'NONE');
  assert.equal(PROFESSION_HIRE_TRANSITION_MAPPING_EVIDENCE.gameCommandExecuted, false);
  assert.equal(PROFESSION_HIRE_TRANSITION_MAPPING_EVIDENCE.storeReads, false);
  assert.equal(PROFESSION_HIRE_TRANSITION_MAPPING_EVIDENCE.storeWrites, false);
  assert.equal(PROFESSION_HIRE_TRANSITION_MAPPING_EVIDENCE.resourceReservedOrDebited, false);
  assert.equal(PROFESSION_HIRE_TRANSITION_MAPPING_EVIDENCE.currentCodeEvidence.postCommitProfessionReadback, 'NOT_ESTABLISHED');
  assert.equal(PROFESSION_HIRE_TRANSITION_MAPPING_EVIDENCE.currentCodeEvidence.explicitProfessionHirePermissionOrPermit, 'NOT_ESTABLISHED');
}

// 16. Every structure identity is bound to a Goal target and all declared output types map to outputs.
{
  const { spec, ...draft } = fixture();
  const unboundIdentity = structuredClone(spec);
  unboundIdentity.structureIdentityRefs[0].targetRef.id = 'char_not_in_goal';
  assert.ok(report(unboundIdentity, draft).issues.some(row => row.code === 'TRANSITION_IDENTITY_TARGET_NOT_BOUND_TO_GOAL'));
  const missingOutput = structuredClone(spec);
  missingOutput.outputStructures = missingOutput.outputStructures.filter(row => row.structureType !== 'Faction.enrollments');
  assert.ok(report(missingOutput, draft).issues.some(row => row.code === 'TRANSITION_OUTPUT_TYPE_UNMAPPED'));
  const missingInputType = structuredClone(spec);
  missingInputType.inputStructureTypes = missingInputType.inputStructureTypes.filter(row => row !== 'CharacterSkill');
  assert.ok(report(missingInputType, draft).issues.some(row => row.code === 'TRANSITION_INPUT_IDENTITY_TYPE_UNDECLARED'));
}

// 17. Readback requirements are bound to graph nodes and must respect commit ordering.
{
  const { spec, ...draft } = fixture();
  const noReadbackPredicate = structuredClone(spec);
  noReadbackPredicate.operationGraph.nodes.find(node => node.nodeId === 'hire.postcommit-readback').predicateRefs = ['hire.result.profession-active'];
  assert.ok(report(noReadbackPredicate, draft).issues.some(row => row.code === 'TRANSITION_READBACK_REQUIREMENT_NODE_UNMAPPED'));
  const preCommitFinalReadback = structuredClone(spec);
  preCommitFinalReadback.operationGraph.nodes.find(node => node.nodeId === 'hire.postcommit-readback').readbackStage = 'PRE_COMMIT';
  assert.ok(report(preCommitFinalReadback, draft).issues.some(row => row.code === 'TRANSITION_READBACK_REQUIREMENT_NODE_UNMAPPED'));
  const commitBypass = structuredClone(spec);
  commitBypass.operationGraph.edges = commitBypass.operationGraph.edges.filter(edge =>
    !(edge.fromNodeId === 'hire.primary-command-record' && edge.toNodeId === 'hire.transaction-commit'));
  assert.ok(report(commitBypass, draft).issues.some(row => row.code === 'TRANSITION_WRITE_NOT_BEFORE_COMMIT'));
  const readbackBeforeCommit = structuredClone(spec);
  readbackBeforeCommit.operationGraph.edges = readbackBeforeCommit.operationGraph.edges.filter(edge =>
    !(edge.fromNodeId === 'hire.transaction-commit' && edge.toNodeId === 'hire.postcommit-readback'));
  readbackBeforeCommit.operationGraph.edges.push({ fromNodeId: 'hire.postcommit-readback', toNodeId: 'hire.transaction-commit' });
  assert.ok(report(readbackBeforeCommit, draft).issues.some(row => row.code === 'TRANSITION_POST_COMMIT_READBACK_BEFORE_COMMIT'));
}

// 18. Source guards ensure the TransitionSpec domain remains pure and cannot bypass game boundaries.
{
  const domainSource = fs.readFileSync(path.join(root, 'domain/transitionSpecification.ts'), 'utf8');
  const exampleSource = fs.readFileSync(path.join(root, 'domain/transitionSpecificationExamples.ts'), 'utf8');
  for (const source of [domainSource, exampleSource]) {
    assert.doesNotMatch(source, /from ['"].*(?:stores\/|services\/professionalService|components\/)/);
    assert.doesNotMatch(source, /\.hireCharacterToFaction\s*\(/);
    assert.doesNotMatch(source, /fetch\s*\(|localStorage|indexedDB/);
  }
  assert.match(domainSource, /executable:\s*false/);
  assert.match(exampleSource, /productionIntegration:\s*'NONE'/);
}

console.log('V299 Transition Specification tests passed.');
