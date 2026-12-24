import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { SkillType } = require('../.test-build/types.js');
const { createProfessionHireEventTaskDraft } = require('../.test-build/domain/eventTaskExamples.js');
const { createProfessionHireTransitionSpecification } = require('../.test-build/domain/transitionSpecificationExamples.js');
const {
  captureProfessionHireAdapterShadow,
  evaluateProfessionHireShadow,
  verifyProfessionHireReadbackArtifact,
} = require('../.test-build/domain/lcse/professionHireShadow.js');
const { fingerprintLcseJson } = require('../.test-build/domain/lcseRuntime.js');

const request = {
  operationType: 'profession.hire', idempotencyKey: 'shadow-hire-001',
  principalId: 'player-main', activePrincipalId: 'player-main', principalKind: 'PLAYER',
  actorId: 'char-hire-001', requestedAt: 100,
  input: {
    contractId: 'contract-hire-001', characterId: 'char-hire-001', factionId: 'faction-hire-001',
    skillId: 'skill-hire-001', positionName: '财务分析师', description: '负责财务分析与投资风控',
    annualSalary: 12000, tier: 2, jobOpeningId: 'opening-hire-001',
    requiredSkillCategory: 'life_profession', requiredSkillSubCategory: '金融投资',
  },
};

const draft = createProfessionHireEventTaskDraft({
  goalId: 'goal:contract-hire-001', eventId: 'event:profession.hire:contract-hire-001',
  contractId: 'contract-hire-001', characterId: 'char-hire-001', factionId: 'faction-hire-001',
  jobOpeningId: 'opening-hire-001', skillId: 'skill-hire-001', positionName: request.input.positionName,
  description: request.input.description, annualSalary: request.input.annualSalary, positionTier: 2,
  requiredSkillCategory: 'life_profession', requiredSkillSubCategory: '金融投资',
  oneMonthPayrollCommitment: 1000, createdAtWorldTime: 100, actorRef: request.actorId,
});
draft.goalContract.status = 'validated';
const transitionSpecification = createProfessionHireTransitionSpecification(draft.goalContract, draft.task);
assert.equal(draft.goalContract.goalVersion, 2, 'PRE-07 employment/membership separation is a versioned contract change');
assert.deepEqual(draft.goalContract.result.expectedFacts.map(row => row.id), [
  'hire.result.profession-active',
  'hire.result.membership-unchanged',
  'hire.result.enrollment-unchanged',
  'hire.result.opening-capacity-decremented',
]);
assert.equal(transitionSpecification.transitionVersion, 2);
assert.deepEqual(transitionSpecification.outputStructureTypes, [
  'Character.Profession',
  'FactionJobOpening.openingsRemaining',
], 'hiring only creates a Profession contract and consumes an opening; it does not create a membership or enrollment projection');
assert.ok(transitionSpecification.readbackRequirements.some(row =>
  row.readbackId === 'hire.readback.membership-unchanged.final' && row.stage === 'POST_COMMIT'));
assert.ok(transitionSpecification.readbackRequirements.some(row =>
  row.readbackId === 'hire.readback.enrollment-unchanged.final' && row.stage === 'POST_COMMIT'));

const skill = {
  id: 'skill-hire-001', name: '金融投资', type: SkillType.LIFE, tier: 2,
  category: 'life_profession', subCategory: '金融投资',
};
const opening = {
  id: 'opening-hire-001', title: request.input.positionName, description: request.input.description,
  requiredSkillCategory: 'life_profession', requiredSkillSubCategory: '金融投资',
  minimumSkillTier: 1, positionTier: 2, annualSalary: 12000, openingsRemaining: 1, active: true,
  source: 'manual', department: '财务部', businessDomain: '财务分析',
};
const source = {
  schemaVersion: 1, worldVersion: 12, worldTime: 100,
  currentProtagonistCharacterId: 'char-hire-001',
  characterMatchCount: 1, factionMatchCount: 1, openingMatchCount: 1, skillMatchCount: 1,
  character: {
    characterId: 'char-hire-001', lifeStatus: 'alive', entityVersion: 5, cultivationTier: null,
    professions: [], skillIds: ['skill-hire-001'],
  },
  skill,
  faction: {
    id: 'faction-hire-001', tier: 3, employerBalance: 10000,
    memberCharacterIds: [], enrollmentCharacterIds: [], jobOpenings: [opening],
  },
  opening,
  payrollCharacters: [{ characterId: 'char-hire-001', professions: [] }],
};

