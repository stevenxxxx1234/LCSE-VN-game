import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { createProfessionHireEventTaskDraft } = require('../.test-build/domain/eventTaskExamples.js');
const { transitionEventTask } = require('../.test-build/domain/eventTask.js');
const { createProfessionHireTransitionSpecification } = require('../.test-build/domain/transitionSpecificationExamples.js');
const { validateTransitionSpecification } = require('../.test-build/domain/transitionSpecification.js');
const { verifyGoalResult } = require('../.test-build/domain/goalContract.js');
const { resolvePersistedLcseRunProvenance } = require('../.test-build/domain/lcse/persistedProvenance.js');
const { createProfessionHireProvenanceBinding } = require('../.test-build/domain/lcse/professionHireProvenance.js');
const { PROFESSION_HIRE_ADAPTER_VERSION } = require('../.test-build/domain/lcse/professionHireAdapterVersion.js');
const { validateLcseOperationRun } = require('../.test-build/domain/lcse/persistence.js');
const { validateDomainEventJournal } = require('../.test-build/domain/domainEvent.js');
const { validateCommittedReadback } = require('../.test-build/domain/lcse/readback.js');
const { validateTurnSnapshotShape } = require('../.test-build/services/turnSnapshotContract.js');
const { readIndexedDbAuthoritativeItems } = require('../.test-build/services/indexedDbProvenanceReader.js');
const { resolvePersistedProvenanceFromRuntimeSources } = require('../.test-build/services/lcse/persistedProvenanceRuntimeCore.js');

const originalIndexedDb = globalThis.indexedDB;
const fakeValues = new Map([['key-present', '{\"persisted\":true}']]);
const fakeTombstones = new Set(['key-deleted']);
const readModes = [];
let databaseClosed = 0;
const fakeDatabase = {
  close() { databaseClosed += 1; },
  transaction(storeName, mode) {
    readModes.push({ storeName, mode });
    const work = [];
    const transaction = {
      objectStore(name) {
        assert.equal(name, 'kv');
        return { get(key) {
          const request = { result: undefined, onsuccess: null, onerror: null };
          work.push(() => { request.result = key.startsWith('__vn_deleted__:')
            ? fakeTombstones.has(key.slice('__vn_deleted__:'.length)) : fakeValues.get(key); request.onsuccess?.(); });
          return request;
        } };
      },
    };
    queueMicrotask(() => { work.forEach(run => run()); queueMicrotask(() => transaction.oncomplete?.()); });
    return transaction;
  },
};
globalThis.indexedDB = { open(name) {
  assert.equal(name, 'vn_simulator_persist_v9');
  const request = { result: fakeDatabase, onsuccess: null, onerror: null, onupgradeneeded: null };
  queueMicrotask(() => request.onsuccess?.());
  return request;
} };
const indexedRead = await readIndexedDbAuthoritativeItems(['key-present', 'key-deleted', 'key-missing']);
assert.deepEqual(indexedRead, {
  'key-present': { status: 'FOUND', value: '{\"persisted\":true}' },
  'key-deleted': { status: 'TOMBSTONED', value: null },
  'key-missing': { status: 'MISSING', value: null },
});
assert.deepEqual(readModes, [{ storeName: 'kv', mode: 'readonly' }], 'all provenance keys must be read in one readonly IndexedDB transaction');
assert.equal(databaseClosed, 1, 'read-only IndexedDB connection must close after the snapshot is read');
const missingDatabaseModes = [];
globalThis.indexedDB = { open() {
  const request = { result: undefined, onsuccess: null, onerror: null, onupgradeneeded: null,
    transaction: { abort() { queueMicrotask(() => request.onerror?.()); } } };
  queueMicrotask(() => request.onupgradeneeded?.());
  return request;
} };
await assert.rejects(() => readIndexedDbAuthoritativeItems(['key-present']), /现有 IndexedDB 不存在|IndexedDB/,
  'read-only provenance must abort rather than create a missing DB');
globalThis.indexedDB = originalIndexedDb;

const input = {
  contractId: 'contract-hire-001', characterId: 'char-hire-001', factionId: 'faction-hire-001',
  skillId: 'skill-hire-001', jobOpeningId: 'opening-hire-001',
  positionName: '财务分析师', description: '负责财务分析与投资风控',
  annualSalary: 12000, tier: 2,
  requiredSkillCategory: 'life_profession', requiredSkillSubCategory: '金融投资',
  schedule: { title: '工作排班', blocks: [{ daysOfWeek: [1, 2, 3], startHour: 9, endHour: 17 }] },
};
const commandId = `profession-hire:${input.contractId}`;
const commandEventId = 'domain-event-hire-001';
const transactionId = 'tx-hire-001';
const receiptId = `receipt:${commandEventId}`;
const eventAt = 1002;
const readAt = 1005;

