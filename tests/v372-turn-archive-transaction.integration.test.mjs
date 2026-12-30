import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Module, { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const sourcePath = path.resolve('services/turnTransaction.ts');
const cruiseRulesPath = path.resolve('domain/storyCruiseRules.ts');
const gameClockRulesPath = path.resolve('domain/gameClockRules.ts');
const gameClockRulesCompiled = ts.transpileModule(fs.readFileSync(gameClockRulesPath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const gameClockRulesModule = new Module(gameClockRulesPath);
gameClockRulesModule.filename = gameClockRulesPath;
gameClockRulesModule.paths = Module._nodeModulePaths(path.dirname(gameClockRulesPath));
gameClockRulesModule._compile(gameClockRulesCompiled, gameClockRulesPath);
assert.equal(gameClockRulesModule.exports.GAME_CALENDAR_RULESET_V1.daysPerYear, 360,
  'the production Cruise test must load the canonical 360-day calendar authority');

const cruiseRulesCompiled = ts.transpileModule(fs.readFileSync(cruiseRulesPath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const cruiseRulesModule = new Module(cruiseRulesPath);
cruiseRulesModule.filename = cruiseRulesPath;
cruiseRulesModule.paths = Module._nodeModulePaths(path.dirname(cruiseRulesPath));
const originalCruiseDependencyLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === './gameClockRules' && parent?.filename === cruiseRulesPath) {
    return gameClockRulesModule.exports;
  }
  return originalCruiseDependencyLoad.call(this, request, parent, isMain);
};
try {
  cruiseRulesModule._compile(cruiseRulesCompiled, cruiseRulesPath);
} finally {
  Module._load = originalCruiseDependencyLoad;
}
const { planStoryCruiseTickSlices, executeStoryCruiseTickPlan } = cruiseRulesModule.exports;
const uniquenessRulesPath = path.resolve('domain/professionUniquenessRules.ts');
const uniquenessRulesCompiled = ts.transpileModule(fs.readFileSync(uniquenessRulesPath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const uniquenessRulesModule = new Module(uniquenessRulesPath);
uniquenessRulesModule.filename = uniquenessRulesPath;
uniquenessRulesModule.paths = Module._nodeModulePaths(path.dirname(uniquenessRulesPath));
uniquenessRulesModule._compile(uniquenessRulesCompiled, uniquenessRulesPath);

const id = 'char_12345678';
const protagonist = { characterId: id, name: '主角', portraitUrl: null, fullBodyPortraitUrl: null };
const ecsState = {
  [id]: { id, components: { character: { ...protagonist, name: '主角', entityVersion: 1 } } },
};
const game = {
  gamePhase: 'PLAYING', storyHistory: [{ id: 'opening', story: '开局场景' }],
  gameTimeInHours: 10, startYear: 1, lastNpcUpdateInHours: 0, worldVersion: 1,
  isStoryCruising: false, isLoading: false,
  setState(patch) { Object.assign(this, patch); },
};
const characterState = {
  protagonistId: id,
  getProtagonist: () => ecsCurrent[id]?.components?.character || protagonist,
  getAllCharacters: () => Object.values(ecsCurrent).map(entity => entity.components?.character).filter(Boolean),
  sanitizeAndCalculateStats: candidate => candidate,
  _loadCharacterPortraits: async () => {},
};
const archive = {
  segments: [{ id: 'opening', story: '开局场景' }],
  generationId: 'generation-1', worldId: 'world-1', cursor: 1, pageCount: 1, hydrated: true,
  pendingSegments: [], pendingParticipantsBySegmentId: {}, pendingWorldTimeHoursBySegmentId: {},
  hydrate: async () => {},
  appendSegments(rows, context = {}) {
    this.lastAppendContext = context;
    const known = new Set(this.segments.map(row => row.id));
    for (const row of rows) if (row?.id && !known.has(row.id)) { this.segments.push(structuredClone(row)); known.add(row.id); }
    this.cursor = this.segments.length;
    this.pageCount = Math.ceil(Math.max(0, this.cursor - 1) / 16);
  },
  queuePendingSegment(segment, participantIds, worldTimeHours = null) {
    this.pendingSegments.push(structuredClone(segment));
    this.pendingParticipantsBySegmentId[segment.id] = [...participantIds];
    this.pendingWorldTimeHoursBySegmentId[segment.id] = worldTimeHours;
  },
  getPendingCommitBatch() { return { segments: [...this.pendingSegments], participantCharacterIdsBySegmentId: { ...this.pendingParticipantsBySegmentId }, worldTimeHoursBySegmentId: { ...this.pendingWorldTimeHoursBySegmentId } }; },
  clearPendingSegments() { this.pendingSegments = []; this.pendingParticipantsBySegmentId = {}; this.pendingWorldTimeHoursBySegmentId = {}; },
  restoreCursor: async (_generationId, cursor) => { archive.segments = archive.segments.slice(0, cursor); archive.cursor = cursor; archive.clearPendingSegments(); },
  truncateSegments(length) { this.segments = this.segments.slice(0, Math.max(0, length)); this.cursor = this.segments.length; },
};
const turnHistory = {
  snapshots: [],
  pushSnapshot(row) { this.snapshots.push(structuredClone(row)); },
  pushInternalSnapshot(row) { this.snapshots.push(structuredClone(row)); },
  updateSnapshotStatus(snapshotId, status) { const row = this.snapshots.find(item => item.id === snapshotId); if (row) row.status = status; },
  removeSnapshot(snapshotId) { this.snapshots = this.snapshots.filter(item => item.id !== snapshotId); },
};
const emptyStore = (state = {}) => ({
  _state: state,
  getState() { return this._state; },
  setState(value) { this._state = { ...this._state, ...(typeof value === 'function' ? value(this._state) : value) }; },
});
const interaction = emptyStore({ interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' });
const emptyCatalog = () => ({ schemaVersion: 1, revision: 0, records: [] });
const world = emptyStore({ worldEvents: [], countries: [], cultivationSystemMap: {}, worldTickRuntime: {}, professionBookItemBindingState: { schemaVersion: 1, revision: 0, records: [] }, professionToolItemBindingState: { schemaVersion: 1, revision: 0, records: [] }, professionDefinitionLibrary: emptyCatalog(), professionQualificationLibrary: emptyCatalog(), professionCourseLibrary: emptyCatalog(), professionBookLibrary: emptyCatalog(), professionToolLibrary: emptyCatalog(), professionFacilityLibrary: emptyCatalog(), professionJobProfileLibrary: emptyCatalog(), professionQualificationIssuerRegistry: { schemaVersion: 1, revision: 0, records: [] }, professionQualificationAssessmentLedger: { schemaVersion: 1, revision: 0, records: [] }, professionBookStudyReceiptLedger: { schemaVersion: 1, revision: 0, records: [] } });
const journal = emptyStore({ goals: [], rumors: [], trackedGoalId: null });
const relations = emptyStore({ edges: {} });
const erotic = emptyStore({ cards: {} });
const inventory = emptyStore({ inventory: [] });
const characterInventories = emptyStore({ inventories: {} });
const systemInventory = emptyStore({ inventory: [] });
const stored = new Map();
let flushFailureCount = 0;
let ecsCurrent = structuredClone(ecsState);
let failAuthoritativeCharacterId = null;
const characterWriteCalls = [];

let professionDefinitions = [];
const stubs = {
  '../domain/factionCohortRules': {
    validateFactionCohortWorldGraph: countries => ({
      ok: Array.isArray(countries) && countries.length === 0,
      errors: Array.isArray(countries) && countries.length === 0 ? [] : ['V372 fixture expects an empty world Cohort graph'],
    }),
  },
  '../domain/factionOrganizationStructureRules': {
    validateFactionOrganizationReferenceClosure: () => ({ ok: true, errors: [], factionCount: 0, structureCount: 0 }),
  },
  '../domain/professionCourseOfferingRuntime': {
    createEmptyProfessionCourseOfferingStateV1: () => ({ schemaVersion: 1, revision: 0, offerings: [] }),
    validateProfessionCourseOfferingStateV1: () => [],
  },
  '../domain/professionBookItemBindingRules': {
    createEmptyProfessionBookItemBindingStateV1: () => ({ schemaVersion: 1, revision: 0, records: [] }),
    validateProfessionBookItemBindingStateShapeV1: () => [],
    validateProfessionBookItemBindingStateV1: () => [],
  },
  '../domain/professionToolItemBindingRules': {
    createEmptyProfessionToolItemBindingStateV1: () => ({ schemaVersion: 1, revision: 0, records: [] }),
    validateProfessionToolItemBindingStateV1: () => [],
  },
  '../domain/professionJobProfileRules': { resolveProfessionDefinitionSnapshotForJobProfileV1: () => null },
  '../domain/professionCareerCourseReferenceClosure': { validateProfessionCareerCourseReferenceClosureV1: () => ({ ok: true, errors: [] }) },
  '../domain/professionUniquenessRules': uniquenessRulesModule.exports,
  '../domain/professionDefinitionLibrary': {
    createEmptyProfessionDefinitionLibraryStateV1: () => ({ schemaVersion: 1, revision: 0, records: [] }),
    validateProfessionDefinitionLibraryStateV1: () => [],
    resolveCurrentProfessionDefinitionCatalogV1: () => professionDefinitions,
  },
  '../domain/professionQualificationLibrary': {
    createEmptyProfessionQualificationLibraryStateV1: () => ({ schemaVersion: 1, revision: 0, records: [] }),
    validateProfessionQualificationLibraryStateV1: () => [],
  },
  '../domain/professionCourseCatalog': {
    createEmptyProfessionCourseLibraryStateV1: () => ({ schemaVersion: 1, revision: 0, records: [] }),
    validateProfessionCourseLibraryStateV1: () => [],
  },
  '../domain/professionBookCatalog': {
    createEmptyProfessionBookLibraryStateV1: () => ({ schemaVersion: 1, revision: 0, records: [] }),
    validateProfessionBookLibraryStateV1: () => [],
  },
  '../domain/professionToolCatalog': {
    createEmptyProfessionToolLibraryStateV1: () => ({ schemaVersion: 1, revision: 0, records: [] }),
    validateProfessionToolLibraryStateV1: () => [],
  },
  '../domain/professionFacilityCatalog': {
    createEmptyProfessionFacilityLibraryStateV1: () => ({ schemaVersion: 1, revision: 0, records: [] }),
    validateProfessionFacilityLibraryStateV1: () => [],
  },
  '../domain/professionJobProfileLibrary': {
    createEmptyProfessionJobProfileLibraryStateV1: () => ({ schemaVersion: 1, revision: 0, records: [] }),
    validateProfessionJobProfileLibraryStateV1: () => [],
  },
  '../domain/professionJobProfileReferenceBindings': { validateProfessionJobProfileReferencesV1: () => [] },
  '../domain/professionQualificationIssuerRegistry': {
    createEmptyProfessionQualificationIssuerRegistryStateV1: () => ({ schemaVersion: 1, revision: 0, records: [] }),
    validateProfessionQualificationIssuerRegistryStateV1: () => [],
  },
  '../domain/gameCommand': { gameCommandExecutor: { clearProcessCache() {} } },
  './ecsManager': {
    ecsManager: {
      toJSON: () => structuredClone(ecsCurrent),
      fromJSON: value => { ecsCurrent = structuredClone(value); },
      getComponent: (entityId, key) => ecsCurrent[entityId]?.components?.[key] || null,
    },
  },
  './persistentStorage': {
    idbStorage: { setItem: async (key, value) => { stored.set(key, value); }, getItem: async key => stored.get(key) ?? null },
    flushPendingStorageWrites: async () => { if (flushFailureCount > 0) { flushFailureCount--; throw new Error('injected commit persistence failure'); } },
  },
  './storyArchiveRepository': { assertStoryArchiveCursor: async () => {} },
  '../stores/useCharacterStore': { useCharacterStore: { getState: () => characterState, setState: value => { Object.assign(characterState, typeof value === 'function' ? value(characterState) : value); } } },
  '../stores/useGameStore': { useGameStore: { getState: () => game, setState: value => game.setState(typeof value === 'function' ? value(game) : value) } },
  '../stores/useInventoryStore': { useInventoryStore: { getState: () => inventory.getState(), setState: value => inventory.setState(value) } },
  '../stores/useWorldStore': { useWorldStore: { getState: () => world.getState(), setState: value => world.setState(value) } },
  '../stores/useRelationStore': { useRelationStore: { getState: () => relations.getState(), setState: value => relations.setState(value) } },
  '../stores/useJournalStore': { useJournalStore: { getState: () => journal.getState(), setState: value => journal.setState(value) } },
  '../stores/useEroticStatusStore': { useEroticStatusStore: { getState: () => erotic.getState(), setState: value => erotic.setState(value) } },
  '../stores/useTurnHistoryStore': { TURN_HISTORY_STORAGE_KEY: 'turn-history', useTurnHistoryStore: { getState: () => turnHistory, setState: value => Object.assign(turnHistory, typeof value === 'function' ? value(turnHistory) : value) } },
  '../stores/useCharacterInventoryStore': { useCharacterInventoryStore: { getState: () => characterInventories.getState(), setState: value => characterInventories.setState(value) } },
  '../stores/useSystemInventoryStore': { useSystemInventoryStore: { getState: () => systemInventory.getState(), setState: value => systemInventory.setState(value) } },
  '../stores/useStoryArchiveStore': { useStoryArchiveStore: { getState: () => archive } },
  '../domain/transactionBoundary': { canStartAuthoritativeTransaction: () => true },
  '../domain/authoritativeWriteContext': { setAuthoritativeWriteContext() {} },
  '../domain/characterSaveMigration': { migrateCharacterInventoryOwnerKeys: value => ({ inventories: value }) },
  '../domain/characterIdentity': { createLegacyCharacterId: () => id, isValidCharacterId: value => /^char_[A-Za-z0-9_-]{8,80}$/.test(value) },
  '../domain/dualCultivationSceneRules': {
    calculateDualCultivationSceneEpGain: (contribution, hours) => contribution.totalEpPerHour * hours,
    calculateDualCultivationSceneAdditionalEpGain: (contribution, hours) =>
      contribution.totalEpPerHour * hours - contribution.baselinePassiveCultivationEpPerHour * hours,
    addDualCultivationSceneEp: (before, additional) => before + additional,
  },
  '../domain/numericCalculationRules': { resolveAuthoritativeEP: value => Number(value ?? 0) },
  './authoritativeCharacterService': {
    updateCharacterByIdAuthoritatively: async (characterId, updates, origin, expectedEntityVersion, commandId) => {
      characterWriteCalls.push({ characterId, origin, expectedEntityVersion, commandId });
      const matches = Object.entries(ecsCurrent).filter(([, entity]) => entity.components?.character?.characterId === characterId);
      if (matches.length !== 1) throw new Error('injected-character-id-not-unique');
      const [entityId, entity] = matches[0];
      const current = entity.components.character;
      if (expectedEntityVersion !== undefined && current.entityVersion !== expectedEntityVersion) {
        throw new Error('injected-character-version-conflict');
      }
      if (failAuthoritativeCharacterId === characterId) throw new Error('injected-dual-cultivation-character-write-failure');
      entity.components.character = { ...current, ...structuredClone(updates), entityVersion: (current.entityVersion || 0) + 1 };
    },
  },
  '../domain/itemOwnership': { validateUniqueItemOwnership: () => ({ ok: true }) },
  '../domain/persistentGraphPreflight': { normalizeSnapshotPersistentGraph: snapshot => ({
    worldEvents: snapshot.world.worldEvents,
    relationEdges: snapshot.relations.edges,
    journal: snapshot.journal,
    eroticCards: snapshot.eroticStatus.cards,
  }) },
  '../stores/useLcseRuntimeStore': { getLcseRuntimeSnapshot: () => ({ schemaVersion: 1, runs: [] }), restoreLcseRuntimeSnapshot() {} },
  '../execution/postcheck': { postcheckWorld: () => ({ ok: true, issues: [] }) },
  './domainEventJournal': {
    setDomainEventTransactionId() {},
    setDomainEventTransactionStatus: async () => {},
    reconcileDomainEventTransactions: async () => {},
    flushDomainEventJournal: async () => {},
    getDomainEventJournalSnapshot: () => [],
  },
  './turnSnapshotContract': {
    assertValidTurnSnapshot(snapshot) {
      for (const entity of Object.values(snapshot.characters?.ecsState || {})) {
        const character = entity?.components?.character;
        if (!character || character.gender === '女性' || character.gender === '女') continue;
        const equipment = character.equipment || {};
        const forbidden = ['情爱内衣', '情爱丝袜'].filter(slot => Object.prototype.hasOwnProperty.call(equipment, slot));
        if (forbidden.length) throw new Error(`非女性角色不得定义女性专属槽位：${forbidden.join('、')}`);
      }
    },
    selectLatestCommittedSnapshot: rows => rows.findLast(row => row.status === 'committed'),
  },
  '../stores/useInteractionStore': { useInteractionStore: interaction },
  '../domain/worldTickRuntime': { createEmptyWorldTickRuntimeState: () => ({}) },
  '../domain/professionQualificationAssessmentLedger': {
    createEmptyProfessionQualificationAssessmentLedgerV1: () => ({ schemaVersion: 1, revision: 0, records: [] }),
    validateProfessionQualificationAssessmentLedgerV1: () => [],
  },
  '../domain/professionBookStudyReceiptLedger': {
    createEmptyProfessionBookStudyReceiptLedgerV1: () => ({ schemaVersion: 1, revision: 0, records: [] }),
    validateProfessionBookStudyReceiptLedgerV1: () => [],
  },
};
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (Object.prototype.hasOwnProperty.call(stubs, request)) return stubs[request];
  return originalLoad.call(this, request, parent, isMain);
};
try {
  const source = fs.readFileSync(sourcePath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const serviceModule = new Module(sourcePath);
  serviceModule.filename = sourcePath;
  serviceModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
  serviceModule._compile(compiled, sourcePath);
  const { beginTurnTransaction, commitTurnTransaction, rollbackTurnTransaction, hasActiveTurnTransaction } = serviceModule.exports;
  const settlementSourcePath = path.resolve('services/dualCultivationSettlementService.ts');
  const settlementCompiled = ts.transpileModule(fs.readFileSync(settlementSourcePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const settlementModule = new Module(settlementSourcePath);
  settlementModule.filename = settlementSourcePath;
  settlementModule.paths = Module._nodeModulePaths(path.dirname(settlementSourcePath));
  settlementModule._compile(settlementCompiled, settlementSourcePath);
  const { settleCommittedDualCultivationScene } = settlementModule.exports;

  const appendStory = segment => { game.storyHistory = [...game.storyHistory, segment]; };
  const queueArchiveScene = (segment, participants = [id]) => archive.queuePendingSegment(segment, participants, game.gameTimeInHours);

  const first = await beginTurnTransaction('story');
  const scene1 = { id: 'scene-1', story: '第一轮剧情' };
  queueArchiveScene(scene1);
  appendStory(scene1);
  await commitTurnTransaction(first);
  assert.deepEqual(archive.segments.map(row => row.id), ['opening', 'scene-1']);

  const second = await beginTurnTransaction('interaction');
  const scene2 = { id: 'scene-2', story: '第二轮互动' };
  queueArchiveScene(scene2, [id, 'char-target']);
  appendStory(scene2);
  await commitTurnTransaction(second);
  assert.deepEqual(archive.segments.map(row => row.id), ['opening', 'scene-1', 'scene-2']);
  assert.deepEqual(archive.lastAppendContext.participantCharacterIdsBySegmentId['scene-2'], [id, 'char-target']);
  assert.equal(archive.lastAppendContext.worldTimeHoursBySegmentId['scene-2'], 10, 'scene time is captured at enqueue time rather than inferred after later updates');

  // GameStore only retains the latest 80 scenes, but the per-turn queue must
  // archive every scene produced by one long cruise action.
  const bulk = await beginTurnTransaction('cruise');
  const bulkScenes = Array.from({ length: 100 }, (_, index) => ({ id: `cruise-${index + 1}`, story: `巡航场景 ${index + 1}` }));
  for (const row of bulkScenes) queueArchiveScene(row, [id, `npc-${row.id}`]);
  game.storyHistory = [...game.storyHistory, ...bulkScenes].slice(-80);
  await commitTurnTransaction(bulk);
  assert.equal(archive.segments.filter(row => row.id.startsWith('cruise-')).length, 100, '100 queued cruise scenes must be archived even when GameStore retains only 80');
  assert.deepEqual(archive.lastAppendContext.participantCharacterIdsBySegmentId['cruise-100'], [id, 'npc-cruise-100']);
  assert.equal(archive.pendingSegments.length, 0, 'successful commit clears the per-turn queue');

  const third = await beginTurnTransaction('story');
  const scene3 = { id: 'scene-3', story: '第三轮待回滚剧情' };
  queueArchiveScene(scene3);
  appendStory(scene3);
  flushFailureCount = 1;
  await assert.rejects(commitTurnTransaction(third), /injected commit persistence failure/);
  await rollbackTurnTransaction(third);
  assert.deepEqual(archive.segments.map(row => row.id), ['opening', 'scene-1', 'scene-2', ...Array.from({ length: 100 }, (_, index) => `cruise-${index + 1}`)], 'rollback must truncate full transcript to snapshot cursor');
  assert.deepEqual(game.storyHistory.map(row => row.id), Array.from({ length: 80 }, (_, index) => `cruise-${index + 21}`), 'rollback must restore the exact 80-row UI window while the independent archive retains all 100 cruise scenes');
  assert.equal(hasActiveTurnTransaction(), false, 'completed rollback releases the transaction write context');
  assert.equal(turnHistory.snapshots.length, 3, 'rolled-back fourth transaction does not remain as a committed Undo entry');

  // PRE-11/V503: prove that a real outer cruise TurnTransaction rolls back
  // world time, Tick state, queued scenes and the append-only archive cursor
  // when a later daily slice fails after an earlier slice already mutated state.
  const cruiseBaselineTime = game.gameTimeInHours;
  const cruiseBaselineStory = structuredClone(game.storyHistory);
  const cruiseBaselineWorld = structuredClone(world.getState());
  const cruiseBaselineCursor = archive.cursor;
  const cruiseTransaction = await beginTurnTransaction('cruise');
  game.isStoryCruising = true;
  const cruiseAttempts = [];
  await assert.rejects(
    executeStoryCruiseTickPlan(planStoryCruiseTickSlices(49), 'v503-cruise-failure', async (slice, commandId) => {
      cruiseAttempts.push(commandId);
      game.gameTimeInHours += slice.hours;
      world.setState({
        ...world.getState(),
        worldEvents: [...world.getState().worldEvents, `cruise-event-${slice.index}`],
        worldTickRuntime: { ...world.getState().worldTickRuntime, lastCruiseCommandId: commandId },
      });
      const scene = { id: `v503-cruise-scene-${slice.index}`, story: `cruise slice ${slice.index}` };
      archive.queuePendingSegment(scene, [id], game.gameTimeInHours);
      appendStory(scene);
      if (slice.index === 1) throw new Error('injected-cruise-daily-tick-failure');
    }),
    /injected-cruise-daily-tick-failure/u,
  );
  assert.deepEqual(cruiseAttempts, [
    'world.advance:cruise:v503-cruise-failure:0',
    'world.advance:cruise:v503-cruise-failure:1',
  ], 'a failed daily Tick stops later cruise slices');
  await rollbackTurnTransaction(cruiseTransaction);
  assert.equal(game.gameTimeInHours, cruiseBaselineTime, 'failed cruise restores world time');
  assert.deepEqual(game.storyHistory, cruiseBaselineStory, 'failed cruise restores the GameStore scene window');
  assert.deepEqual(world.getState(), cruiseBaselineWorld, 'failed cruise restores world events and Tick runtime');
  assert.equal(archive.cursor, cruiseBaselineCursor, 'failed cruise restores the append-only archive cursor');
  assert.deepEqual(archive.pendingSegments, [], 'failed cruise discards uncommitted queued scenes');
  assert.equal(game.isStoryCruising, false, 'failed cruise clears the active cruise state through snapshot recovery');
  assert.equal(hasActiveTurnTransaction(), false, 'failed cruise releases the outer transaction lock');
  assert.equal(turnHistory.snapshots.length, 3, 'failed cruise leaves no committed Undo entry');

  // PRE-09/RES-06: the new physical Book binding ledger is part of the same
  // WorldStore Undo snapshot; a failed outer transaction must not leave a
  // binding row behind after the item-side work has been rolled back.
  const bindingLedgerBaseline = structuredClone(world.getState().professionBookItemBindingState);
  const bindingRollbackTransaction = await beginTurnTransaction('story');
  world.setState({ professionBookItemBindingState: {
    schemaVersion: 1, revision: 1, records: [{
      schemaVersion: 1, recordId: 'item.v372-binding@1', itemId: 'item.v372-binding',
      changeKind: 'bind', bindingVersion: 1, bookDefinitionId: 'book.v372-binding',
      bookDefinitionVersion: 1, professionDefinitionId: 'profession.v372-binding',
      professionDefinitionVersion: 1, bookLifecycleAtBinding: 'active',
      professionLifecycleAtBinding: 'active', itemFingerprint: '0123456789abcdef',
      actorCharacterId: id, createdAtWorldHours: game.gameTimeInHours,
    }],
  }});
  await rollbackTurnTransaction(bindingRollbackTransaction);
  assert.deepEqual(world.getState().professionBookItemBindingState, bindingLedgerBaseline,
    'failed item transaction restores the exact prior physical Book binding ledger');
  assert.equal(hasActiveTurnTransaction(), false, 'binding ledger rollback releases the transaction lock');
  assert.equal(turnHistory.snapshots.length, 3, 'rolled-back Book binding does not create an Undo entry');

  // PRE-09/RES-07-B: physical Tool binding history shares the same Undo boundary.
  const toolBindingLedgerBaseline = structuredClone(world.getState().professionToolItemBindingState);
  const toolBindingRollbackTransaction = await beginTurnTransaction('story');
  world.setState({ professionToolItemBindingState: {
    schemaVersion: 1, revision: 1, records: [{ testOnlyMutation: true }],
  } });
  await rollbackTurnTransaction(toolBindingRollbackTransaction);
  assert.deepEqual(world.getState().professionToolItemBindingState, toolBindingLedgerBaseline,
    'failed physical Tool binding mutation restores the exact prior append-only ledger');
  assert.equal(hasActiveTurnTransaction(), false, 'physical Tool binding rollback releases the transaction lock');
  assert.equal(turnHistory.snapshots.length, 3, 'rolled-back Tool binding does not create an Undo entry');

  // PRE-09/V522-02: completed Book-study receipts share the exact same
  // rollback boundary as the binding and character ability mutation.
  const bookStudyReceiptBaseline = structuredClone(world.getState().professionBookStudyReceiptLedger);
  const bookStudyReceiptRollbackTransaction = await beginTurnTransaction('story');
  world.setState({ professionBookStudyReceiptLedger: {
    schemaVersion: 1, revision: 1, records: [{ testOnlyMutation: true }],
  } });
  await rollbackTurnTransaction(bookStudyReceiptRollbackTransaction);
  assert.deepEqual(world.getState().professionBookStudyReceiptLedger, bookStudyReceiptBaseline,
    'failed Book-study transaction restores the exact prior append-only receipt ledger');
  assert.equal(hasActiveTurnTransaction(), false, 'Book-study receipt rollback releases the transaction lock');
  assert.equal(turnHistory.snapshots.length, 3, 'rolled-back Book-study receipt does not create an Undo entry');

  // PRE-09/V519-01: all seven versioned Profession catalogs share the
  // same rollback boundary. A failed mutation must restore every catalog,
  // not leave a new active definition visible after the command is rolled back.
  const professionCatalogFields = [
    'professionDefinitionLibrary', 'professionQualificationLibrary', 'professionCourseLibrary',
    'professionBookLibrary', 'professionToolLibrary', 'professionFacilityLibrary',
    'professionJobProfileLibrary',
  ];
  const professionCatalogBaseline = Object.fromEntries(professionCatalogFields.map(field =>
    [field, structuredClone(world.getState()[field])]));
  const professionCatalogTransaction = await beginTurnTransaction('story');
  world.setState(Object.fromEntries(professionCatalogFields.map(field =>
    [field, { ...structuredClone(world.getState()[field]), revision: world.getState()[field].revision + 1 }])));
  await rollbackTurnTransaction(professionCatalogTransaction);
  for (const field of professionCatalogFields) {
    assert.deepEqual(world.getState()[field], professionCatalogBaseline[field],
      `failed Profession catalog command restores ${field} to its exact pre-transaction revision/history`);
  }
  assert.equal(hasActiveTurnTransaction(), false, 'Profession catalog rollback releases the transaction lock');
  assert.equal(turnHistory.snapshots.length, 3, 'rolled-back Profession catalog mutation does not create an Undo entry');

  const issuerRegistryBaseline = structuredClone(world.getState().professionQualificationIssuerRegistry);
  const issuerRegistryTransaction = await beginTurnTransaction('story');
  world.setState({ professionQualificationIssuerRegistry: {
    schemaVersion: 1, revision: 1, records: [{ testOnlyMutation: true }],
  } });
  await rollbackTurnTransaction(issuerRegistryTransaction);
  assert.deepEqual(world.getState().professionQualificationIssuerRegistry, issuerRegistryBaseline,
    'failed issuer accreditation mutation restores the exact append-only registry history');
  assert.equal(hasActiveTurnTransaction(), false, 'issuer registry rollback releases the transaction lock');
  assert.equal(turnHistory.snapshots.length, 3, 'rolled-back issuer registry mutation does not create an Undo entry');

  const assessmentLedgerBaseline = structuredClone(world.getState().professionQualificationAssessmentLedger);
  const assessmentLedgerTransaction = await beginTurnTransaction('story');
  world.setState({ professionQualificationAssessmentLedger: {
    schemaVersion: 1, revision: 1, records: [{ testOnlyMutation: true }],
  } });
  await rollbackTurnTransaction(assessmentLedgerTransaction);
  assert.deepEqual(world.getState().professionQualificationAssessmentLedger, assessmentLedgerBaseline,
    'failed qualification assessment mutation restores the exact append-only assessment history');
  assert.equal(hasActiveTurnTransaction(), false, 'assessment ledger rollback releases the transaction lock');
  assert.equal(turnHistory.snapshots.length, 3, 'rolled-back assessment ledger mutation does not create an Undo entry');

  // PRE-04/V504: exercise the extracted production settlement service inside
  // the same real TurnTransaction boundary. The second Character write fails
  // after the protagonist write succeeded; rollback must restore both EPs.
  const femaleId = 'char_87654321';
  ecsCurrent[id].components.character = {
    ...ecsCurrent[id].components.character,
    entityVersion: 2,
    combatStats: { cultivationEP: 100, cultivationLevel: { tier: 1, subTier: 0 } },
  };
  ecsCurrent[femaleId] = {
    id: femaleId,
    components: { character: {
      characterId: femaleId, name: '女性 NPC', gender: '女性', entityVersion: 7, lifeStatus: 'alive',
      combatStats: { cultivationEP: 50, cultivationLevel: { tier: 1, subTier: 0 } },
    } },
  };
  const scenePlan = {
    rulesetId: 'dual-cultivation-scene-v1', durationHours: 2, femaleAverageCharm: 80, protagonistCharm: 50,
    protagonist: { characterId: id, baselinePassiveCultivationEpPerHour: 0.1, totalEpPerHour: 2 },
    participants: [{ characterId: femaleId, baselinePassiveCultivationEpPerHour: 0.2, totalEpPerHour: 3 }],
  };
  const beforeFailedSettlement = structuredClone(ecsCurrent);
  const failedSettlementTransaction = await beginTurnTransaction('story');
  failAuthoritativeCharacterId = femaleId;
  await assert.rejects(
    settleCommittedDualCultivationScene('v504-failed-scene', scenePlan),
    /injected-dual-cultivation-character-write-failure/u,
  );
  assert.deepEqual(characterWriteCalls.slice(-2).map(row => row.characterId), [id, femaleId],
    'the authoritative settlement writes protagonist then the selected female NPC');
  assert.deepEqual(characterWriteCalls.slice(-2).map(row => row.commandId), [
    `dual-cultivation:scene:v504-failed-scene:${id}`,
    `dual-cultivation:scene:v504-failed-scene:${femaleId}`,
  ], 'each participant has a stable scene+CharacterId child command key');
  await rollbackTurnTransaction(failedSettlementTransaction);
  failAuthoritativeCharacterId = null;
  assert.deepEqual(ecsCurrent, beforeFailedSettlement,
    'failure on the second participant rolls back the first participant EP write and all entity versions');
  assert.equal(hasActiveTurnTransaction(), false, 'failed dual-cultivation settlement releases the transaction lock');

  const successfulSettlementTransaction = await beginTurnTransaction('story');
  const settlementResult = await settleCommittedDualCultivationScene('v504-success-scene', scenePlan);
  assert.deepEqual(settlementResult.entries.map(row => [row.characterId, row.beforeEp, row.afterEp]), [
    [id, 100, 103.8], [femaleId, 50, 55.6],
  ], 'scene-only additional EP is applied after passive baseline without replacing the authoritative total');
  assert.deepEqual(characterWriteCalls.slice(-2).map(row => row.expectedEntityVersion), [2, 7],
    'authoritative writes are guarded by the captured Character entity versions');
  await commitTurnTransaction(successfulSettlementTransaction);
  assert.equal(hasActiveTurnTransaction(), false, 'successful settlement commits and releases the transaction lock');

  // PRE-05/V525-01: exercise the production Undo transaction boundary with a
  // malformed persisted snapshot. The whole snapshot must be rejected before
  // ECS or any other live store is replaced; the restoring checkpoint remains
  // available for correction/retry rather than accepting writes on top of it.
  ecsCurrent[id].components.character.gender = '男性';
  ecsCurrent[id].components.character.equipment = {};
  const invalidUndoId = await beginTurnTransaction('story');
  const invalidUndoSnapshot = turnHistory.snapshots.find(row => row.id === invalidUndoId);
  assert.ok(invalidUndoSnapshot?.characters?.ecsState, 'Undo transaction must capture the authoritative character ECS snapshot');
  const snapshotMale = Object.values(invalidUndoSnapshot.characters.ecsState)
    .map(entity => entity.components?.character).find(character => character?.characterId === id);
  assert.ok(snapshotMale, 'snapshot must contain the non-female protagonist identity');
  snapshotMale.gender = '男性';
  snapshotMale.equipment = { '情爱内衣': null, '情爱丝袜': null };
  const beforeRejectedUndoEcs = structuredClone(ecsCurrent);
  const beforeRejectedUndoGame = {
    gamePhase: game.gamePhase, storyHistory: structuredClone(game.storyHistory),
    gameTimeInHours: game.gameTimeInHours, startYear: game.startYear,
    lastNpcUpdateInHours: game.lastNpcUpdateInHours, worldVersion: game.worldVersion,
    isStoryCruising: game.isStoryCruising, isLoading: game.isLoading,
  };
  const beforeRejectedUndoWorld = structuredClone(world.getState());
  await assert.rejects(
    rollbackTurnTransaction(invalidUndoId),
    /不得定义女性专属槽位/u,
    'real rollback must reject an injected null-valued female-only slot before applying the snapshot',
  );
  assert.deepEqual(ecsCurrent, beforeRejectedUndoEcs,
    'malformed Undo snapshot must not replace or partially mutate canonical ECS');
  assert.deepEqual({
    gamePhase: game.gamePhase, storyHistory: game.storyHistory,
    gameTimeInHours: game.gameTimeInHours, startYear: game.startYear,
    lastNpcUpdateInHours: game.lastNpcUpdateInHours, worldVersion: game.worldVersion,
    isStoryCruising: game.isStoryCruising, isLoading: game.isLoading,
  }, beforeRejectedUndoGame, 'malformed Undo snapshot must not mutate GameStore');
  assert.deepEqual(world.getState(), beforeRejectedUndoWorld,
    'malformed Undo snapshot must not mutate WorldStore');
  assert.equal(turnHistory.snapshots.find(row => row.id === invalidUndoId)?.status, 'restoring',
    'failed restore retains the durable restoring checkpoint for recovery');
  assert.equal(hasActiveTurnTransaction(), true,
    'failed restore keeps the transaction write lock until the checkpoint is repaired/retried');
  delete snapshotMale.equipment['情爱内衣'];
  delete snapshotMale.equipment['情爱丝袜'];
  await rollbackTurnTransaction(invalidUndoId);
  assert.deepEqual(ecsCurrent, beforeRejectedUndoEcs,
    'retrying the corrected checkpoint restores the exact canonical ECS image');
  assert.equal(hasActiveTurnTransaction(), false,
    'successful retry releases the retained Undo recovery lock');

  // PRE-09/V532-02: every authoritative TurnTransaction commit checks the
  // world-unique profession/ability invariant before append-only archive side effects.
  const uniqueProfessionDefinition = {
    id: 'profession.v532.world-unique',
    displayName: '唯一职业',
    uniquenessPolicy: {
      scope: 'world-unique',
      uniqueKey: 'profession.v532.world-unique',
      uniqueAbilityDefinitionIds: ['ability.v532.world-unique'],
    },
  };
  professionDefinitions = [uniqueProfessionDefinition];
  const beforeUniqueProfessionEcs = structuredClone(ecsCurrent);
  const uniqueProfessionTransaction = await beginTurnTransaction('story');
  ecsCurrent[id].components.character.skills = [{ id: 'ability.v532.world-unique' }];
  const duplicateOwnerId = 'char_v532_othernpc0001';
  ecsCurrent[duplicateOwnerId] = {
    id: duplicateOwnerId,
    components: { character: {
      characterId: duplicateOwnerId, name: '唯一能力重复者',
      skills: [{ id: 'ability.v532.world-unique' }], professions: [],
    } },
  };
  await assert.rejects(
    commitTurnTransaction(uniqueProfessionTransaction),
    /PROFESSION_UNIQUENESS_WORLD_UNIQUE_MULTIPLE_OWNERS/u,
    'transaction commit must reject duplicate world-unique ability ownership',
  );
  await rollbackTurnTransaction(uniqueProfessionTransaction);
  assert.deepEqual(ecsCurrent, beforeUniqueProfessionEcs,
    'failed uniqueness postcondition must roll back every Character write before the next turn');
  professionDefinitions = [];

  console.log('PRE-04/V504 dual-cultivation settlement: authoritative per-Character writes, stable child keys, EP readback and second-participant failure rollback — PASS.');
  console.log('PRE-11/V503 cruise transaction recovery: failed second daily Tick stops the plan and restores world time, Tick state, GameStore, archive cursor, pending scenes and transaction lock.');
  console.log('V372 real turnTransaction lifecycle: archive append, 80-row UI window, participant evidence and commit-failure rollback pass.');
} finally {
  Module._load = originalLoad;
}