const snapshot = {
  schemaVersion: 1, snapshotId: 'snapshot:profession.hire:contract-hire-001:12:5',
  canonicalizerId: 'game-lcse.canonical-structure-snapshot', canonicalizerVersion: '1.0.0',
  capturedAt: 101, worldTime: 100, worldVersion: 12,
  completeness: 'CLOSED_FOR_OPERATION_SCOPE', missingStructureRefs: [], limitations: ['local hire scope only'],
  structures: [
    { structureId: 'char-hire-001', structureType: 'character', schemaVersion: 1, lifecycleStatus: 'active', entityVersion: 5, versionScope: 'ENTITY', owner: 'game', sourceRef: 'character-store:char-hire-001', payload: { characterId: 'char-hire-001', lifeStatus: 'alive', professionIds: [], skillIds: ['skill-hire-001'] } },
    { structureId: 'principal:player-main', structureType: 'player-principal', schemaVersion: 1, lifecycleStatus: 'active', entityVersion: null, versionScope: 'NONE', owner: 'game', sourceRef: 'player-session:player-main', payload: { principalId: 'player-main', activePrincipalId: 'player-main', principalKind: 'PLAYER', actorId: 'char-hire-001', currentProtagonistCharacterId: 'char-hire-001' } },
    { structureId: 'skill-hire-001', structureType: 'ability', schemaVersion: 1, lifecycleStatus: 'active', entityVersion: 5, versionScope: 'ENTITY', owner: 'game', sourceRef: 'character-store:char-hire-001:skills', payload: { skillId: 'skill-hire-001', category: 'life_profession', subCategory: '金融投资', tier: 2, type: SkillType.LIFE } },
    { structureId: 'faction-hire-001', structureType: 'faction', schemaVersion: 1, lifecycleStatus: 'active', entityVersion: null, versionScope: 'WORLD', owner: 'game', sourceRef: 'world-store:faction:faction-hire-001', payload: { factionId: 'faction-hire-001', tier: 3, currency: 10000, memberCharacterIds: [], enrollmentCharacterIds: [] } },
    { structureId: 'opening-hire-001', structureType: 'job-opening', schemaVersion: 1, lifecycleStatus: 'active', entityVersion: null, versionScope: 'WORLD', owner: 'game', sourceRef: 'world-store:job-opening:faction-hire-001:opening-hire-001', payload: structuredClone(opening) },
  ],
};