function buildFixture() {
  const draft = createProfessionHireEventTaskDraft({
    goalId: `goal:${input.contractId}`, eventId: `event:profession.hire:${input.contractId}`,
    contractId: input.contractId, characterId: input.characterId, factionId: input.factionId,
    jobOpeningId: input.jobOpeningId, skillId: input.skillId, positionName: input.positionName,
    description: input.description, annualSalary: input.annualSalary, positionTier: input.tier,
    requiredSkillCategory: input.requiredSkillCategory, requiredSkillSubCategory: input.requiredSkillSubCategory,
    oneMonthPayrollCommitment: 1000, createdAtWorldTime: 100, actorRef: input.characterId,
  });
  draft.goalContract.status = 'validated';
  const transitionSpecification = createProfessionHireTransitionSpecification(draft.goalContract, draft.task);
  let task = draft.task;
  let history = [draft.initialTransition];
  let worldTime = 100;
  let sequence = 0;
  const apply = (action, evidenceRefs = []) => {
    sequence += 1;
    const request = {
      transitionId: `hire-transition-${sequence}`,
      idempotencyKey: `hire-idempotency-${sequence}`,
      occurredAtWorldTime: ++worldTime,
      actorRef: input.characterId,
      reasonCode: `fixture.step-${sequence}`,
      evidenceRefs,
      action,
    };
    const next = transitionEventTask(task, request, history, { goalContract: draft.goalContract, eventTasks: [task] });
    task = next.task;
    history = [...history, next.transition];
  };
  apply({ type: 'begin_validation' });
  apply({ type: 'validation_passed', attestation: {
    conditionsVerdict: 'TRUE', dependenciesVerdict: 'TRUE', validatedWorldVersion: 12, evidenceRefs: ['hire-validation-evidence'],
  } }, ['hire-validation-evidence']);
  apply({ type: 'start', currentWorldVersion: 12 });
  for (const step of draft.goalContract.path.steps) {
    apply({ type: 'advance_step', completedStepId: task.currentStepId, observedWorldVersion: 12 }, [`hire-step-evidence-${step.stepId}`]);
  }
  apply({ type: 'begin_completion' });

  const facts = draft.goalContract.result.expectedFacts;
  const observations = facts.map((fact, index) => ({
    predicateRefId: fact.id, verdict: 'TRUE', source: 'authoritative_readback', evidenceRef: `hire-readback-evidence-${index + 1}`,
  }));
  observations.push({
    predicateRefId: draft.goalContract.result.successPredicate.id, verdict: 'TRUE',
    source: 'authoritative_readback', evidenceRef: 'hire-readback-success',
  });
  observations.push({
    predicateRefId: draft.goalContract.result.failurePredicate.id, verdict: 'FALSE',
    source: 'validated_output', evidenceRef: `lcse-result:${receiptId}:failure-false`,
  });
  apply({ type: 'verify_result', observations }, observations.map(row => row.evidenceRef));


  const snapshot = {
    schemaVersion: 1,
    snapshotId: 'snapshot:profession.hire:contract-hire-001:12:5',
    canonicalizerId: 'game-lcse.canonical-structure-snapshot',
    canonicalizerVersion: '1.0.0',
    capturedAt: 1000, worldTime: 100, worldVersion: 12,
    completeness: 'CLOSED_FOR_OPERATION_SCOPE', missingStructureRefs: [], limitations: ['fixture scope only'],
    structures: [{
      structureId: input.characterId, structureType: 'character', schemaVersion: 1,
      lifecycleStatus: 'active', entityVersion: 5, versionScope: 'ENTITY', owner: 'game',
      sourceRef: `character-store:${input.characterId}`, payload: { characterId: input.characterId },
    }],
  };
  const receipt = {
    receiptId, operationType: 'profession.hire', commandId, commandEventId, transactionId,
    status: 'COMMITTED', worldVersionBefore: 12, worldVersionAfter: 13,
    occurredAt: eventAt, idempotentReplay: false, source: 'GAME_DOMAIN_EXECUTOR',
  };
  const readback = {
    reportId: `readback:${input.contractId}:13`, operationType: 'profession.hire',
    goalId: draft.goalContract.goalId, goalVersion: draft.goalContract.goalVersion,
    eventId: task.eventId, snapshotId: snapshot.snapshotId,
    receiptId, commandEventId, transactionId, readAt, worldVersion: 13,
    observations: [
      { predicateRefId: 'hire.result.profession-active', verdict: 'TRUE', evidenceId: 'readback-profession', sourceKind: 'AUTHORITATIVE_READBACK', sourceRef: `character-store:${input.characterId}`, sourceVersion: 'entity:6', scope: `profession.hire:${input.contractId}:hire.result.profession-active`, owner: 'game' },
      { predicateRefId: 'hire.result.faction-member', verdict: 'TRUE', evidenceId: 'readback-member', sourceKind: 'AUTHORITATIVE_READBACK', sourceRef: `world-store:faction:${input.factionId}`, sourceVersion: 'world:13', scope: `profession.hire:${input.contractId}:hire.result.faction-member`, owner: 'game' },
      { predicateRefId: 'hire.result.faction-enrollment', verdict: 'TRUE', evidenceId: 'readback-enrollment', sourceKind: 'AUTHORITATIVE_READBACK', sourceRef: `world-store:faction:${input.factionId}:enrollments`, sourceVersion: 'world:13', scope: `profession.hire:${input.contractId}:hire.result.faction-enrollment`, owner: 'game' },
      { predicateRefId: 'hire.result.opening-capacity-decremented', verdict: 'TRUE', evidenceId: 'readback-opening', sourceKind: 'AUTHORITATIVE_READBACK', sourceRef: `world-store:job-opening:${input.jobOpeningId}`, sourceVersion: 'world:13', scope: `profession.hire:${input.contractId}:hire.result.opening-capacity-decremented`, owner: 'game' },
    ],
    verdict: 'TRUE', unresolvedPredicateRefs: [], contradictoryPredicateRefs: [],
  };
  const resultObservations = [
    ...readback.observations.map(row => ({ predicateRefId: row.predicateRefId, verdict: row.verdict, source: 'authoritative_readback', evidenceRef: row.evidenceId })),
    { predicateRefId: draft.goalContract.result.successPredicate.id, verdict: 'TRUE', source: 'authoritative_readback', evidenceRef: readback.reportId },
    { predicateRefId: draft.goalContract.result.failurePredicate.id, verdict: 'FALSE', source: 'validated_output', evidenceRef: `lcse-result:${receipt.receiptId}:failure-false` },
  ];
  const resultVerification = verifyGoalResult(draft.goalContract, resultObservations);
  const run = {
    schemaVersion: 1, runId: 'lcse-run:profession.hire:contract-hire-001', domainId: 'profession', operationType: 'profession.hire',
    adapterVersion: PROFESSION_HIRE_ADAPTER_VERSION, idempotencyKey: 'hire-idempotency-root', requestFingerprint: 'fnv1a32:fixture',
    principalId: 'player-main', activePrincipalId: 'player-main', principalKind: 'PLAYER', actorId: input.characterId,
    requestInput: { ...input }, phase: 'VERIFIED_COMMITTED', goalContract: draft.goalContract,
    eventTask: task, eventTaskRegistry: [task], eventTaskHistory: history, transitionSpecification,
    snapshot, receipt, readback,
    resultVerification: {
      verdict: resultVerification.verdict, classification: resultVerification.classification,
      missingEvidenceIds: [...resultVerification.missingEvidenceIds],
      contradictoryPredicateRefs: [...resultVerification.contradictoryPredicateRefs],
      evidenceRefs: [...resultVerification.evidenceRefs],
    },
    createdAt: 999, updatedAt: 1100,
  };
  const event = {
    schemaVersion: 1, eventId: commandEventId, commandId, commandFingerprint: 'command-fingerprint-fixture',
    commandType: 'profession.hire', actorId: input.characterId, targetId: input.characterId, origin: 'profession:hire',
    transactionId, occurredAt: eventAt, worldVersionBefore: 12, worldVersionAfter: 13,
    status: 'committed', journalSequence: 1,
    parametersSummary: {
      contractId: input.contractId, factionId: input.factionId, skillId: input.skillId,
      requiredSkillCategory: input.requiredSkillCategory, requiredSkillSubCategory: input.requiredSkillSubCategory,
      jobOpeningId: input.jobOpeningId, tier: input.tier, annualSalary: input.annualSalary,
      positionName: input.positionName.trim(), description: input.description.trim(),
      schedule: { title: '工作排班', blocks: [{ daysOfWeek: [1, 2, 3], startHour: 9, endHour: 17, activity: '工作' }] },
    },
  };
  const turnSnapshot = {
    id: transactionId, mode: 'story', createdAt: 999, status: 'committed',
    game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 100, startYear: 1, lastNpcUpdateInHours: 0, worldVersion: 12, isStoryCruising: false },
    characters: { protagonistId: null, ecsState: {} },
    inventory: { inventory: [] }, systemInventory: { inventory: [] }, characterInventories: { inventories: {} },
    world: { worldEvents: [], countries: [], cultivationSystemMap: {} },
    relations: { edges: {} }, journal: { goals: [], rumors: [], trackedGoalId: null },
    eroticStatus: { cards: {} },
    interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
  };
  return { run, event, journal: { schemaVersion: 1, events: [event] }, turnSnapshot };
}

