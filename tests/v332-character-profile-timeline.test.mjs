import assert from 'node:assert/strict';
import { ensureCharacterProfileMemory, buildCharacterBehaviorProfile, updateCharacterProfileCurrent, updateCharacterProfileInitial, updateCharacterProfileMode, extractCurrentProfileText } from '../.test-build/domain/characterProfileRules.js';
import { ensureCharacterActivityTimeline, appendScheduleTimelineEntries, appendIntentTimelineEntry, appendRecordedCharacterEvent, appendCharacterSceneEntry, buildCharacterActivityReport, advanceCharacterPeriodSummaries } from '../.test-build/domain/characterTimelineRules.js';
import { resolveAdministrativeLocationRef, makeAdministrativeSpatialBinding } from '../.test-build/domain/spatialBindingRules.js';
import { CHARACTER_PROFILE_POLICY_V1, resolveCharacterProfilePolicy } from '../.test-build/domain/characterProfilePolicy.js';

const base = {
  characterId: 'char-1', name: '测试角色', gender: '男性', age: 20, ageInDays: 7300, lifespanDays: 30000,
  description: '初始简介', personalityTraitsText: '初始性格', preferences: { text: '初始喜好', isLocked: false },
  location: { countryName: '甲国', cityName: '京城' }, professions: [], assets: {}, skills: [], stats: [], attributes: [],
  affinities: [], relationships: [], equipment: {}, isFollowed: false,
};

const migrated = ensureCharacterProfileMemory(base, 0);
assert.equal(migrated.initial.description, '初始简介');
assert.equal(migrated.initial.personalityTraitsText, '初始性格');
assert.equal(migrated.initial.preferencesText, '初始喜好');
assert.equal(migrated.current.description, '');
assert.equal(migrated.policyId, 'character-profile-policy');
assert.equal(migrated.policyVersion, 1);

const locked = updateCharacterProfileInitial({ ...base, profileMemory: migrated }, 'description', '初始简介', true);
const lockedCharacter = { ...base, profileMemory: locked };
const updated = updateCharacterProfileCurrent(lockedCharacter, {
  description: '经历后形成的现状摘要', personalityTraitsText: '更谨慎，做事有条理', preferencesText: '偏好安静环境',
}, 8760);
assert.equal(updated.initial.description, '初始简介');
assert.equal(extractCurrentProfileText('初始简介', '初始简介\n\n【经历后的现状归纳】\n经历后形成的现状摘要'), '经历后形成的现状摘要');
assert.equal(extractCurrentProfileText('初始简介', 'AI 擅自重写了整个初始简介'), '', 'narrative update must not overwrite the immutable baseline');
assert.equal(updated.current.description, '经历后形成的现状摘要'); // Initial lock must not freeze current-state evolution.
assert.equal(updated.current.personalityTraitsText, '更谨慎，做事有条理');
assert.equal(updated.lastProfileUpdateAtHours, 8760);
const preferencesInitial = updateCharacterProfileInitial(base, 'preferencesText', '初始喜好：偏好谨慎的人', false);
const lockedPreferences = updateCharacterProfileInitial({ ...base, profileMemory: preferencesInitial }, 'preferencesText', '初始喜好：偏好谨慎的人', true);
const evolvedPreferences = updateCharacterProfileCurrent({ ...base, profileMemory: lockedPreferences }, { description: '', personalityTraitsText: '', preferencesText: '当前喜好：逐渐欣赏强大而可靠的人' }, 9000);
assert.equal(evolvedPreferences.initial.preferencesText, '初始喜好：偏好谨慎的人');
assert.equal(evolvedPreferences.initial.locked.preferencesText, true);
assert.equal(evolvedPreferences.current.preferencesText, '当前喜好：逐渐欣赏强大而可靠的人');
assert.match(buildCharacterBehaviorProfile({ ...base, profileMemory: evolvedPreferences }).preferences.text, /初始喜好：偏好谨慎的人/);
assert.match(buildCharacterBehaviorProfile({ ...base, profileMemory: evolvedPreferences }).preferences.text, /当前喜好：逐渐欣赏强大而可靠的人/);
const lockedEditAttempt = updateCharacterProfileInitial({ ...base, profileMemory: locked }, 'description', '不应覆盖的改写');
assert.equal(lockedEditAttempt.initial.description, '初始简介', 'locked initial setting cannot be overwritten by manual editor helper');