const primitive = {
  'hire.employee.exists': ['TRUE', 'TRUE'],
  'hire.employee.alive': ['TRUE', 'TRUE'],
  'hire.contract.id.available': ['TRUE', 'TRUE'],
  'hire.skill.qualified': ['TRUE', 'TRUE'],
  'hire.faction.exists': ['TRUE', 'TRUE'],
  'hire.faction.tier.supports.position': ['TRUE', 'TRUE'],
  'hire.opening.matches.contract': ['TRUE', 'TRUE'],
  'hire.employer.one-month-payroll.covered': ['TRUE', 'TRUE'],
  'hire.world.version.current': ['TRUE', 'TRUE'],
  'hire.character.entity-version.current': ['TRUE', 'TRUE'],
  'hire.employee.deceased-at-commit': ['FALSE', 'FALSE'],
  'hire.opening.overbooked': ['FALSE', 'FALSE'],
  'hire.payroll.underfunded': ['FALSE', 'FALSE'],
  'hire.actor.current-principal': ['TRUE', 'TRUE'],
};
const identity = ['hire.pid.character', 'hire.pid.faction', 'hire.pid.opening', 'hire.pid.skill', 'hire.pid.contract'];
const execution = ['hire.pexec.employee.alive', 'hire.pexec.skill.qualification', 'hire.pexec.faction.tier', 'hire.pexec.opening.capacity', 'hire.pexec.payroll.coverage', 'hire.pexec.schedule.valid', 'hire.pexec.contract.unique'];
const forbidden = [
  ['transition.forbidden.hire.employee.deceased-at-commit', 'FALSE'],
  ['transition.forbidden.hire.opening.overbooked', 'FALSE'],
  ['transition.forbidden.hire.payroll.underfunded', 'FALSE'],
];
const rules = [];
for (const [ref, [expected, observed]] of Object.entries(primitive)) rules.push({ ruleId: `rule:${ref}`, predicateRefId: ref, expectedVerdict: expected, observedVerdict: observed, layer: 2, evidenceRefs: [`evidence:${ref}`], deterministic: true });
for (const ref of identity) rules.push({ ruleId: `rule:${ref}`, predicateRefId: ref, expectedVerdict: 'TRUE', observedVerdict: 'TRUE', layer: 3, evidenceRefs: [`evidence:${ref}`], deterministic: true });
for (const ref of execution) rules.push({ ruleId: `rule:${ref}`, predicateRefId: ref, expectedVerdict: 'TRUE', observedVerdict: 'TRUE', layer: 2, evidenceRefs: [`evidence:${ref}`], deterministic: true });
for (const [ref, observed] of forbidden) rules.push({ ruleId: `rule:${ref}`, predicateRefId: ref, expectedVerdict: 'FALSE', observedVerdict: observed, layer: 0, evidenceRefs: [`evidence:${ref}`], deterministic: true });
const ruleProtocol = {
  schemaVersion: 1, protocolId: 'rule-protocol:hire-shadow', protocolVersion: '1.0.0',
  goalId: draft.goalContract.goalId, goalVersion: draft.goalContract.goalVersion,
  eventId: draft.task.eventId, transitionId: transitionSpecification.transitionId, snapshotId: snapshot.snapshotId,
  rules, overallVerdict: 'TRUE', unresolvedRuleIds: [], conflictRuleIds: [],
};
const prepared = {
  goalContract: draft.goalContract, eventTask: draft.task, transitionSpecification, snapshot, ruleProtocol,
  evidenceGraph: {
    schemaVersion: 1, graphId: 'evidence:hire', goalId: draft.goalContract.goalId, goalVersion: draft.goalContract.goalVersion,
    eventId: draft.task.eventId, snapshotId: snapshot.snapshotId,
    nodes: rules.map(rule => ({ evidenceId: `evidence:${rule.predicateRefId}`, predicateRefId: rule.predicateRefId,
      sourceKind: rule.predicateRefId.startsWith('hire.pid.') ? 'AUTHORITATIVE_STORE' : 'RULE_EVALUATOR',
      sourceRef: `test:${rule.predicateRefId}`, sourceVersion: 'world:12;character:5', scope: `profession.hire:contract-hire-001:${rule.predicateRefId}`,
      observedAt: 101, owner: 'game', trust: rule.predicateRefId.startsWith('hire.pid.') ? 'AUTHORITATIVE' : 'DETERMINISTIC_DERIVED',
      verdict: rule.observedVerdict, resolvesPredicate: true })),
    edges: rules.map(rule => ({ evidenceId: `evidence:${rule.predicateRefId}`, predicateRefId: rule.predicateRefId })),
    closureVerdict: 'TRUE', unresolvedPredicateRefs: [], conflictingPredicateRefs: [],
  },
  sirProgram: { schemaVersion: 1, sirVersion: '1.0', programId: 'sir:hire', goalId: draft.goalContract.goalId, goalVersion: draft.goalContract.goalVersion, eventId: draft.task.eventId, eventVersion: draft.task.eventVersion, transitionId: transitionSpecification.transitionId, transitionVersion: transitionSpecification.transitionVersion, sourceSnapshotId: snapshot.snapshotId, sourceWorldVersion: snapshot.worldVersion, operationType: 'profession.hire', riskLevel: 'MEDIUM', executionMode: 'ATOMIC', operations: [], dependencyEdges: [], expectedPredicateRefs: [], requiredEvidenceIds: [] }, authorization: { policyVerdict: 'TRUE', snapshotId: snapshot.snapshotId, worldVersion: snapshot.worldVersion, operationType: 'profession.hire' },
};
const contracts = {
  goalContract: draft.goalContract, eventTask: draft.task, eventTaskHistory: [], eventTaskRegistry: [draft.task], transitionSpecification,
};
let sourceCalls = 0;
let executeCalls = 0;
let readbackCalls = 0;
const callOrder = [];
const adapter = {
  adapterVersion: 'profession.hire.shadow-test.v1',
  createContracts: async () => { callOrder.push('createContracts'); return contracts; },
  prepare: async () => { callOrder.push('prepare'); return prepared; },
  independentCheck: async () => { callOrder.push('independentCheck'); return { checkerRef: 'second-read-test', checkedAt: 102, snapshotId: snapshot.snapshotId, worldVersion: 12, verdict: 'TRUE', independentlyReRead: true, checkedPredicateRefs: rules.map(row => row.predicateRefId), evidenceRefs: [], limitations: ['test fixture'] }; },
  execute: async () => { executeCalls += 1; throw new Error('SHOULD_NOT_EXECUTE'); },
  readback: async () => { readbackCalls += 1; throw new Error('SHOULD_NOT_READBACK'); },
};
const sourceProvider = () => { sourceCalls += 1; return structuredClone(source); };

