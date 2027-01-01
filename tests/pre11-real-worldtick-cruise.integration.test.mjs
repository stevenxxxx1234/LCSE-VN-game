import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Module from 'node:module';
import { mkdirSync } from 'node:fs';
import esbuild from 'esbuild';

mkdirSync('.test-build', { recursive: true });
await esbuild.build({
  entryPoints: ['domain/techniqueRules.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: '.test-build/pre11-techniqueRules.cjs',
});
await esbuild.build({
  entryPoints: ['domain/characterRuntimeExtensions.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: '.test-build/pre11-characterRuntimeExtensions.cjs',
});
await esbuild.build({
  entryPoints: ['domain/worldTickRuntime.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: '.test-build/pre11-worldTickRuntime.cjs',
});
await esbuild.build({
  entryPoints: ['services/abilityService.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: '.test-build/pre11-abilityService.cjs',
  external: ['../stores/*', './authoritativeMutation', './ecsManager', './authoritativeRelationshipService', './actionHandler'],
});
await esbuild.build({
  entryPoints: ['services/actionHandler.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: '.test-build/pre11-actionHandler.cjs',
  external: [
    '../stores/*',
    './dualCultivationSettlementService',
    './turnTransaction',
    './authoritativeMutation',
    './persistentStorage',
    './authoritativeCharacterService',
    './characterLifecycle',
    './aiService',
    './validatorService',
    './eventBus',
    './abilityService',
    './npcJobSearchService',
    './npcJobApplicationService',
    './npcJobEmployerReviewService',
    './characterImageService',
    './ttsService',
    './speechGenerationStatus',
    './templateApplier',
    './blueprints',
    './storyArchiveRepository',
  ],
});

let current = null;
let activeTransactionId = null;
let transactionSequence = 0;

function createCharacter({
  characterId, name, gender, annualSalary, annualIncome = 0,
  affinities = [], npcAgent, preferencesText = '', age = 20, enlightenmentAptitudeTier = 0,
}) {
  const character = {
    characterId, entityVersion: 1, name, gender, lifeStatus: 'alive',
    age, ageInDays: age * 365, lifespanBonusDays: 0,
    charm: gender === '男性' ? 100 : 35,
    description: `${name}是一名持续生活与成长的世界角色。`,
    personalityTraitsText: '稳重、谨慎、重视长期目标。',
    preferences: { text: preferencesText },
    affinities, relationships: [],
    professions: annualSalary > 0 ? [{
      professionId: 'profession_pre11_craft01',
      professionName: '工匠',
      annualSalary,
      employerFactionId: 'faction_pre11_employer01',
      employerName: '长风工坊',
      contractStatus: 'active',
      salaryLastSettledAtHours: 0,
      salaryFractionalRemainder: 0,
    }] : [],
    assets: {
      currency: 0,
      realEstate: annualIncome > 0 ? [{
        id: `property_${characterId}`,
        name: '稳定收益物业',
        annualIncome,
      }] : [],
      ledger: [],
      incomeAccrualRemainder: 0,
    },
    combatStats: {
      cultivationLevel: { tier: 1, subTier: 1, name: '练气一层' },
      enlightenment: { tier: 1, subTier: 1, name: '悟性一层' },
      spirit: { tier: 1, subTier: 1, name: '灵识一层' },
      cultivationAptitude: { tier: 5 },
      spiritAptitude: { tier: 5 },
      // The zero-tier enlightenment aptitude suppresses the independent insight-goal branch in this focused fixture; the owned book declares no minimum-aptitude gate.
      enlightenmentAptitude: { tier: enlightenmentAptitudeTier },
      strengthAptitude: { tier: 5 },
      agilityAptitude: { tier: 5 },
      constitutionAptitude: { tier: 5 },
      goldAffinityAptitude: { tier: 5 },
      woodAffinityAptitude: { tier: 5 },
      waterAffinityAptitude: { tier: 5 },
      fireAffinityAptitude: { tier: 5 },
      earthAffinityAptitude: { tier: 5 },
      windAffinityAptitude: { tier: 5 },
      thunderAffinityAptitude: { tier: 5 },
      cultivationEP: 100,
      spiritEP: 100,
      enlightenmentEP: 100,
    },
    combatResources: { currentSkillEnergy: 0, maxSkillEnergy: 1000 },
    skills: [], abilities: [], activeTechniqueLoadout: [],
    equipment: {}, inventory: [], npcAgent,
  };
  return { ...character, ...characterRuntimeExtensions.projectCharacterRuntimeExtensions(character, character, 0) };
}

function createHarness(label) {
  const protagonistId = 'char_pre11_protagonist01';
  const femaleNpcId = 'char_pre11_female_npc01';
  const employer = {
    id: 'faction_pre11_employer01',
    name: '长风工坊',
    tier: 1,
    description: '用于验证长期工资结算的普通雇主组织。',
    leader: '工坊负责人',
    members: [protagonistId, femaleNpcId],
    assets: { currency: 1_000_000, ledger: [] },
    diplomacy: {},
  };
  const country = {
    id: 'country_pre11_01',
    name: '东洲',
    description: 'PRE-11 deterministic world-tick fixture',
    cities: [
      { id: 'city_pre11_work01', name: '临江城', description: 'PRE-11 work-attendance fixture city', factions: [] },
      { id: 'city_pre11_social01', name: '青岚城', description: 'PRE-11 NPC social-encounter fixture city', factions: [] },
    ],
    factions: [employer],
  };
  const protagonist = createCharacter({
    characterId: protagonistId, name: '主角甲', gender: '男性',
    annualSalary: 1200, annualIncome: 3650, age: 20,
  });
  const femaleNpc = createCharacter({
    characterId: femaleNpcId, name: '女NPC乙', gender: '女性',
    annualSalary: 600,
    affinities: [{ targetName: protagonist.name, affinityValue: 0, state: '中立' }],
    preferencesText: '喜欢强大的男性',
    age: 22,
    npcAgent: {
      schemaVersion: 1,
      revision: 0,
      goals: [{
        id: 'goal_pre11_observe01',
        type: 'explore',
        description: '观察世界变化并保持日常生活。',
        priority: 1,
        createdAtHours: 0,
        status: 'active',
      }],
      memories: [],
      lastDecisionAtHours: 0,
      currentIntent: 'wait',
    },
  });

  const insightNpcId = 'char_pre11_insight_npc01';
  const insightNpc = createCharacter({
    characterId: insightNpcId, name: '悟道NPC丙', gender: '男性', age: 24,
    enlightenmentAptitudeTier: 4,
  });
  // Pre-own a fully mastered ordinary main-heart method. It removes the first
  // insight option without creating a new practice goal, so the tested insight
  // is the spirit-technique template's default mode/scope path.
  insightNpc.professions = [{
    id: 'profession_pre11_insight01', name: '研究员', professionId: 'profession_pre11_insight01',
    professionName: '研究员', annualSalary: 0, contractStatus: 'active',
  }];
  insightNpc.skills = [{
    id: 'skill_pre11_insight_known_heart01', name: '已掌握的主修心法',
    category: 'technique', subCategory: '主修心法', tier: 1, qualityTier: 1,
    proficiency: 100, progressionModelVersion: 2, potentialTier: 1,
    masteryRealm: 5, creditedUseCount: 0, uses: 0, requiresCultivation: true, source: '书籍',
    sourceBookIds: [], learningSources: [],
    effectProfile: techniqueRules.createTechniqueEffectProfile({
      category: 'technique', subCategory: '主修心法', tier: 1, qualityTier: 1, proficiency: 100,
    }),
  }];

  const practiceNpcId = 'char_pre11_practice_npc01';
  const practiceNpc = createCharacter({
    characterId: practiceNpcId, name: '修炼NPC丁', gender: '男性', age: 26,
    enlightenmentAptitudeTier: 0,
  });
  practiceNpc.professions = [{
    id: 'profession_pre11_practice01', professionId: 'profession_pre11_practice01',
    name: '研究员', professionName: '研究员', annualSalary: 0, contractStatus: 'active',
    salaryLastSettledAtHours: 0, salaryFractionalRemainder: 0,
  }];
  practiceNpc.skills = [{
    id: 'skill_pre11_practice_heart01', name: '基础长青心法',
    category: 'technique', subCategory: '主修心法', tier: 1, subTier: 1,
    currentEP: 0, qualityTier: 1, proficiency: 0,
    progressionModelVersion: 2, potentialTier: 3, masteryRealm: 1, creditedUseCount: 0,
    uses: 0, requiresCultivation: true, source: '书籍',
    sourceBookIds: [], learningSources: [], elementalAffinity: [],
    effectMode: 'state', effectScope: 'cultivation',
    effectProfile: techniqueRules.createTechniqueEffectProfile({
      category: 'technique', subCategory: '主修心法', tier: 1, qualityTier: 1, proficiency: 0,
    }),
  }];

  const socialActorId = 'char_pre11_social_actor01';
  const socialTargetId = 'char_pre11_social_target01';
  const socialActor = createCharacter({
    characterId: socialActorId, name: '社交NPC戊', gender: '男性', age: 28,
    enlightenmentAptitudeTier: 0,
    npcAgent: {
      schemaVersion: 1, revision: 0,
      goals: [{
        id: 'goal_pre11_socialize01', type: 'socialize',
        description: '与同城人物建立普通相识并维持日常社交。',
        priority: 90, createdAtHours: 0, status: 'active',
      }],
      memories: [], lastDecisionAtHours: 0,
      currentIntent: { goalId: 'goal_pre11_socialize01', action: 'wait', decidedAtHours: 0 },
    },
  });
  socialActor.location = { countryName: '东洲', cityName: '青岚城' };
  const socialTarget = createCharacter({
    characterId: socialTargetId, name: '社交NPC己', gender: '男性', age: 29,
    enlightenmentAptitudeTier: 0,
  });
  socialTarget.location = { countryName: '东洲', cityName: '青岚城' };

  // This long-span acceptance also exercises the real V20.71 work-attendance
  // service through the production WorldTick path. One valid shift exists each day;
  // attendance must never imply production output or wage settlement.
  femaleNpc.location = { countryName: '东洲', cityName: '临江城' };
  femaleNpc.skills = [{
    id: 'skill_pre11_tailor01', name: '裁缝', type: '生活', tier: 1, subTier: 1, currentEP: 0,
    category: 'life_profession', subCategory: '制造与工艺',
  }];
  femaleNpc.professions = [{
    id: 'profession_pre11_craft01', professionId: 'profession_pre11_craft01',
    name: '工匠', professionName: '工匠', tier: 1, annualSalary: 600,
    employerFactionId: 'faction_pre11_employer01', employerName: '长风工坊',
    jobOpeningId: 'opening_pre11_craft01', linkedSkillId: 'skill_pre11_tailor01',
    linkedSkillCategory: 'life_profession', linkedSkillSubCategory: '制造与工艺',
    contractStatus: 'active', salaryLastSettledAtHours: 0, salaryFractionalRemainder: 0,
    schedule: { blocks: [{
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startHour: 0, endHour: 23, activity: '工作',
      location: { countryName: '东洲', cityName: '临江城' },
    }] },
  }];

  const h = {
    label, protagonistId, femaleNpcId, insightNpcId, practiceNpcId, socialActorId, socialTargetId,
    characters: [protagonist, femaleNpc, insightNpc, practiceNpc, socialActor, socialTarget],
    workAttendanceReceiptIds: new Set(), workShiftInvocations: [],
    bookStudyInvocations: [], bookStudyMemoryIds: new Set(), bookStudyMemoryOwners: new Map(),
    practiceInvocations: [], practiceResults: [], practiceMemoryIds: new Set(),
    socialEncounterInvocations: [], socialEncounterResults: [], socialMemoryIds: new Set(), socialTimelineReceiptIds: new Set(),
    insightInvocations: [], insightResults: [], insightMemoryIds: new Set(),
    archiveSegments: [], worldAdvanceCount: 0, worldAdvanceCommandIds: [],
    relationshipSyncCount: 0, flushCount: 0, aiCruiseCalls: 0,
    aiProfileCalls: 0, beginCount: 0, commitCount: 0, rollbackCount: 0,
    events: [],
  };

  h.gameState = {
    gameTimeInHours: 0, worldVersion: 0, startYear: 1000,
    storyHistory: [], isStoryCruising: false, isLoading: false,
    _advanceTime(hours) { h.gameState.gameTimeInHours += hours; },
    // handleStoryCruiseAction destructures these actions from getState(); keep
    // them receiver-independent just like Zustand action closures.
    _setLoading(value) { h.gameState.isLoading = Boolean(value); },
    _setStoryCruising(value) { h.gameState.isStoryCruising = Boolean(value); },
    _addStorySegment(segment) { h.gameState.storyHistory.push(segment); },
    _setError(error) { h.gameState.lastError = error; },
    clearError() { h.gameState.lastError = null; },
    _setLastNpcUpdate(value) { h.gameState.lastNpcUpdate = value; },
    _addWorldEvent(event) { h.gameState.worldEvents = [...(h.gameState.worldEvents || []), event]; },
  };

  h.characterState = {
    get characters() { return h.characters; },
    version: 0,
    protagonistId,
    getAllCharacters: () => h.characters.slice(),
    getProtagonist: () => h.characters.find(row => row.characterId === protagonistId) || null,
    getFollowedNPCs: () => [],
    getCharacterById: id => h.characters.find(row => row.characterId === id) || null,
    getCharacterByName: name => h.characters.find(row => row.name === name) || null,
    sanitizeAndCalculateStats: character => character,
    _internal_updateCharacter(idOrName, update) {
      const index = h.characters.findIndex(row =>
        row.characterId === idOrName || row.name === idOrName);
      if (index < 0) throw new Error(`PRE-11 fixture cannot resolve character: ${idOrName}`);
      const currentRow = h.characters[index];
      const patch = typeof update === 'function' ? update(currentRow) : update;
      const next = {
        ...currentRow, ...(patch || {}),
        entityVersion: (Number(currentRow.entityVersion) || 0) + 1,
      };
      h.characters[index] = next;
      for (const entry of next.activityTimeline?.entries || []) {
        if (entry.sourceRef?.startsWith('npc-social:')) h.socialTimelineReceiptIds.add(entry.sourceRef);
      }
      for (const memory of next.npcAgent?.memories || []) {
        if (memory.id?.startsWith('memory:npc-social:')) h.socialMemoryIds.add(memory.id);
      }
      return next;
    },
  };

  h.worldState = {
    countries: [country],
    worldEvents: [],
    worldTickRuntime: worldTickRuntime.createEmptyWorldTickRuntimeState(),
    techniqueLibrary: [],
    _internal_setCountries(countries) { this.countries = countries; },
    _internal_processWorldTickRuntime(input) {
      const processed = worldTickRuntime.processWorldTickRuntime(this.worldTickRuntime, {
        ...input,
        resolveActor: actorId => current.characters.some(row => row.characterId === actorId) ? 'TRUE' : 'FALSE',
        resolveEvidence: refs => refs.length === 0 ? 'TRUE' : 'UNKNOWN',
      });
      this.worldTickRuntime = processed.state;
      return processed.summary;
    },
    async scheduleWorldTask(input) {
      const transition = worldTickRuntime.enqueueWorldScheduledTask(this.worldTickRuntime, input);
      this.worldTickRuntime = transition.state;
      return { taskId: transition.task.taskId, status: transition.task.status,
        taskVersion: transition.task.taskVersion, idempotentReplay: transition.idempotentReplay };
    },
    _internal_transitionReadyWorldTask(input) {
      const transition = worldTickRuntime.transitionReadyWorldScheduledTask(this.worldTickRuntime, input);
      this.worldTickRuntime = transition.state;
      return { taskId: transition.task.taskId, status: transition.task.status,
        taskVersion: transition.task.taskVersion, ...(transition.event ? { event: transition.event } : {}) };
    },
  };

  h.relationState = {
    edges: [],
    getEdge(a, b) {
      return this.edges.find(edge =>
        (edge.a === a && edge.b === b) || (edge.a === b && edge.b === a)) || null;
    },
    upsertEdge(a, b, patch = {}) {
      const [left, right] = a.localeCompare(b) <= 0 ? [a, b] : [b, a];
      let edge = this.edges.find(row => row.a === left && row.b === right);
      if (!edge) {
        edge = { a: left, b: right, aToB: 0, bToA: 0, tags: [], met: false, sources: [] };
        this.edges.push(edge);
      }
      Object.assign(edge, patch);
      return edge;
    },
    setAffinityProjection(from, to, value) {
      const edge = this.getEdge(from, to);
      if (!edge) throw new Error('PRE-11 relation edge must exist before affinity projection');
      if (edge.a === from) edge.aToB = value;
      else edge.bToA = value;
      return edge;
    },
    setState(patch) { Object.assign(this, patch); },
  };

  h.settingsState = {
    aiConfig: { platform: 'test', config: {} },
    storyDirectives: '', isNsfw: false, webSearchEnabled: false,
  };
  h.journalState = { getTrackedGoal: () => null, setGoalsAndRumors: () => undefined };
  h.interactionState = { interactionTargets: [], storyInteractionTargets: [] };
  h.storyArchiveState = {
    queuePendingSegment: async segment => { h.archiveSegments.push(segment); },
  };
  h.inventoryState = { inventory: [], items: [] };
  h.characterInventoryState = { inventories: { [femaleNpcId]: [structuredClone(npcBookStudyItem)] }, items: [] };
  h.systemInventoryState = { inventory: [], items: [] };
  h.worldEventState = { events: [] };
  h.npcAgentState = { agents: [] };
  h.eroticState = { cards: [] };
  return h;
}

const useGameStore = { getState: () => current.gameState };
const useCharacterStore = {
  getState: () => current.characterState,
  setState(updater) {
    const patch = typeof updater === 'function' ? updater(current.characterState) : updater;
    Object.assign(current.characterState, patch || {});
  },
};
const useWorldStore = {
  getState: () => current.worldState,
  setState(patch) {
    const next = typeof patch === 'function' ? patch(current.worldState) : patch;
    Object.assign(current.worldState, next || {});
  },
};
const useRelationStore = { getState: () => current.relationState };
const useSettingsStore = { getState: () => current.settingsState };
const useJournalStore = { getState: () => current.journalState };
const useInteractionStore = { getState: () => current.interactionState };
const useStoryArchiveStore = { getState: () => current.storyArchiveState };
const applyStorePatch = (state, updater) => {
  const patch = typeof updater === 'function' ? updater(state) : updater;
  Object.assign(state, patch || {});
};
const useInventoryStore = {
  getState: () => current.inventoryState,
  setState: updater => applyStorePatch(current.inventoryState, updater),
};
const useCharacterInventoryStore = {
  getState: () => current.characterInventoryState,
  setState: updater => applyStorePatch(current.characterInventoryState, updater),
};
const useSystemInventoryStore = {
  getState: () => current.systemInventoryState,
  setState: updater => applyStorePatch(current.systemInventoryState, updater),
};
const useWorldEventStore = { getState: () => current.worldEventState };
const useNpcAgentStore = { getState: () => current.npcAgentState };
const useEroticStatusStore = { getState: () => current.eroticState };

const storeModules = {
  useGameStore: { useGameStore },
  useCharacterStore: { useCharacterStore },
  useWorldStore: { useWorldStore },
  useRelationStore: { useRelationStore },
  useSettingsStore: { useSettingsStore },
  useJournalStore: { useJournalStore },
  useInteractionStore: { useInteractionStore },
  useStoryArchiveStore: { useStoryArchiveStore },
  useInventoryStore: { useInventoryStore },
  useCharacterInventoryStore: { useCharacterInventoryStore },
  useSystemInventoryStore: { useSystemInventoryStore },
  useWorldEventStore: { useWorldEventStore },
  useNpcAgentStore: { useNpcAgentStore },
  useEroticStatusStore: {
    useEroticStatusStore,
    createEmptyEroticCard: () => ({}),
    buildCardFromCharacter: () => ({}),
    mergeCardFromSceneText: () => ({}),
  },
};

const noop = async () => ({ success: true });
const genericModule = new Proxy({}, {
  get(_target, property) {
    if (property === '__esModule') return true;
    return noop;
  },
});

const aiService = {
  async generateStoryCruiseGameData() {
    current.aiCruiseCalls += 1;
    const protagonist = current.characters.find(row => row.characterId === current.protagonistId);
    return {
      protagonist: {
        characterId: protagonist.characterId,
        name: protagonist.name,
        gender: protagonist.gender,
        description: protagonist.description,
        personalityTraitsText: protagonist.personalityTraitsText,
        preferencesText: protagonist.preferences?.text || '',
      },
      storySegments: [{
        story: `${current.label}模拟期间，主角持续修行并与世界保持联系。`,
        choices: ['继续'],
        interactionChoices: [],
        charactersInScene: [],
        itemsInScene: [],
        affinityChanges: [],
        relationshipChanges: [],
      }],
    };
  },
  async fetchUpdatedCharacterInfo(character) {
    current.aiProfileCalls += 1;
    return {
      description: character.description || '',
      personalityTraitsText: character.personalityTraitsText || '',
      preferencesText: character.preferences?.text || '',
      relationshipStatusText: character.relationshipStatusText || '',
    };
  },
  async generateGoalsAndRumors() { return { goals: [], rumors: [] }; },
  async generateWorldEvents() { return []; },
};

const storyArchiveRepository = {
  async getActiveStoryArchiveManifest() { return { activeGenerationId: 'pre11-test-generation' }; },
  async getStoryArchiveEntriesByCharacter() { return []; },
};

const ecsManager = {
  getComponent(identifier) {
    return current.characters.find(row => row.characterId === identifier || row.name === identifier) || null;
  },
  updateComponent(identifier, _componentName, next) {
    const index = current.characters.findIndex(row => row.characterId === identifier || row.name === identifier);
    if (index < 0) throw new Error(`PRE-11 ECS adapter cannot resolve character: ${identifier}`);
    current.characters[index] = next;
    for (const entry of next.activityTimeline?.entries || []) {
      if (entry.sourceRef?.startsWith('npc-social:')) current.socialTimelineReceiptIds.add(entry.sourceRef);
    }
    for (const memory of next.npcAgent?.memories || []) {
      if (memory.id?.startsWith('memory:npc-work-shift:')) current.workAttendanceReceiptIds.add(memory.id);
      if (memory.id?.startsWith('memory:npc-book-study:')) { current.bookStudyMemoryIds.add(memory.id); current.bookStudyMemoryOwners.set(memory.id, next.characterId); }
      if (memory.id?.startsWith('memory:npc-practice:')) current.practiceMemoryIds.add(memory.id);
      if (memory.id?.startsWith('memory:npc-social:')) current.socialMemoryIds.add(memory.id);
      if (memory.id?.startsWith('memory:npc-insight:')) current.insightMemoryIds.add(memory.id);
    }
    return next;
  },
};

const serviceModules = {
  './ecsManager': { ecsManager },
  './authoritativeRelationshipService': {
    async markCharactersAsMet(names) {
      const uniqueNames = [...new Set((names || []).map(name => String(name || '').trim()).filter(Boolean))].sort();
      if (uniqueNames.length < 2) return;
      const mutation = serviceModules['./authoritativeMutation'];
      await mutation.executeAuthoritativeMutation({
        mode: 'story', commandType: 'relationship.set', actorId: 'system',
        commandId: `relationship.meet:${current.gameState.worldVersion}:${uniqueNames.join('|')}`,
        origin: 'relationship:characters-met', parameters: { names: uniqueNames },
        mutate: () => {
          const eligible = current.characterState.getAllCharacters().filter(character => uniqueNames.includes(character.name));
          if (eligible.length < 2) return { metPairs: 0 };
          for (let i = 0; i < eligible.length; i += 1) {
            for (let j = i + 1; j < eligible.length; j += 1) {
              const a = eligible[i], b = eligible[j];
              for (const [character, target] of [[a, b], [b, a]]) {
                const live = current.characterState.getAllCharacters().find(row => row.characterId === character.characterId);
                if (!live) throw new Error('PRE-11 social relation adapter lost a Character');
                if (!(live.affinities || []).some(row => row.targetName === target.name)) {
                  current.characterState._internal_updateCharacter(live.characterId, {
                    affinities: [...(live.affinities || []), { targetName: target.name, affinityValue: 0, state: '中立' }],
                  });
                }
              }
              current.relationState.upsertEdge(a.name, b.name, { met: true, sources: ['meet'] });
            }
          }
          return { metPairs: eligible.length * (eligible.length - 1) / 2 };
        },
      });
    },
  },
  './turnTransaction': {
    async beginTurnTransaction() {
      if (activeTransactionId) throw new Error('PRE-11 test transaction already active');
      activeTransactionId = `pre11-turn-${++transactionSequence}`;
      current.beginCount += 1;
      return activeTransactionId;
    },
    async commitTurnTransaction(id) {
      if (id !== activeTransactionId) throw new Error('PRE-11 transaction commit identity mismatch');
      activeTransactionId = null;
      current.commitCount += 1;
      return { success: true };
    },
    async rollbackTurnTransaction(id) {
      if (id === activeTransactionId) activeTransactionId = null;
      current.rollbackCount += 1;
      return { success: true };
    },
    getActiveTurnTransactionId() { return activeTransactionId; },
    hasActiveTurnTransaction() { return activeTransactionId !== null; },
  },
  './authoritativeMutation': {
    async executeAuthoritativeMutation(input) {
      const preview = typeof input.beforeExecute === 'function'
        ? await input.beforeExecute()
        : undefined;
      const result = typeof input.mutate === 'function'
        ? await input.mutate(preview)
        : preview;
      if (input.commandType === 'world.advance') {
        current.worldAdvanceCount += 1;
        current.worldAdvanceCommandIds.push(input.commandId);
      } else if (String(input.commandType || '').includes('relationship')) {
        current.relationshipSyncCount += 1;
      }
      current.gameState.worldVersion += 1;
      if (typeof input.readback === 'function') await input.readback(result);
      // The production mutation API returns the command's T payload unchanged.
      // Nested ability commands rely on fields such as learningSourceId; wrapping
      // them in { success, result } would fabricate a test-only readback mismatch.
      if (String(input.commandType || '').startsWith('ability.') || input.commandType === 'npc.social.execute') return result;
      return result && typeof result === 'object' && 'success' in result
        ? result
        : { success: true, result };
    },
  },
  './persistentStorage': {
    async flushPendingStorageWrites() { current.flushCount += 1; },
  },
  './authoritativeCharacterService': {
    async updateCharacterAuthoritatively(characterId, updates, options = {}) {
      const character = current.characters.find(row => row.characterId === characterId);
      if (!character) throw new Error(`PRE-11 missing character ${characterId}`);
      if (Number.isFinite(options.expectedEntityVersion)
        && character.entityVersion !== options.expectedEntityVersion) {
        throw new Error('PRE-11 character entityVersion conflict');
      }
      return current.characterState._internal_updateCharacter(characterId, updates);
    },
  },
  // actionHandler imports this module as a namespace (`import * as aiService`),
  // so the intercepted CommonJS module must expose the methods at its root.
  './aiService': aiService,
  './storyArchiveRepository': storyArchiveRepository,
  './validatorService': {
    // actionHandler validates cruise candidates synchronously before committing.
    validateAndSanitize(text) {
      return { isValid: true, sanitizedText: String(text ?? ''), errors: [] };
    },
  },
  './eventBus': {
    eventBus: {
      emit(type, payload) { current.events.push({ type, payload }); },
    },
  },
  './abilityService': {
    executeNpcWorkShiftDuringWorldTick: noop,
    executeNpcSocialEncounterDuringWorldTick: noop,
    executeNpcInsightDuringWorldTick: noop,
    executeNpcBookStudyDuringWorldTick: noop,
    executeNpcPracticeDuringWorldTick: noop,
  },
  './npcJobSearchService': { discoverNpcJobOpenings: () => ({ verdict: 'NO_MATCH', candidates: [], rejectedCount: 0, reason: 'PRE11_FIXTURE_NO_OPENINGS' }) },
  './npcJobApplicationService': { submitNpcJobApplication: noop },
  './npcJobEmployerReviewService': { reviewNpcJobApplicationDuringWorldTick: noop },
  './characterLifecycle': genericModule,
  './dualCultivationSettlementService': { settleCommittedDualCultivationScene: noop },
  './characterImageService': genericModule,
  './ttsService': genericModule,
  './speechGenerationStatus': genericModule,
  './templateApplier': genericModule,
  './blueprints': genericModule,
};

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request.startsWith('../stores/')) {
    const moduleName = request.split('/').pop().replace(/\.(?:mjs|cjs|js|tsx?)$/u, '');
    if (storeModules[moduleName]) return storeModules[moduleName];
  }
  if (serviceModules[request]) return serviceModules[request];
  if (request === './storyArchiveRepository') return storyArchiveRepository;
  return originalLoad.call(this, request, parent, isMain);
};

const require = createRequire(import.meta.url);
const characterRuntimeExtensions = require('../.test-build/pre11-characterRuntimeExtensions.cjs');
const techniqueRules = require('../.test-build/pre11-techniqueRules.cjs');
const worldTickRuntime = require('../.test-build/pre11-worldTickRuntime.cjs');
const { ItemCategory, ItemType } = require('../.test-build/types.js');
const npcBookStudyItem = {
  id: 'item.pre11.npc-book-study01', name: '一阶入门心法册', description: '记载基础修炼方法的普通功法书。',
  category: ItemCategory.BOOK, type: ItemType.TECHNIQUE_BOOK,
  grade: { name: '一阶普通', tier: 1, rarityTier: 1 }, stats: {}, value: 10,
  effects: { abilityDefinition: {
    id: 'technique:pre11-npc-book-study01', name: '入门主修心法', description: '用于验证 NPC 已有书籍研修的基础心法。',
    category: 'technique', subCategory: '身法',
  } },
};
const productionAbilityService = require('../.test-build/pre11-abilityService.cjs');
serviceModules['./abilityService'] = {
  ...productionAbilityService,
  async executeNpcWorkShiftDuringWorldTick(input) {
    current.workShiftInvocations.push({ worldTimeHours: input.worldTimeHours, contractId: input.contract.contractId });
    return productionAbilityService.executeNpcWorkShiftDuringWorldTick(input);
  },
  async executeNpcBookStudyDuringWorldTick(input) {
    current.bookStudyInvocations.push({ worldTimeHours: input.worldTimeHours, taskId: input.taskId, actorCharacterId: input.characterId, bookId: input.contract.bookId });
    return productionAbilityService.executeNpcBookStudyDuringWorldTick(input);
  },
  async executeNpcPracticeDuringWorldTick(input) {
    current.practiceInvocations.push({ worldTimeHours: input.worldTimeHours, taskId: input.taskId, abilityId: input.contract.abilityId });
    const result = await productionAbilityService.executeNpcPracticeDuringWorldTick(input);
    current.practiceResults.push({
      taskId: input.taskId, abilityId: result.ability.id, proficiencyAfter: result.ability.proficiency,
      cultivationEPBefore: result.resultContract.cultivationEPBefore,
      cultivationEPAfter: result.resultContract.cultivationEPAfter,
      spiritEPBefore: result.resultContract.spiritEPBefore,
      spiritEPAfter: result.resultContract.spiritEPAfter,
    });
    return result;
  },
  async executeNpcSocialEncounterDuringWorldTick(input) {
    current.socialEncounterInvocations.push({
      worldTimeHours: input.worldTimeHours, actorCharacterId: input.actorCharacterId,
      targetCharacterId: input.targetCharacterId, worldDay: Math.floor(input.worldTimeHours / 24),
    });
    const result = await productionAbilityService.executeNpcSocialEncounterDuringWorldTick(input);
    current.socialEncounterResults.push({ commandId: result.commandId, outcome: result.outcome });
    return result;
  },
  async executeNpcInsightDuringWorldTick(input) {
    current.insightInvocations.push({ worldTimeHours: input.worldTimeHours, taskId: input.taskId, actorCharacterId: input.characterId });
    const result = await productionAbilityService.executeNpcInsightDuringWorldTick(input);
    current.insightResults.push({ taskId: input.taskId, abilityId: result.ability.id, learningSourceId: result.learningSourceId });
    return result;
  },
};
const { handleStoryCruiseAction } = require('../.test-build/pre11-actionHandler.cjs');

const originalSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (callback) => {
  if (typeof callback === 'function') callback();
  return 0;
};

async function runCruiseScenario(days, label) {
  current = createHarness(label);
  activeTransactionId = null;
  const hoursToAdvance = days * 24;
  const request = {
    schemaVersion: 2,
    actionKind: 'story-cruise',
    requestId: `pre11-${days}-days`,
    mode: 'story',
    source: 'story-cruise',
    prompt: `${label} deterministic acceptance run`,
    generateText: true,
    hoursToAdvance,
    trackedGoal: null,
    targetNames: [],
    targetCharacterIds: [],
    createdAt: 1,
  };

  const ok = await handleStoryCruiseAction(request.prompt, { request, targetCharacterIds: [] });
  assert.equal(ok, true, `${label} cruise must complete successfully`);
  assert.equal(current.gameState.gameTimeInHours, hoursToAdvance,
    `${label} cruise must advance the authoritative world clock exactly once per planned slice`);
  assert.equal(current.worldAdvanceCount, days,
    `${label} cruise must execute the production world.advance entry once per 24-hour slice`);
  assert.equal(new Set(current.worldAdvanceCommandIds).size, days,
    `${label} cruise world.advance command IDs must be unique per daily slice`);
  assert.equal(current.aiCruiseCalls, 1,
    `${label} cruise narrative generation must occur once for the requested span`);
  assert.equal(current.workAttendanceReceiptIds.size, days,
    `${label} real NPC work executor must persist one unique attendance receipt per daily scheduled shift`);
  assert.equal(current.workShiftInvocations.length, days,
    `${label} actionHandler must invoke the production NPC work executor once per daily scheduled shift`);
  assert.equal(new Set(current.workShiftInvocations.map(row => row.contractId)).size, days,
    `${label} every scheduled NPC work shift must retain a distinct shift identity`);
  const targetBookInvocations = current.bookStudyInvocations.filter(row => row.actorCharacterId === current.femaleNpcId && row.bookId === npcBookStudyItem.id);
  assert.equal(targetBookInvocations.length, 1,
    `${label} the female NPC's specific owned book must be studied exactly once; target invocations=${JSON.stringify(targetBookInvocations)}; all invocations=${JSON.stringify(current.bookStudyInvocations)}`);
  const bookStudyPairKeys = current.bookStudyInvocations.map(row => `${row.actorCharacterId}|${row.bookId}`);
  assert.equal(new Set(bookStudyPairKeys).size, bookStudyPairKeys.length,
    `${label} each NPC/book pair may be studied only once; invocations=${JSON.stringify(current.bookStudyInvocations)}`);
  const insightNpc = current.characters.find(row => row.characterId === current.insightNpcId);
  assert.ok(current.insightInvocations.length >= 1,
    `${label} an eligible NPC must complete a production insight task through the real WorldTick scheduler; goals=${JSON.stringify(insightNpc?.npcAgent?.goals || [])}; intent=${JSON.stringify(insightNpc?.npcAgent?.currentIntent || null)}; insightTasks=${JSON.stringify(current.worldState.worldTickRuntime.tasks.filter(task => task.taskType === 'npc.insight.execute').map(task => ({ status: task.status, errorCode: task.errorCode })))}`);
  assert.equal(new Set(current.insightInvocations.map(row => row.taskId)).size, current.insightInvocations.length,
    `${label} production insight task identities must be unique`);
  assert.equal(current.insightMemoryIds.size, current.insightInvocations.length,
    `${label} every production insight must append one authoritative learning memory`);
  assert.equal(current.insightResults.length, current.insightInvocations.length,
    `${label} every scheduled insight must return an authoritative ability result`);
  const targetBookStudyMemoryIds = [...current.bookStudyMemoryOwners.entries()].filter(([, ownerId]) => ownerId === current.femaleNpcId).map(([memoryId]) => memoryId);
  assert.equal(targetBookStudyMemoryIds.length, 1,
    `${label} the female NPC's owned book must create exactly one persistent learning memory; target memory IDs=${JSON.stringify(targetBookStudyMemoryIds)}`);
  const bookStudyTaskRows = current.worldState.worldTickRuntime.tasks.filter(task => task.taskType === 'npc.book-study.execute'
    && task.actorId === current.femaleNpcId && (task.payload || {}).bookId === npcBookStudyItem.id);
  assert.equal(bookStudyTaskRows.length, 1, `${label} one stable task for the target NPC/book pair must be retained`);
  assert.equal(bookStudyTaskRows[0].status, 'COMPLETED', `${label} the target NPC/book study task must complete`);
  const practiceNpc = current.characters.find(row => row.characterId === current.practiceNpcId);
  assert.ok(current.practiceInvocations.length >= 1,
    `${label} an NPC with a known trainable main-heart method must execute production practice through WorldTick; goals=${JSON.stringify(practiceNpc?.npcAgent?.goals || [])}; intent=${JSON.stringify(practiceNpc?.npcAgent?.currentIntent || null)}; practiceTasks=${JSON.stringify(current.worldState.worldTickRuntime.tasks.filter(task => task.taskType === 'npc.practice.execute').map(task => ({ status: task.status, errorCode: task.errorCode }))) }`);
  assert.equal(new Set(current.practiceInvocations.map(row => row.taskId)).size, current.practiceInvocations.length,
    `${label} production practice task identities must be unique`);
  assert.equal(current.practiceResults.length, current.practiceInvocations.length,
    `${label} every production practice invocation must return a verified result`);
  assert.equal(current.practiceMemoryIds.size, current.practiceInvocations.length,
    `${label} every production practice action must append one unique authoritative learning memory`);
  assert.ok(current.practiceResults.every(row => row.cultivationEPBefore === row.cultivationEPAfter
    && row.spiritEPBefore === row.spiritEPAfter),
    `${label} practice must not fabricate cultivation/spirit EP gains outside the existing passive-growth path`);
  const practicedHeart = practiceNpc?.skills.find(skill => skill.id === 'skill_pre11_practice_heart01');
  assert.ok(practicedHeart, `${label} the practiced method must remain in authoritative Character skills`);
  assert.equal(practiceNpc?.activeCultivationMethodId, 'skill_pre11_practice_heart01',
    `${label} the known inactive method must be activated atomically with the first production practice action`);
  assert.ok(practicedHeart.proficiency > 0 || practicedHeart.tier > 1,
    `${label} production practice must advance the existing method without learning or fabricating a new ability`);
  assert.equal(current.socialEncounterInvocations.length, days,
    `${label} the production social scheduler must execute one neutral same-city NPC encounter per daily tick`);
  assert.equal(new Set(current.socialEncounterInvocations.map(row => `${row.actorCharacterId}|${row.targetCharacterId}|${row.worldDay}`)).size, days,
    `${label} each social encounter must have a unique actor/target/day identity`);
  assert.equal(current.socialEncounterResults.length, days,
    `${label} each social encounter must return the production service result`);
  assert.ok(current.socialEncounterResults.every(row => row.outcome === 'social_encounter_recorded'),
    `${label} social execution may only record the neutral encounter outcome`);
  assert.equal(current.socialMemoryIds.size, days * 2,
    `${label} each social encounter must append one relationship memory for each participant`);
  assert.equal(current.socialTimelineReceiptIds.size, days * 2,
    `${label} each social encounter must append one timeline receipt for each participant`);
  const socialActor = current.characters.find(row => row.characterId === current.socialActorId);
  const socialTarget = current.characters.find(row => row.characterId === current.socialTargetId);
  const socialEdge = current.relationState.getEdge(socialActor.name, socialTarget.name);
  assert.ok(socialEdge?.met, `${label} the authoritative RelationEdge must record that the NPC pair has met`);
  assert.deepEqual(socialEdge.tags, [], `${label} a neutral social encounter must not invent relationship labels`);
  assert.equal(socialEdge.aToB, 0, `${label} a neutral social encounter must not increase affinity`);
  assert.equal(socialEdge.bToA, 0, `${label} a neutral social encounter must not increase reverse affinity`);
  assert.equal(socialActor.affinities.find(row => row.targetName === socialTarget.name)?.affinityValue, 0);
  assert.equal(socialTarget.affinities.find(row => row.targetName === socialActor.name)?.affinityValue, 0);
  assert.equal((socialActor.relationships || []).length, 0);
  assert.equal((socialTarget.relationships || []).length, 0);
  assert.equal(current.beginCount, 1);
  assert.equal(current.commitCount, 1);
  assert.equal(current.rollbackCount, 0);
  assert.equal(activeTransactionId, null);
  assert.equal(current.archiveSegments.length, 1,
    `${label} cruise must pass its committed story segment to the archive adapter`);
  assert.equal(current.gameState.storyHistory.length, 1);

  const protagonist = current.characters.find(row => row.characterId === current.protagonistId);
  const femaleNpc = current.characters.find(row => row.characterId === current.femaleNpcId);
  const learnedBookAbility = femaleNpc.skills.find(row => row.id === npcBookStudyItem.effects.abilityDefinition.id);
  assert.ok(learnedBookAbility, `${label} book study must add the exact book-defined ability to the NPC`);
  assert.ok(learnedBookAbility.sourceBookIds.includes(npcBookStudyItem.id));
  assert.ok(learnedBookAbility.learningSources.some(row => row.kind === 'book' && row.sourceId === npcBookStudyItem.id));
  assert.equal(current.characterInventoryState.inventories[current.femaleNpcId].filter(row => row.id === npcBookStudyItem.id).length, 1,
    `${label} the book is evidence and remains owned; NPC study must not consume it`);
  const insightAbilities = current.insightResults.map(row => insightNpc.skills.find(skill => skill.id === row.abilityId));
  assert.ok(insightAbilities.every(Boolean), `${label} every insight-created ability must remain in the authoritative NPC skill state`);
  assert.ok(insightAbilities.some(skill => skill.category === 'spirit_technique' && skill.subCategory === '精神修炼'),
    `${label} insight must pass the spirit-technique category whose effect mode/scope are supplied by canonical template defaults`);
  const combatTechniqueInsights = insightAbilities.filter(skill => skill.category === 'technique' && skill.subCategory === '杀法');
  assert.ok(combatTechniqueInsights.length >= 2,
    `${label} distinct physical and energy kill-method insights must both be executable`);
  assert.equal(new Set(combatTechniqueInsights.map(skill => skill.name)).size, combatTechniqueInsights.length,
    `${label} distinct damage-mode/elemental insight candidates must receive distinct ability names`);
  const activeCombatInsights = insightAbilities.filter(skill => skill.subCategory === '杀法' || skill.subCategory === '精神攻击'
    || (skill.category === 'secret_art' && skill.subCategory === '爆发绝招'));
  assert.ok(activeCombatInsights.length > 0,
    `${label} the long-span NPC must also create an active combat insight with a legacy damageMode projection`);
  for (const skill of activeCombatInsights) {
    const definition = current.worldState.techniqueLibrary.find(row => row.definitionId === skill.definitionId
      && row.definitionVersion === skill.definitionVersion);
    assert.ok(definition, `${label} every active combat insight must retain its immutable definition`);
    const explicitRuntimeChannel = typeof skill.effectProfile?.combatChannel === 'string'
      ? skill.effectProfile.combatChannel : undefined;
    const expectedChannel = explicitRuntimeChannel
      || (skill.damageMode === 'physical' ? 'physical'
        : skill.damageMode === 'energy' ? 'pure_energy'
          : skill.damageMode === 'dual' ? 'hybrid'
            : skill.category === 'spirit_technique' && skill.subCategory === '精神攻击'
              ? 'mental' : 'utility');
    assert.equal(definition.combatChannel, expectedChannel,
      `${label} definition channel must preserve explicit runtime channel, legacy damage-mode projection, or typed mental-attack semantics`);
    if (skill.damageMode === 'physical') assert.equal(definition.damageMode, 'physical');
    if (skill.damageMode === 'energy') assert.equal(definition.damageMode, 'energy');
    if (skill.damageMode === 'dual') assert.equal(definition.damageMode, 'hybrid');
    if (skill.category === 'spirit_technique' && skill.subCategory === '精神攻击') {
      assert.equal(definition.damageMode, 'mental');
      assert.equal(definition.combatChannel, 'mental');
    }
  }
  assert.ok(current.insightInvocations.every(row => row.actorCharacterId === current.insightNpcId),
    `${label} only the intended eligible NPC may execute this insight fixture`);
  assert.ok(insightAbilities.every(skill => skill.source === '悟道'
    && skill.learningSources.some(source => source.kind === 'enlightenment' && source.sourceId === skill.id)),
  `${label} each learned ability must retain its exact enlightenment provenance`);
  assert.ok(insightAbilities.every(skill => skill.femaleOnly !== true && skill.femaleNpcOnly !== true && skill.dualCultivation !== true),
    `${label} a male NPC must never receive a female-only or dual-cultivation insight ability`);
  assert.equal(new Set(current.insightResults.map(row => row.abilityId)).size, current.insightResults.length,
    `${label} insight must not create duplicate ability identities`);
  const employer = current.worldState.countries[0].factions[0];
  const salaryPeriods = Math.floor(days / 30);
  const protagonistSalary = salaryPeriods * 100;
  const npcSalary = salaryPeriods * 50;
  const expectedPassiveIncome = Math.floor((3650 * hoursToAdvance) / (365 * 24));

  assert.equal(protagonist.professions[0].salaryLastSettledAtHours, salaryPeriods * 30 * 24);
  assert.equal(femaleNpc.professions[0].salaryLastSettledAtHours, salaryPeriods * 30 * 24);
  assert.equal(protagonist.assets.currency, protagonistSalary + expectedPassiveIncome,
    `${label} protagonist salary and passive income must reconcile`);
  assert.equal(femaleNpc.assets.currency, npcSalary,
    `${label} NPC salary must reconcile`);
  assert.equal(employer.assets.currency, 1_000_000 - protagonistSalary - npcSalary,
    `${label} employer payroll debits must reconcile with both character wage credits`);
  assert.ok(protagonist.combatStats.cultivationEP > 100,
    `${label} real world ticks must accumulate passive cultivation progress`);

  const femaleAffinity = femaleNpc.affinities.find(row => row.targetName === protagonist.name)?.affinityValue ?? 0;
  const edge = current.relationState.getEdge(femaleNpc.name, protagonist.name);
  assert.ok(edge,
    `${label} character affinity projection must be synchronized into the authoritative RelationEdge store`);
  const edgeAffinity = edge.a === femaleNpc.name ? edge.aToB : edge.bToA;
  assert.equal(edgeAffinity, femaleAffinity,
    `${label} authoritative RelationEdge affinity must match the character compatibility projection`);

  const periodSummaries = protagonist.activityTimeline?.summaries
    || protagonist.activityTimeline?.periodSummaries
    || [];
  const annualSummaries = periodSummaries.filter(row =>
    row.kind === 'annual' || row.periodKind === 'annual');
  const decadeSummaries = periodSummaries.filter(row =>
    row.kind === 'decade' || row.periodKind === 'decade');
  const profileUpdatedCharacters = current.characters.filter(character =>
    Number.isFinite(character.profileMemory?.lastProfileUpdateAtHours)
      && character.profileMemory.lastProfileUpdateAtHours > 0);
  if (days >= 3600) {
    assert.ok(current.aiProfileCalls > 0,
      'ten calendar years must reach the bounded AI-assisted annual profile consolidation path');
    assert.ok(protagonist.profileMemory?.lastProfileUpdateAtHours > 0,
      'the protagonist annual profile consolidation timestamp must be authoritatively read back');
    assert.ok(profileUpdatedCharacters.some(character => character.characterId === protagonist.characterId),
      'profile consolidation must persist through the authoritative Character Store');
  }
  console.log(JSON.stringify({
    label, days, hoursToAdvance,
    worldAdvanceCount: current.worldAdvanceCount,
    relationshipSyncCount: current.relationshipSyncCount,
    protagonistCurrency: protagonist.assets.currency,
    femaleNpcCurrency: femaleNpc.assets.currency,
    employerCurrency: employer.assets.currency,
    protagonistCultivationEP: protagonist.combatStats.cultivationEP,
    femaleAffinity, edgeAffinity,
    totalPeriodSummaryCount: periodSummaries.length,
    annualSummaryCount: annualSummaries.length,
    decadeSummaryCount: decadeSummaries.length,
    aiProfileCalls: current.aiProfileCalls,
    profileUpdatedCharacterCount: profileUpdatedCharacters.length,
    protagonistProfileUpdateAtHours: protagonist.profileMemory?.lastProfileUpdateAtHours ?? null,
    npcWorkAttendanceReceipts: current.workAttendanceReceiptIds.size,
    npcWorkShiftInvocations: current.workShiftInvocations.length,
    npcBookStudyInvocations: current.bookStudyInvocations.length,
    npcBookStudyMemoryReceipts: current.bookStudyMemoryIds.size,
    npcPracticeInvocations: current.practiceInvocations.length,
    npcPracticeMemoryReceipts: current.practiceMemoryIds.size,
    npcSocialEncounterInvocations: current.socialEncounterInvocations.length,
    npcSocialMemoryReceipts: current.socialMemoryIds.size,
    npcSocialTimelineReceipts: current.socialTimelineReceiptIds.size,
    npcInsightInvocations: current.insightInvocations.length,
    npcInsightMemoryReceipts: current.insightMemoryIds.size,
    npcInsightAbilities: current.insightResults.length,
    archiveSegments: current.archiveSegments.length,
    transactionCommits: current.commitCount,
  }));
  return {
    femaleAffinity,
    annualSummaryCount: annualSummaries.length,
    decadeSummaryCount: decadeSummaries.length,
  };
}

const oneYear = await runCruiseScenario(360, 'PRE-11 one-calendar-year');
const tenYears = await runCruiseScenario(3600, 'PRE-11 ten-calendar-year');

assert.ok(oneYear.femaleAffinity > 0,
  'one calendar year of daily world ticks must produce persistent female-NPC passive relationship evolution');
assert.ok(tenYears.femaleAffinity > oneYear.femaleAffinity,
  'ten calendar years must accumulate more passive relationship evolution than one year');
assert.ok(tenYears.annualSummaryCount >= oneYear.annualSummaryCount,
  'longer world simulation must not lose already-produced character period summaries');
assert.equal(oneYear.annualSummaryCount, 1,
  'one 360-day game year must produce exactly one annual character summary');
assert.equal(oneYear.decadeSummaryCount, 0,
  'a single game year must not produce a decade summary');
assert.equal(tenYears.annualSummaryCount, 10,
  'ten 360-day game years must produce ten annual character summaries');
assert.equal(tenYears.decadeSummaryCount, 1,
  'ten 360-day game years must produce one decade summary');


globalThis.setTimeout = originalSetTimeout;
Module._load = originalLoad;
console.log('PRE-11/V529-01 real 1-year/10-year cruise world-tick integration — PASS');
console.log('PRE-11/V529-02 real NPC work-attendance service integration across every daily cruise Tick — PASS');
console.log('PRE-11/V529-03 real NPC owned-book study service and WorldTick task lifecycle in 1-year/10-year cruise — PASS');
console.log('PRE-11/V529-04 real NPC insight service, task lifecycle, provenance and male female-only exclusion in 1-year/10-year cruise — PASS');

console.log('PRE-11/V529-05 real NPC practice service, activation and progression evidence across 1-year/10-year Cruise — PASS');

console.log('PRE-11/V529-06 real NPC neutral social encounter, relationship SSOT and bilateral evidence across 1-year/10-year Cruise — PASS');