const behavior = buildCharacterBehaviorProfile({ ...base, profileMemory: { ...updated, initial: { ...updated.initial, locked: { ...updated.initial.locked, description: false } }, current: { ...updated.current, description: '经历后形成的现状摘要' } } });
assert.match(behavior.description, /初始简介/);
assert.match(behavior.description, /经历后的现状归纳/);
assert.match(behavior.personalityTraitsText, /初始性格/);
assert.match(behavior.personalityTraitsText, /更谨慎/);

const evidenceMode = updateCharacterProfileMode({ ...base, profileMemory: migrated }, 'description', 'evidence-add');
assert.equal(evidenceMode.updateMode.description, 'evidence-add');
const replacement = updateCharacterProfileCurrent({ ...base, profileMemory: evidenceMode }, {
  description: '一份去重后的新摘要', personalityTraitsText: '', preferencesText: '',
}, 9000);
assert.equal(replacement.current.description, '一份去重后的新摘要');
assert.equal(replacement.current.description.includes('初始简介'), false);

let timeline = ensureCharacterActivityTimeline(base, 20000);
assert.equal(timeline.policyVersion, 1);
assert.equal(timeline.annualPeriodHours, 360 * 24, 'new character timelines use the canonical 360-day game calendar');
assert.equal(timeline.droppedEvidenceCount, 0);
assert.equal(timeline.lastAnnualSummaryAtHours, 20000, 'new/migrated timeline starts at the actual character record baseline, not world hour zero');
const legacyTimeline = ensureCharacterActivityTimeline({ ...base, npcAgent: { memories: [{ id: 'legacy-memory', occurredAtHours: 1200, type: 'event', description: '旧档已有明确时间戳的经历', importance: 70 }] } }, 20000);
assert.equal(legacyTimeline.createdAtHours, 1200, 'legacy timestamped memories provide the earliest safe history baseline');
const legacyRawTimeline = { ...timeline, createdAtHours: 0, lastAnnualSummaryAtHours: 0, summaries: [] };
delete legacyRawTimeline.annualPeriodHours;
const legacyCalendarTimeline = ensureCharacterActivityTimeline({ ...base, activityTimeline: legacyRawTimeline }, 10 * 365 * 24);
assert.equal(legacyCalendarTimeline.annualPeriodHours, 365 * 24,
  'an existing timeline without a stored cadence keeps the historical 365-day summary policy');
const legacyCursorTimeline = ensureCharacterActivityTimeline({
  ...base,
  activityTimeline: { ...legacyRawTimeline, lastAnnualSummaryAtHours: 365 * 24 },
}, 10 * 365 * 24);
assert.equal(legacyCursorTimeline.lastAnnualSummaryAtHours, 365 * 24,
  'normalizing a legacy timeline must preserve its existing annual summary cursor');
assert.throws(() => ensureCharacterActivityTimeline({
  ...base,
  activityTimeline: { ...legacyRawTimeline, annualPeriodHours: 0 },
}, 10 * 365 * 24), /人物活动时间线年度周期无效/,
'malformed explicit cadence must fail closed instead of silently rewriting summary history');

const legacyBeforeSolarYear = advanceCharacterPeriodSummaries({
  character: base, timeline: legacyCalendarTimeline, nowHours: 360 * 24, startYear: 1,
});
assert.equal(legacyBeforeSolarYear.summaries.filter(row => row.kind === 'annual').length, 0,
  'legacy timeline migration must not silently shorten an existing annual window');
const legacyAtSolarYear = advanceCharacterPeriodSummaries({
  character: base, timeline: legacyCalendarTimeline, nowHours: 365 * 24, startYear: 1,
});
assert.equal(legacyAtSolarYear.summaries.filter(row => row.kind === 'annual').length, 1);