const capture = await captureProfessionHireAdapterShadow(request, adapter, sourceProvider);
assert.deepEqual(callOrder, ['createContracts', 'prepare', 'independentCheck']);
assert.equal(sourceCalls, 4, 'source is re-captured after contracts, prepare and independent-check stages');
assert.equal(executeCalls, 0);
assert.equal(readbackCalls, 0);
assert.equal(capture.executionInvocations, 0);
assert.equal(capture.mutationInvocations, 0);
assert.equal(Object.isFrozen(capture), true);
assert.equal(Object.isFrozen(capture.source.character.professions), true);

const evaluation = evaluateProfessionHireShadow(capture);
assert.equal(evaluation.differential.status, 'MATCH', evaluation.blockers.join('|'));
assert.equal(evaluation.evidenceGraphCheck.status, 'PASS');
assert.equal(evaluation.evidenceGraphCheck.verdict, 'TRUE');
assert.equal(evaluation.preCommitVerdict, 'TRUE');
assert.equal(evaluation.fullTransitionVerdict, 'UNKNOWN', 'P_TASK/postconditions remain unknown until authoritative committed readback');
assert.equal(evaluation.differential.divergences.length, 0);
assert.equal(evaluation.transitionCoverage.complete, true);
assert.equal(evaluation.transitionCoverage.unmapped.length, 0);
assert.equal(evaluation.transitionCoverage.deferredUntilCommitReadback, 9, 'five P_TASK and four POSTCONDITIONs stay deferred');
assert.equal(evaluation.writePromotionAllowed, false);
assert.ok(evaluation.blockers.includes('POST_COMMIT_TASK_AND_READBACK_REQUIREMENTS_DEFERRED'));
const edgeMismatchCapture = structuredClone(capture);
edgeMismatchCapture.prepared.evidenceGraph.edges.pop();
const { captureFingerprint: edgeIgnoredHash, ...edgeMismatchBody } = edgeMismatchCapture;
edgeMismatchCapture.captureFingerprint = fingerprintLcseJson(edgeMismatchBody);
const edgeMismatchEval = evaluateProfessionHireShadow(edgeMismatchCapture);
assert.equal(edgeMismatchEval.evidenceGraphCheck.status, 'BLOCKED');
assert.ok(edgeMismatchEval.evidenceGraphCheck.issues.includes('EVIDENCE_GRAPH_EDGE_NODE_CROSSWALK_MISMATCH'));
const negative = evaluation.predicateObservations.find(row => row.predicateId === 'transition.forbidden.hire.employee.deceased-at-commit');
assert.equal(negative.group, 'FORBIDDEN_OUTCOME');
assert.equal(negative.polarity, 'FORBIDDEN_OUTCOME_PRESENT');
assert.equal(negative.expectedVerdict, 'FALSE');
assert.equal(negative.observedVerdict, 'FALSE');
assert.equal(verifyProfessionHireReadbackArtifact(capture).status, 'NOT_PERFORMED');
assert.equal(verifyProfessionHireReadbackArtifact(capture, { origin: 'GENERATED_TEST_FIXTURE', artifactRef: 'fake' }).status, 'REJECTED');
const callerClaimedReadback = verifyProfessionHireReadbackArtifact(capture, {
  origin: 'EXISTING_RUNTIME_CAPTURE', artifactRef: 'self-asserted-reference',
  receipt: { receiptId: 'caller-receipt', operationType: 'profession.hire', commandId: 'caller-command', commandEventId: 'caller-event', transactionId: 'caller-tx', status: 'COMMITTED', worldVersionBefore: 12, worldVersionAfter: 13, occurredAt: 103, idempotentReplay: false, source: 'GAME_DOMAIN_EXECUTOR' },
  report: { reportId: 'caller-report', operationType: 'profession.hire', goalId: draft.goalContract.goalId, goalVersion: draft.goalContract.goalVersion, eventId: draft.task.eventId, snapshotId: snapshot.snapshotId, receiptId: 'caller-receipt', commandEventId: 'caller-event', transactionId: 'caller-tx', readAt: 104, worldVersion: 13, observations: [], verdict: 'UNKNOWN', unresolvedPredicateRefs: [], contradictoryPredicateRefs: [] },
});
assert.notEqual(callerClaimedReadback.status, 'VERIFIED', 'caller-declared origin must not authenticate a readback artifact');