const fixture = buildFixture();

// Runtime-source integration: run the same production coordinator against an isolated,
// hydrated Store contract and IndexedDB readonly snapshot. No live save or writer is used.
const persistedRuntimeKeys = {
  lcseRuntime: 'visualNovelLcseRuntime_v1',
  turnHistory: 'visualNovelTurnHistory_v1',
  domainEventJournal: 'visualNovelDomainEventJournal_v1',
};
const runtimeEnvelopes = {
  [persistedRuntimeKeys.lcseRuntime]: JSON.stringify({ state: { runs: [fixture.run] }, version: 3 }),
  [persistedRuntimeKeys.turnHistory]: JSON.stringify({ state: { snapshots: [fixture.turnSnapshot] }, version: 1 }),
  [persistedRuntimeKeys.domainEventJournal]: JSON.stringify(fixture.journal),
};
const makeRuntimeSources = (overrides = {}) => {
  const state = {
    lcse: { runs: [fixture.run] },
    turns: { snapshots: [fixture.turnSnapshot] },
    journal: { journal: fixture.journal, readiness: {
      ready: true, hydrated: true, persistenceHealthy: true, pendingPersistenceWrites: 0, pendingBeforeHydration: 0,
    } },
  };
  let idbReads = 0;
  const sources = {
    keys: persistedRuntimeKeys,
    isLcseStoreHydrated: () => overrides.lcseHydrated !== false,
    getLcseStoreState: () => state.lcse,
    isTurnHistoryStoreHydrated: () => overrides.turnHydrated !== false,
    getTurnHistoryStoreState: () => state.turns,
    getJournalSnapshot: () => overrides.journal || state.journal,
    readPersistedItems: async keys => {
      idbReads += 1;
      assert.deepEqual(keys, Object.values(persistedRuntimeKeys));
      if (overrides.readError) throw new Error('READONLY_QUOTA_OR_DB_FAILURE');
      if (overrides.beforeReadResolve) await overrides.beforeReadResolve(state);
      return Object.fromEntries(keys.map(key => [key, overrides.persistedOverride?.[key]
        ? overrides.persistedOverride[key]
        : { status: 'FOUND', value: runtimeEnvelopes[key] }]));
    },
  };
  return { state, sources, get idbReads() { return idbReads; } };
};
const runtimeFixture = makeRuntimeSources();
const runtimeResolved = await resolvePersistedProvenanceFromRuntimeSources(fixture.run.runId, runtimeFixture.sources);
assert.equal(runtimeResolved.status, 'VERIFIED_PERSISTED_CROSS_LINKED', runtimeResolved.blockers.join('|'));
assert.equal(runtimeResolved.policyRef, 'profession.hire.persisted-provenance');
assert.equal(runtimeResolved.policyVersion, '1.0.0');
assert.equal(runtimeFixture.idbReads, 1, 'runtime resolver must read all three persistence keys in one batch');