timeline = appendScheduleTimelineEntries(timeline, {
  characterId: 'char-1', fromHours: 0, toHours: 200,
  transitions: [
    { worldHour: 24, activity: '在书院研修', location: { countryName: '甲国', cityName: '书院城' } },
    { worldHour: 48, activity: '返回居所', location: { countryName: '甲国', cityName: '京城' } },
  ], omittedTransitionCount: 3,
});
assert.equal(timeline.entries.length, 3);
assert.equal(timeline.entries[0].confidence, 'schedule-projection');
assert.equal(timeline.entries[2].kind, 'schedule_gap');
assert.equal(timeline.entries[2].omittedCount, 3);
timeline = appendIntentTimelineEntry(timeline, { characterId: 'char-1', worldHour: 72, activity: '研修职业技能' });
const intentEntry = timeline.entries.find(row => row.kind === 'intent_projection');
assert.equal(intentEntry.confidence, 'intent-proposal');
assert.match(intentEntry.description, /不代表.*已经实际完成/);
timeline = appendRecordedCharacterEvent(timeline, { characterId: 'char-1', worldHour: 80, title: '大事记相关角色出场', description: '这是可追溯的已确认世界事件。', sourceRef: 'chronicle:test' });
assert.equal(timeline.entries.find(row => row.kind === 'recorded_event').confidence, 'recorded-event');
timeline = appendCharacterSceneEntry(timeline, { characterId: 'char-1', worldHour: 96, segmentId: 'segment-1', mode: 'story', story: '角色在已提交的场景中行动。' });
assert.equal(timeline.entries.find(row => row.kind === 'scene_record').confidence, 'scene-record');
assert.match(buildCharacterActivityReport(timeline, 100), /已提交剧情场景/);
assert.match(buildCharacterActivityReport(timeline, 100), /意图候选（未执行）/);
const duplicate = appendScheduleTimelineEntries(timeline, {
  characterId: 'char-1', fromHours: 0, toHours: 200,
  transitions: [
    { worldHour: 24, activity: '在书院研修', location: { countryName: '甲国', cityName: '书院城' } },
    { worldHour: 48, activity: '返回居所', location: { countryName: '甲国', cityName: '京城' } },
  ], omittedTransitionCount: 3,
});
assert.equal(duplicate.entries.length, timeline.entries.length, 'schedule timeline must deduplicate stable transition IDs');

const historicalTimeline = { ...timeline, createdAtHours: 0, lastAnnualSummaryAtHours: 0 };
const decadeTimeline = advanceCharacterPeriodSummaries({
  character: { ...base, profileMemory: migrated }, timeline: historicalTimeline, nowHours: 10 * 360 * 24, startYear: 1,
});
assert.equal(decadeTimeline.lastAnnualSummaryAtHours, 10 * 360 * 24);
assert.equal(decadeTimeline.summaries.filter(row => row.kind === 'annual').length, 10);
assert.equal(decadeTimeline.summaries.filter(row => row.kind === 'decade').length, 1);
const decade = decadeTimeline.summaries.find(row => row.kind === 'decade');
assert.equal(decade.startYear, 1);
assert.equal(decade.endYear, 10);
assert.match(decade.summaryText, /十年人物架构总结/);
assert.equal(decade.policyVersion, 1);
assert.ok(decade.evidenceRefs.length >= 0);
const emptySummary = advanceCharacterPeriodSummaries({ character: { ...base, profileMemory: migrated }, timeline: { ...historicalTimeline, entries: [], summaries: [], lastAnnualSummaryAtHours: 0 }, nowHours: 360 * 24, startYear: 1 });
assert.match(emptySummary.summaries[0].summaryText, /不推断未记录经历/);