// Unknown life status must not be silently converted into a positive alive assertion.
const unknownSource = structuredClone(source);
unknownSource.character.lifeStatus = null;
const unknownCapture = { ...capture, source: unknownSource, sourceFingerprint: fingerprintLcseJson(unknownSource) };
const unknownEval = evaluateProfessionHireShadow(unknownCapture);
assert.equal(unknownEval.predicateObservations.find(row => row.predicateId === 'transition.pre.hire.employee.alive').observedVerdict, 'UNKNOWN');
assert.equal(unknownEval.differential.status, 'DIVERGED');
assert.ok(unknownEval.blockers.some(row => row.includes('DIFFERENTIAL_DIVERGENCE:hire.employee.alive')));

// Missing cultivation tier for a cultivation-dependent ability remains UNKNOWN, not FALSE.
const unknownCultivationCapture = structuredClone(capture);
unknownCultivationCapture.source.character.cultivationTier = null;
unknownCultivationCapture.source.skill.category = 'cultivation_profession';
unknownCultivationCapture.source.skill.type = SkillType.CULTIVATION;
unknownCultivationCapture.source.skill.subCategory = '药剂研发';
unknownCultivationCapture.request.input.requiredSkillCategory = 'cultivation_profession';
unknownCultivationCapture.request.input.requiredSkillSubCategory = '药剂研发';
unknownCultivationCapture.source.opening.requiredSkillCategory = 'cultivation_profession';
unknownCultivationCapture.source.opening.requiredSkillSubCategory = '药剂研发';
unknownCultivationCapture.prepared.snapshot.structures.find(row => row.structureId === 'skill-hire-001').payload.category = 'cultivation_profession';
unknownCultivationCapture.prepared.snapshot.structures.find(row => row.structureId === 'skill-hire-001').payload.subCategory = '药剂研发';
unknownCultivationCapture.prepared.snapshot.structures.find(row => row.structureId === 'skill-hire-001').payload.type = SkillType.CULTIVATION;
unknownCultivationCapture.prepared.snapshot.structures.find(row => row.structureId === 'opening-hire-001').payload.requiredSkillCategory = 'cultivation_profession';
unknownCultivationCapture.prepared.snapshot.structures.find(row => row.structureId === 'opening-hire-001').payload.requiredSkillSubCategory = '药剂研发';
unknownCultivationCapture.sourceFingerprint = fingerprintLcseJson(unknownCultivationCapture.source);
const { captureFingerprint: unknownCultIgnoredHash, ...unknownCultBody } = unknownCultivationCapture;
unknownCultivationCapture.captureFingerprint = fingerprintLcseJson(unknownCultBody);
const unknownCultivationEval = evaluateProfessionHireShadow(unknownCultivationCapture);
assert.equal(unknownCultivationEval.predicateObservations.find(row => row.predicateId === 'hire.pexec.skill.qualification')?.observedVerdict, 'UNKNOWN');

// An unaffordable payroll must be identified by recomputing the exact gross-month commitment,
// without deducting or reserving funds.
const underfundedCapture = structuredClone(capture);
underfundedCapture.source.faction.employerBalance = 500;
underfundedCapture.prepared.snapshot.structures.find(row => row.structureId === 'faction-hire-001').payload.currency = 500;
underfundedCapture.sourceFingerprint = fingerprintLcseJson(underfundedCapture.source);
const { captureFingerprint: ignoredHash, ...underfundedBody } = underfundedCapture;
underfundedCapture.captureFingerprint = fingerprintLcseJson(underfundedBody);
const underfundedEval = evaluateProfessionHireShadow(underfundedCapture);
assert.equal(underfundedEval.predicateObservations.find(row => row.predicateId === 'hire.pexec.payroll.coverage')?.observedVerdict, 'FALSE');
assert.equal(underfundedEval.predicateObservations.find(row => row.predicateId === 'transition.forbidden.hire.payroll.underfunded')?.observedVerdict, 'TRUE');
assert.equal(underfundedEval.preCommitVerdict, 'FALSE');