const notHydrated = makeRuntimeSources({ lcseHydrated: false });
assert.equal((await resolvePersistedProvenanceFromRuntimeSources(fixture.run.runId, notHydrated.sources)).status, 'UNRESOLVED');
assert.equal(notHydrated.idbReads, 0, 'hydration barrier must prevent a premature persisted read');
const pendingJournal = makeRuntimeSources({ journal: { journal: fixture.journal, readiness: {
  ready: false, hydrated: true, persistenceHealthy: true, pendingPersistenceWrites: 1, pendingBeforeHydration: 0,
} } });
const pendingJournalReport = await resolvePersistedProvenanceFromRuntimeSources(fixture.run.runId, pendingJournal.sources);
assert.ok(pendingJournalReport.blockers.includes('DOMAIN_EVENT_JOURNAL_WRITE_PENDING'));
assert.equal(pendingJournal.idbReads, 0);
const failedRead = makeRuntimeSources({ readError: true });
assert.ok((await resolvePersistedProvenanceFromRuntimeSources(fixture.run.runId, failedRead.sources)).blockers.includes('AUTHORITATIVE_INDEXEDDB_READ_FAILED'));
const unsupportedPolicy = makeRuntimeSources();
assert.equal((await resolvePersistedProvenanceFromRuntimeSources(fixture.run.runId, unsupportedPolicy.sources, '9.9.9')).status, 'REJECTED');
const callerBindingAttempt = makeRuntimeSources();
assert.equal((await resolvePersistedProvenanceFromRuntimeSources(fixture.run.runId, callerBindingAttempt.sources, {
  policyRef: 'caller-forged', policyVersion: '9.9.9', operationType: 'profession.hire',
})).status, 'REJECTED', 'runtime boundary accepts a registry version selector, never a caller-authored proof binding');
const divergedMemory = makeRuntimeSources();
divergedMemory.state.lcse.runs = [];
assert.ok((await resolvePersistedProvenanceFromRuntimeSources(fixture.run.runId, divergedMemory.sources)).blockers.includes('LCSE_RUNTIME_MEMORY_PERSISTENCE_DIVERGED'));
const staleDuringRead = makeRuntimeSources({ beforeReadResolve: async state => { state.turns = { snapshots: [] }; } });
assert.ok((await resolvePersistedProvenanceFromRuntimeSources(fixture.run.runId, staleDuringRead.sources)).blockers.includes('RUNTIME_STATE_CHANGED_DURING_PROVENANCE_READ'));
const concurrentMutation = makeRuntimeSources({ beforeReadResolve: async state => { await Promise.resolve(); state.lcse = { runs: [] }; } });
assert.ok((await resolvePersistedProvenanceFromRuntimeSources(fixture.run.runId, concurrentMutation.sources)).blockers.includes('RUNTIME_STATE_CHANGED_DURING_PROVENANCE_READ'));
const corruptPersistedJournal = makeRuntimeSources({ persistedOverride: {
  [persistedRuntimeKeys.domainEventJournal]: { status: 'FOUND', value: JSON.stringify({ schemaVersion: 1, events: [{ broken: true }] }) },
} });
assert.ok((await resolvePersistedProvenanceFromRuntimeSources(fixture.run.runId, corruptPersistedJournal.sources)).blockers.includes('PERSISTED_DOMAIN_EVENT_JOURNAL_INVALID'));
const tombstonedLcse = makeRuntimeSources({ persistedOverride: {
  [persistedRuntimeKeys.lcseRuntime]: { status: 'TOMBSTONED', value: null },
} });
assert.ok((await resolvePersistedProvenanceFromRuntimeSources(fixture.run.runId, tombstonedLcse.sources)).blockers.includes('PERSISTED_LCSE_RUNTIME_TOMBSTONED'));
const sourcePath = path.join(root, 'services/lcse/persistedProvenanceRuntimeCore.ts');
const runtimeCoreSource = fs.readFileSync(sourcePath, 'utf8');
assert.doesNotMatch(runtimeCoreSource, /\b(setItem|removeItem|executeLcseOperation|executeAuthoritativeMutation|PermitGate|\.hydrate\s*\()/,
  'runtime core must not have a persistence write, hydration, Permit or execution path');
const preparedDraft = createProfessionHireEventTaskDraft({
  goalId: `goal:${input.contractId}`, eventId: `event:profession.hire:${input.contractId}`,
  contractId: input.contractId, characterId: input.characterId, factionId: input.factionId,
  jobOpeningId: input.jobOpeningId, skillId: input.skillId, positionName: input.positionName,
  description: input.description, annualSalary: input.annualSalary, positionTier: input.tier,
  requiredSkillCategory: input.requiredSkillCategory, requiredSkillSubCategory: input.requiredSkillSubCategory,
  oneMonthPayrollCommitment: 1000, createdAtWorldTime: 100, actorRef: input.characterId,
});
preparedDraft.goalContract.status = 'validated';
const preparedSpec = createProfessionHireTransitionSpecification(preparedDraft.goalContract, preparedDraft.task);
assert.equal(validateTransitionSpecification(preparedSpec, { goalContract: preparedDraft.goalContract, eventTask: preparedDraft.task }).valid, true,
  'new prepared-time TransitionSpec remains strictly bound to a nonterminal task');
assert.equal(validateTransitionSpecification(fixture.run.transitionSpecification, { goalContract: fixture.run.goalContract, eventTask: fixture.run.eventTask }).valid, false, 'prepared-time TransitionSpec must not be treated as a new executable spec for a terminal task');
assert.equal(validateTransitionSpecification(fixture.run.transitionSpecification, { goalContract: fixture.run.goalContract, eventTask: fixture.run.eventTask }, { allowHistoricalTerminalEventTaskBinding: true }).valid, true);
assert.equal(validateLcseOperationRun(fixture.run).valid, true, validateLcseOperationRun(fixture.run).issues.join('|'));
const missingHistoricalTransition = structuredClone(fixture.run);
missingHistoricalTransition.eventTaskHistory = missingHistoricalTransition.eventTaskHistory.filter(row =>
  row.eventVersion !== missingHistoricalTransition.transitionSpecification.binding.eventVersion);
assert.equal(validateLcseOperationRun(missingHistoricalTransition).valid, false,
  'a persisted terminal run must prove the exact historical nonterminal event-task version that its TransitionSpec binds');
const terminalVersionBinding = structuredClone(fixture.run);
terminalVersionBinding.transitionSpecification.binding.eventVersion = terminalVersionBinding.eventTask.eventVersion;
assert.equal(validateLcseOperationRun(terminalVersionBinding).valid, false, 'historical TransitionSpec must never bind the terminal EventTask version');
assert.equal(validateDomainEventJournal(fixture.journal), true);
assert.equal(validateTurnSnapshotShape(fixture.turnSnapshot), true);
assert.equal(validateCommittedReadback(fixture.run.readback, fixture.run.goalContract, fixture.run.receipt).valid, true);
const binding = createProfessionHireProvenanceBinding(fixture.run);
assert.ok(binding);
const resolved = resolvePersistedLcseRunProvenance({
  runId: fixture.run.runId, runs: [fixture.run], journal: fixture.journal,
  turnSnapshots: [fixture.turnSnapshot], binding,
});
assert.equal(resolved.status, 'VERIFIED_PERSISTED_CROSS_LINKED', resolved.blockers.join('|'));
assert.equal(resolved.trust, 'LOCAL_PERSISTED_CROSS_LINKED');
assert.equal(resolved.integrityAssurance, 'CROSS_RECORD_CONSISTENCY_ONLY');
assert.equal(resolved.cryptographicAuthentication, 'NOT_PROVIDED');
assert.equal(resolved.matchedTransactionSnapshot, true);
assert.equal(resolved.transactionSnapshotRetained, true);
assert.equal(resolved.policyRef, 'profession.hire.persisted-provenance');
assert.equal(resolved.policyVersion, '1.0.0');
assert.equal(resolved.evidenceRefs.length, 7);

const resolve = (patch = {}) => resolvePersistedLcseRunProvenance({
  runId: fixture.run.runId, runs: [fixture.run], journal: fixture.journal,
  turnSnapshots: [fixture.turnSnapshot], binding, ...patch,
});
assert.equal(resolve({ turnSnapshots: [] }).status, 'VERIFIED_PERSISTED_CROSS_LINKED', 'bounded undo history may prune old committed snapshots while committed event remains');
assert.ok(resolve({ turnSnapshots: [] }).warnings.includes('TRANSACTION_SNAPSHOT_NOT_RETAINED_DOMAIN_EVENT_FINAL_MARKER_USED'));
assert.equal(resolve({ runs: [] }).status, 'UNRESOLVED');
assert.equal(resolve({ runs: [fixture.run, fixture.run] }).status, 'CONFLICT');
assert.equal(resolve({ journal: { schemaVersion: 1, events: [] } }).status, 'UNRESOLVED');

const changed = (mutate, expectStatus, blocker) => {
  const copy = structuredClone(fixture);
  mutate(copy);
  const actual = resolvePersistedLcseRunProvenance({ runId: copy.run.runId, runs: [copy.run], journal: copy.journal,
    turnSnapshots: [copy.turnSnapshot], binding: createProfessionHireProvenanceBinding(copy.run) });
  assert.equal(actual.status, expectStatus, actual.blockers.join('|'));
  if (blocker) assert.ok(actual.blockers.some(row => row.includes(blocker)), actual.blockers.join('|'));
  return actual;
};
changed(x => { x.event.status = 'pending'; }, 'UNRESOLVED', 'DOMAIN_EVENT_NOT_COMMITTED');
changed(x => { x.event.status = 'rolled_back'; }, 'REJECTED', 'DOMAIN_EVENT_TRANSACTION_ROLLED_BACK');
changed(x => { x.event.origin = 'other.origin'; }, 'REJECTED', 'DOMAIN_EVENT_OPERATION_BINDING_MISMATCH');
changed(x => { x.event.parametersSummary.annualSalary += 1; }, 'REJECTED', 'DOMAIN_EVENT_PARAMETER_MISMATCH:annualSalary');
changed(x => { x.event.worldVersionAfter += 1; }, 'CONFLICT', 'RECEIPT_DOMAIN_EVENT_CROSS_LINK_MISMATCH');
changed(x => { x.run.snapshot.worldVersion += 1; }, 'CONFLICT', 'LCSE_PREPARED_SNAPSHOT_WORLD_VERSION_MISMATCH');
changed(x => { x.turnSnapshot.status = 'pending'; }, 'UNRESOLVED', 'TRANSACTION_SNAPSHOT_NOT_COMMITTED');
changed(x => { x.turnSnapshot.game.worldVersion += 1; }, 'CONFLICT', 'TRANSACTION_SNAPSHOT_WORLD_VERSION_MISMATCH');
changed(x => { x.run.readback.observations[0].sourceRef = 'character-store:someone-else'; }, 'REJECTED', 'READBACK_SOURCE_BINDING_MISMATCH');
changed(x => { x.run.readback.observations[1].sourceVersion = 'world:12'; }, 'UNRESOLVED', 'READBACK_SOURCE_VERSION_NOT_BOUND');
changed(x => { x.run.readback.observations[0].sourceVersion = 'entity:7'; }, 'UNRESOLVED', 'READBACK_SOURCE_VERSION_NOT_BOUND');
changed(x => { x.event.parametersSummary.schedule.blocks[0].startHour = 8; }, 'REJECTED', 'DOMAIN_EVENT_PARAMETER_MISMATCH:schedule');
changed(x => { x.run.readback.readAt = x.event.occurredAt - 1; }, 'UNRESOLVED', 'AUTHORITATIVE_READBACK_BINDING_OR_VERDICT_NOT_CLOSED');
changed(x => { x.run.readback.observations[0].verdict = 'UNKNOWN'; x.run.readback.verdict = 'UNKNOWN'; x.run.readback.unresolvedPredicateRefs = ['hire.result.profession-active']; }, 'UNRESOLVED', 'AUTHORITATIVE_READBACK_BINDING_OR_VERDICT_NOT_CLOSED');
changed(x => { x.run.readback.observations.pop(); }, 'UNRESOLVED', 'READBACK_VALIDATION:EXPECTED_FACT_READBACK_CARDINALITY');
changed(x => { x.run.resultVerification.classification = 'PARTIAL_SUCCESS'; }, 'CONFLICT', 'PERSISTED_GOAL_RESULT_VERIFICATION_MISMATCH');
changed(x => { x.run.eventTask.currentState = 'RUNNING'; }, 'REJECTED', 'LCSE_RUN_INVALID');
changed(x => { x.event.actorId = 'other-character'; }, 'REJECTED', 'DOMAIN_EVENT_OPERATION_BINDING_MISMATCH');
changed(x => { x.journal.events.push({ ...x.event, eventId: 'second-event', journalSequence: 2, status: 'committed' }); }, 'CONFLICT', 'MULTIPLE_COMMITTED_EVENTS_FOR_SAME_COMMAND_ID');
changed(x => { x.journal.events.push({ ...x.event, eventId: 'pending-event', journalSequence: 2, status: 'pending' }); }, 'UNRESOLVED', 'OTHER_PENDING_ATTEMPT_FOR_SAME_COMMAND_ID');
changed(x => { x.turnSnapshot.createdAt = x.event.occurredAt + 1; }, 'CONFLICT', 'TRANSACTION_SNAPSHOT_CREATED_AFTER_COMMAND_EVENT');

changed(x => { x.journal.events.push({ ...x.event, eventId: 'pending-same-tx', commandId: 'other-command', commandFingerprint: 'other-fingerprint', journalSequence: 2, status: 'pending' }); },
  'UNRESOLVED', 'TRANSACTION_HAS_PENDING_DOMAIN_EVENTS');
changed(x => { x.journal.events.push({ ...x.event, eventId: 'rolled-same-tx', commandId: 'other-command', commandFingerprint: 'other-fingerprint', journalSequence: 2, status: 'rolled_back' }); },
  'CONFLICT', 'TRANSACTION_DOMAIN_EVENT_STATUS_MIXED');
const otherCommittedRun = structuredClone(fixture.run);
otherCommittedRun.runId = 'another-run-for-same-command';
const duplicateRunStatus = resolvePersistedLcseRunProvenance({ runId: fixture.run.runId, runs: [fixture.run, otherCommittedRun], journal: fixture.journal,
  turnSnapshots: [fixture.turnSnapshot], binding });
assert.equal(duplicateRunStatus.status, 'CONFLICT');
assert.ok(duplicateRunStatus.blockers.includes('MULTIPLE_VERIFIED_LCSE_RUNS_FOR_COMMAND_ID'));
const pendingOtherRun = structuredClone(fixture.run);
pendingOtherRun.runId = 'pending-other-run-for-same-command';
pendingOtherRun.phase = 'EXECUTING';
pendingOtherRun.receipt = undefined;
pendingOtherRun.readback = undefined;
pendingOtherRun.resultVerification = undefined;
const pendingRunStatus = resolvePersistedLcseRunProvenance({ runId: fixture.run.runId, runs: [fixture.run, pendingOtherRun], journal: fixture.journal,
  turnSnapshots: [fixture.turnSnapshot], binding });
assert.equal(pendingRunStatus.status, 'UNRESOLVED');
assert.ok(pendingRunStatus.blockers.includes('OTHER_NONTERMINAL_LCSE_RUN_FOR_COMMAND_ID'));

const invalidPolicy = resolvePersistedLcseRunProvenance({ runId: fixture.run.runId, runs: [fixture.run], journal: fixture.journal,
  turnSnapshots: [fixture.turnSnapshot], binding: { ...binding, expectedReadback: binding.expectedReadback.slice(1) } });
assert.equal(invalidPolicy.status, 'REJECTED');
assert.ok(invalidPolicy.blockers.includes('READBACK_SOURCE_POLICY_DOES_NOT_COVER_GOAL_EXPECTED_FACTS'));
const invalidScheduleRun = structuredClone(fixture.run);
invalidScheduleRun.requestInput.schedule = { blocks: Array.from({ length: 51 }, () => ({ daysOfWeek: [1], startHour: 9, endHour: 10 })) };
assert.equal(createProfessionHireProvenanceBinding(invalidScheduleRun), null, 'event summary truncation must not be treated as a full parameter binding');
const invalidTierRun = structuredClone(fixture.run);
invalidTierRun.requestInput.tier = 13;
assert.equal(createProfessionHireProvenanceBinding(invalidTierRun), null, 'out-of-range tier cannot produce provenance binding');

const serviceSource = fs.readFileSync(path.join(root, 'services/lcse/persistedProvenanceResolver.ts'), 'utf8');
const runtimeCoreSourceForGuards = fs.readFileSync(path.join(root, 'services/lcse/persistedProvenanceRuntimeCore.ts'), 'utf8');
assert.match(serviceSource, /hasHydrated\(\)/);
assert.match(serviceSource, /getDomainEventJournalReadSnapshot\(\)/);
assert.match(serviceSource, /readIndexedDbAuthoritativeItems/);
assert.match(serviceSource, /resolvePersistedProvenanceFromRuntimeSources/);
assert.match(runtimeCoreSourceForGuards, /LCSE_RUNTIME_MEMORY_PERSISTENCE_DIVERGED/);
assert.match(runtimeCoreSourceForGuards, /TURN_HISTORY_MEMORY_PERSISTENCE_DIVERGED/);
assert.match(runtimeCoreSourceForGuards, /DOMAIN_EVENT_JOURNAL_MEMORY_PERSISTENCE_DIVERGED/);
assert.match(runtimeCoreSourceForGuards, /RUNTIME_STATE_CHANGED_DURING_PROVENANCE_READ/);
assert.match(runtimeCoreSourceForGuards, /async function readReadyState/);
assert.doesNotMatch(serviceSource, /hydrateDomainEventJournal\s*\(|flushDomainEventJournal\s*\(|executeLcseOperation\s*\(|\.execute\s*\(|PermitGate|GameCommandExecutor|upsertRun\s*\(/,
  'runtime Resolver must never hydrate, flush, authorize, execute or write');
assert.doesNotMatch(runtimeCoreSourceForGuards, /\b(setItem|removeItem|executeLcseOperation|executeAuthoritativeMutation|PermitGate|\.hydrate\s*\()/,
  'runtime core is readonly and has no hydration, Permit or execution path');
const journalSource = fs.readFileSync(path.join(root, 'services/domainEventJournal.ts'), 'utf8');
assert.match(journalSource, /getDomainEventJournalReadiness/);
assert.match(journalSource, /getDomainEventJournalReadSnapshot/);
assert.match(journalSource, /pendingPersistenceWrites/);
assert.match(journalSource, /pendingBeforeHydration/);
const storageSource = fs.readFileSync(path.join(root, 'services/indexedDbProvenanceReader.ts'), 'utf8');
const indexedDbCoreSource = fs.readFileSync(path.join(root, 'services/indexedDbCore.ts'), 'utf8');
assert.match(storageSource, /readIndexedDbAuthoritativeItems/);
assert.match(storageSource, /openExistingPersistentDatabase/);
assert.match(indexedDbCoreSource, /indexedDB\.open\(VN_SIMULATOR_PERSIST_DB_NAME\)/);
assert.match(indexedDbCoreSource, /request\.transaction\?\.abort\(\)/);
assert.doesNotMatch(indexedDbCoreSource.slice(indexedDbCoreSource.indexOf('export function openExistingPersistentDatabase')), /createObjectStore|setItem|removeItem/);
assert.match(storageSource, /transaction = db\.transaction\(VN_SIMULATOR_PERSIST_OBJECT_STORE, 'readonly'\)/);
assert.match(storageSource, /const valueRequest = store\.get\(key\)/);
const authoritativeReader = storageSource;
assert.doesNotMatch(authoritativeReader, /localStorage\s*\.|\.setItem\s*\(|\.removeItem\s*\(/, 'authoritative reader must not use localStorage fallback or mutate storage');
const productionHire = fs.readFileSync(path.join(root, 'services/professionalService.ts'), 'utf8');
assert.match(productionHire, /commandId: `profession-hire:\$\{input\.contractId\}`/);
assert.match(productionHire, /origin: 'profession:hire'/);
assert.match(productionHire, /executeAuthoritativeMutation/);
assert.doesNotMatch(productionHire, /resolvePersistedLcseRunProvenance/,
  'persisted provenance resolver is an audit reader, not a replacement for the existing hire write path');

console.log('V306 persisted provenance resolver tests passed');

export { fixture as persistedProvenanceFixture };