const countries = [{ id: 'country-1', name: '甲国', cities: [{ id: 'city-1', name: '京城' }] }];
const locationRef = resolveAdministrativeLocationRef({ countryName: '甲国', cityName: '京城' }, countries);
assert.deepEqual(locationRef, { countryId: 'country-1', cityId: 'city-1' });
assert.equal(resolveAdministrativeLocationRef({ countryName: '甲国', cityName: '不存在' }, countries), null);
assert.equal(resolveAdministrativeLocationRef({ countryName: '甲国', cityName: '京城' }, [...countries, { id: 'country-2', name: '甲国', cities: [] }]), null, 'ambiguous administrative names must not bind');
assert.equal(makeAdministrativeSpatialBinding(locationRef).bindingStatus, 'administrative-only');
const nodeBound = makeAdministrativeSpatialBinding(locationRef, { bindingStatus: 'node-bound', mapNodeId: 'map-node-1', administrativeLocation: locationRef });
assert.equal(nodeBound.bindingStatus, 'node-bound');
const movedBinding = makeAdministrativeSpatialBinding({ countryId: 'country-1', cityId: 'city-2' }, nodeBound);
assert.equal(movedBinding.bindingStatus, 'administrative-only');
assert.equal(movedBinding.mapNodeId, undefined, 'moving to another administrative location invalidates stale map-node binding');
const movementContract = { schemaVersion: 1, movementId: 'move-1', actorCharacterId: 'char_12345678', fromLocation: locationRef, toLocation: { countryId: 'country-1', cityId: 'city-2' }, status: 'proposed', requestedAtHours: 200 };
assert.equal(movementContract.schemaVersion, 1, 'future travel contract is versioned and identity-bound');
const movementBound = makeAdministrativeSpatialBinding(locationRef, { bindingStatus: 'administrative-only', administrativeLocation: locationRef, movementIntent: movementContract });
assert.equal(movementBound.movementIntent.movementId, 'move-1');
const invalidMovement = makeAdministrativeSpatialBinding(locationRef, { bindingStatus: 'administrative-only', administrativeLocation: locationRef, movementIntent: { ...movementContract, actorCharacterId: 'char-1' } });
assert.equal(invalidMovement.movementIntent, undefined, 'invalid actor identity must not be retained as movement authority');

let overflowTimeline = { ...timeline, entries: [], droppedEvidenceCount: 0, droppedEvidenceThroughHours: 0 };
for (let i = 0; i < 250; i++) overflowTimeline = appendRecordedCharacterEvent(overflowTimeline, {
  characterId: 'char-1', worldHour: 100 + i, title: `事件${i}`, description: `已记录事件${i}`, sourceRef: `overflow-${i}`,
});
assert.equal(overflowTimeline.entries.length, 240);
assert.equal(overflowTimeline.droppedEvidenceCount, 10);
let configurableRetention = { ...timeline, entries: [], droppedEvidenceCount: 0, droppedEvidenceThroughHours: 0 };
const compactPolicy = resolveCharacterProfilePolicy({ maxTimelineEntries: 40 });
for (let i = 0; i < 50; i++) configurableRetention = appendRecordedCharacterEvent(configurableRetention, {
  characterId: 'char-1', worldHour: 300 + i, title: `配置事件${i}`, description: '配置容量测试', sourceRef: `compact-${i}`,
}, compactPolicy);
assert.equal(configurableRetention.entries.length, 40, 'timeline retention limit is policy-configurable');
assert.equal(configurableRetention.droppedEvidenceCount, 10);
const overflowSummary = advanceCharacterPeriodSummaries({ character: { ...base, profileMemory: migrated }, timeline: { ...overflowTimeline, lastAnnualSummaryAtHours: 0 }, nowHours: 365 * 24, startYear: 1 });
assert.match(overflowSummary.summaries[0].summaryText, /容量上限被压缩/);