// Invalid or missing payroll history is unresolved, never re-labelled as proof of underfunding.
const invalidPayrollCapture = structuredClone(capture);
invalidPayrollCapture.source.payrollCharacters[0].professions = [{ id: 'bad-payroll', employerFactionId: 'faction-hire-001', annualSalary: -1, contractStatus: 'active' }];
invalidPayrollCapture.sourceFingerprint = fingerprintLcseJson(invalidPayrollCapture.source);
const { captureFingerprint: ignoredPayrollHash, ...invalidPayrollBody } = invalidPayrollCapture;
invalidPayrollCapture.captureFingerprint = fingerprintLcseJson(invalidPayrollBody);
const invalidPayrollEval = evaluateProfessionHireShadow(invalidPayrollCapture);
assert.equal(invalidPayrollEval.predicateObservations.find(row => row.predicateId === 'hire.pexec.payroll.coverage')?.observedVerdict, 'UNKNOWN');
assert.equal(invalidPayrollEval.predicateObservations.find(row => row.predicateId === 'transition.forbidden.hire.payroll.underfunded')?.observedVerdict, 'UNKNOWN');
assert.ok(invalidPayrollEval.blockers.includes('PAYROLL_COMMITMENT_RECALCULATION_FAILED'));

// Optional schedule semantics mirror the service: absent is allowed; malformed blocks are false.
const invalidScheduleCapture = structuredClone(capture);
invalidScheduleCapture.request.input.schedule = { blocks: [{ daysOfWeek: [7], startHour: 8, endHour: 17, activity: '财务工作' }] };
const { captureFingerprint: ignoredScheduleHash, ...invalidScheduleBody } = invalidScheduleCapture;
invalidScheduleCapture.captureFingerprint = fingerprintLcseJson(invalidScheduleBody);
const invalidScheduleEval = evaluateProfessionHireShadow(invalidScheduleCapture);
assert.equal(invalidScheduleEval.predicateObservations.find(row => row.predicateId === 'hire.pexec.schedule.valid')?.observedVerdict, 'FALSE');
assert.ok(invalidScheduleEval.blockers.some(row => row.includes('DIFFERENTIAL_DIVERGENCE:hire.pexec.schedule.valid')));

// A prepared version not matching the frozen store projection is rejected before a capture exists.
await assert.rejects(
  captureProfessionHireAdapterShadow(request, adapter, () => structuredClone(source).worldVersion === 12
    ? { ...structuredClone(source), character: { ...structuredClone(source.character), entityVersion: 6 } }
    : structuredClone(source)),
  /PREPARED_SNAPSHOT_BINDING_MISMATCH|SOURCE_CHANGED_DURING_/,
);
const mismatchedWorldTimeAdapter = {
  ...adapter,
  prepare: async () => ({ ...prepared, snapshot: { ...snapshot, worldTime: snapshot.worldTime + 1 } }),
};
await assert.rejects(captureProfessionHireAdapterShadow(request, mismatchedWorldTimeAdapter, sourceProvider), /PREPARED_SNAPSHOT_BINDING_MISMATCH/);
for (const driftAtCall of [2, 3, 4]) {
  let stageCall = 0;
  await assert.rejects(captureProfessionHireAdapterShadow(request, adapter, () => {
    stageCall += 1;
    const copy = structuredClone(source);
    if (stageCall === driftAtCall) copy.worldVersion += 1;
    return copy;
  }), /SOURCE_CHANGED_DURING_/);
}

// Contradictory adapter evidence remains a conflict; it is never majority-voted away.
const conflictCapture = structuredClone(capture);
conflictCapture.prepared.ruleProtocol.rules = conflictCapture.prepared.ruleProtocol.rules.map(row =>
  row.predicateRefId === 'hire.employee.alive' ? { ...row, observedVerdict: 'CONFLICT' } : row);
conflictCapture.adapterIndependentCheck.verdict = 'CONFLICT';
const conflictEval = evaluateProfessionHireShadow(conflictCapture);
assert.equal(conflictEval.differential.status, 'DIVERGED');
assert.equal(conflictEval.differential.divergences.find(row => row.predicateRefId === 'hire.employee.alive')?.adapterVerdict, 'CONFLICT');
assert.ok(conflictEval.blockers.includes('ADAPTER_SECOND_READ_NOT_TRUE:CONFLICT'));
const evidenceConflictCapture = structuredClone(capture);
const conflictEvidence = evidenceConflictCapture.prepared.evidenceGraph.nodes.find(row => row.predicateRefId === 'hire.employee.alive');
conflictEvidence.verdict = 'CONFLICT';
evidenceConflictCapture.prepared.evidenceGraph.closureVerdict = 'CONFLICT';
evidenceConflictCapture.prepared.evidenceGraph.conflictingPredicateRefs = ['hire.employee.alive'];
const { captureFingerprint: conflictEvidenceHash, ...conflictEvidenceBody } = evidenceConflictCapture;
evidenceConflictCapture.captureFingerprint = fingerprintLcseJson(conflictEvidenceBody);
const evidenceConflictEval = evaluateProfessionHireShadow(evidenceConflictCapture);
assert.equal(evidenceConflictEval.evidenceGraphCheck.verdict, 'CONFLICT');
assert.equal(evidenceConflictEval.fullTransitionVerdict, 'CONFLICT');
const malformedCapture = structuredClone(capture);
malformedCapture.prepared.evidenceGraph.nodes = null;
const { captureFingerprint: malformedHash, ...malformedBody } = malformedCapture;
malformedCapture.captureFingerprint = fingerprintLcseJson(malformedBody);
const malformedEval = evaluateProfessionHireShadow(malformedCapture);
assert.equal(malformedEval.preCommitVerdict, 'UNKNOWN');
assert.ok(malformedEval.blockers.includes('SHADOW_CAPTURE_MALFORMED_OR_EVALUATION_FAILED'));

// A source change between the bracketing reads invalidates the capture.
let driftCall = 0;
await assert.rejects(
  captureProfessionHireAdapterShadow(request, adapter, () => {
    driftCall += 1;
    return { ...structuredClone(source), worldVersion: driftCall === 1 ? 12 : 13 };
  }),
  /PROFESSION_HIRE_SHADOW_SOURCE_CHANGED_DURING_CONTRACT_CAPTURE/,
);

// Frozen source scope and adapter entrypoint are statically constrained to read-only use.
const runtimeSource = fs.readFileSync(path.join(root, 'domain/lcse/professionHireShadowRuntime.ts'), 'utf8');
assert.match(runtimeSource, /professionHireLcseAdapter/);
assert.match(runtimeSource, /function professionHireReadOnlyAdapterPort\(\)/);
assert.match(runtimeSource, /createContracts: request => adapter\.createContracts\(request\)/);
assert.match(runtimeSource, /prepare: \(request, contracts\) => adapter\.prepare\(request, contracts\)/);
assert.match(runtimeSource, /independentCheck: \(prepared, request\) => adapter\.independentCheck\(prepared, request\)/);
assert.match(runtimeSource, /captureProfessionHireAdapterShadow\(request, professionHireReadOnlyAdapterPort\(\), captureProfessionHireFrozenStoreSource\)/);
assert.match(runtimeSource, /runProfessionHireShadow\(request, professionHireReadOnlyAdapterPort\(\), captureProfessionHireFrozenStoreSource\)/);
assert.doesNotMatch(runtimeSource, /professionHireLcseAdapter\.(execute|readback|recoverOutcome)\s*\(/);
assert.doesNotMatch(runtimeSource, /PermitGate|executeAuthoritativeMutation|hireCharacterToFaction\s*\(/);
const coreSource = fs.readFileSync(path.join(root, 'domain/lcse/professionHireShadow.ts'), 'utf8');
assert.doesNotMatch(coreSource, /professionHireLcseAdapter\.(execute|readback|recoverOutcome)\s*\(/);
assert.doesNotMatch(coreSource, /useCharacterStore|useWorldStore|useGameStore/);
assert.doesNotMatch(coreSource, /status:\s*'VERIFIED'/, 'caller-declared readback origin must never promote a receipt without trusted persisted provenance');
assert.match(coreSource, /READBACK_ARTIFACT_PERSISTED_PROVENANCE_NOT_VERIFIED/);
for (const protectedPath of [
  'components/FactionScreen.tsx', 'services/lcse/professionHireEntry.ts', 'services/professionalService.ts', 'domain/lcse/professionHireAdapter.ts',
]) assert.ok(fs.existsSync(path.join(root, protectedPath)), `protected production path remains: ${protectedPath}`);

console.log('V305 profession hire shadow/evaluator tests passed');