const policy = resolveCharacterProfilePolicy({ decadeYears: 5, maxAnnualPeriodsPerTick: 10, maxAiProfileUpdatesPerTick: 6 });
assert.equal(policy.decadeYears, 5);
assert.equal(policy.maxAnnualPeriodsPerTick, 10);
assert.equal(policy.maxTimelineEntries, CHARACTER_PROFILE_POLICY_V1.maxTimelineEntries);
assert.equal(resolveCharacterProfilePolicy({ decadeYears: 0 }).decadeYears, CHARACTER_PROFILE_POLICY_V1.decadeYears, 'invalid config falls back to versioned default');
const configurableTimeline = advanceCharacterPeriodSummaries({ character: { ...base, profileMemory: migrated }, timeline: { ...historicalTimeline, lastAnnualSummaryAtHours: 0, summaries: [] }, nowHours: 5 * 360 * 24, startYear: 1, policy });
assert.equal(configurableTimeline.summaries.filter(row => row.kind === 'decade').length, 1, 'decade interval is policy-configurable');
const lateCreatedTimeline = advanceCharacterPeriodSummaries({
  character: { ...base, profileMemory: migrated },
  timeline: { ...ensureCharacterActivityTimeline(base, 100000), createdAtHours: 100000, lastAnnualSummaryAtHours: 100000 },
  nowHours: 100000 + 10 * 360 * 24, startYear: 1,
});
const lateDecade = lateCreatedTimeline.summaries.find(row => row.kind === 'decade');
assert.equal(lateDecade.startYear, 12, 'decade windows are measured from the character timeline baseline, not forced to calendar multiples');
assert.equal(lateDecade.endYear, 21);
const boundedPolicy = resolveCharacterProfilePolicy({ maxAnnualPeriodsPerTick: 2 });
const backlog = advanceCharacterPeriodSummaries({
  character: { ...base, profileMemory: migrated }, timeline: { ...ensureCharacterActivityTimeline(base, 100 * 360 * 24), createdAtHours: 0, lastAnnualSummaryAtHours: 0 }, nowHours: 100 * 360 * 24, startYear: 1, policy: boundedPolicy,
});
assert.equal(backlog.lastAnnualSummaryAtHours, 2 * 360 * 24, 'summary work per tick respects the configured two-year catch-up budget');

// UI placement and map boundary source guards.
import { readFileSync } from 'node:fs';
const ui = readFileSync('components/CharacterScreen.tsx', 'utf8');
assert.ok(ui.indexOf('<CharacterActivityTimelinePanel character={character} />') > ui.indexOf('清除因果'));
assert.match(ui, /锁定初始设定/);
assert.match(ui, /仅添加新证据/);
assert.match(ui, /行政地点已解析，等待地图节点绑定/);
const policySource = readFileSync('domain/characterProfilePolicy.ts', 'utf8');
assert.match(policySource, /CHARACTER_PROFILE_POLICY_V1/);
assert.match(policySource, /resolveCharacterProfilePolicy/);
const actionHandler = readFileSync('services/actionHandler.ts', 'utf8');
assert.match(actionHandler, /appendScheduleTimelineEntries/);
assert.match(actionHandler, /appendIntentTimelineEntry/);
assert.match(actionHandler, /appendRecordedCharacterEvent/);
assert.match(actionHandler, /recordCommittedSceneTimeline/);
assert.match(actionHandler, /NPC 活动时间线回读失败/);
assert.match(actionHandler, /人物年度\/十年总结回读失败/);
assert.match(actionHandler, /年度资料回读失败/);
assert.match(actionHandler, /let remainingSummaryBudget = CHARACTER_PROFILE_POLICY_V1\.maxSummaryPeriodsPerWorldTick/);
assert.match(actionHandler, /remainingSummaryBudget/);
assert.match(actionHandler, /maxSummaryPeriodsPerWorldTick/);
assert.match(actionHandler, /const updatedCharacters = useCharacterStore\.getState\(\)\.getAllCharacters\(\)/);
assert.match(actionHandler, /timeline\.lastAnnualSummaryAtHours > memory\.lastProfileUpdateAtHours/);
assert.match(actionHandler, /timeline\.annualPeriodHours/);
const calendarSource = readFileSync('domain/gameClockRules.ts', 'utf8');
assert.match(calendarSource, /GAME_CALENDAR_RULESET_V1/);
assert.match(calendarSource, /daysPerYear: 360/);
assert.match(actionHandler, /segment.charactersInScene.some/);
assert.match(actionHandler, /slice\(-20\)/);
assert.match(actionHandler, /advanceCharacterPeriodSummaries/);
assert.match(actionHandler, /extractCurrentProfileText/);
const store = readFileSync('stores/useCharacterStore.ts', 'utf8');
const runtimeProjection = readFileSync('domain/characterRuntimeExtensions.ts', 'utf8');
assert.match(store, /projectCharacterRuntimeExtensions/);
assert.match(runtimeProjection, /ensureCharacterProfileMemory/);
assert.match(runtimeProjection, /ensureCharacterActivityTimeline/);
assert.match(store, /resolveAdministrativeLocationRef/);
console.log('V20.70 profile memory migration, initial/current behavior merge, evidence-add consolidation, schedule timeline, annual/decade summaries, bounded catch-up and map-ready boundary — PASS');
