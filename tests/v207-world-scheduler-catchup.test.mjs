import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const scheduler = require('../.test-build/domain/worldScheduler.js');
const commands = require('../.test-build/domain/gameCommand.js');
const domainEvents = require('../.test-build/domain/domainEvent.js');

const baseNpc = {
  name: '值班 NPC',
  isFollowed: true,
  location: { countryName: '天元国', cityName: '云城' },
  lastWorldSimulationAt: 0,
};

// A regular same-day shift remains compatible with legacy V20.5 schedules.
const dayNpc = {
  ...baseNpc,
  characterId: 'char_day_shift01',
  professions: [{ id: 'guard', schedule: { priority: 2, blocks: [{
    daysOfWeek: [0], startHour: 8, endHour: 12, activity: '巡逻',
    location: { countryName: '天元国', cityName: '城门' },
  }] } }],
};
assert.equal(scheduler.validateNpcWeeklySchedule(dayNpc.professions[0].schedule).ok, true);
assert.equal(scheduler.planNpcScheduleUpdates({ characters: [dayNpc], worldHour: 9, focusCharacterIds: [dayNpc.characterId] })[0].activity, '巡逻');
assert.deepEqual(
  scheduler.planNpcScheduleUpdates({ characters: [dayNpc], worldHour: 9, focusCharacterIds: [dayNpc.characterId] })[0].location,
  { countryName: '天元国', cityName: '城门' },
);

// Overnight blocks start on the configured day and carry through midnight.
const overnightNpc = {
  ...baseNpc,
  characterId: 'char_overnight01',
  professions: [{ id: 'night-watch', schedule: { blocks: [{
    daysOfWeek: [0], startHour: 22, endHour: 6, activity: '夜间值守',
    location: { countryName: '天元国', cityName: '北门' },
  }] } }],
};
assert.equal(scheduler.planNpcScheduleUpdates({ characters: [overnightNpc], worldHour: 22, focusCharacterIds: [overnightNpc.characterId] })[0].activity, '夜间值守');
assert.equal(scheduler.planNpcScheduleUpdates({ characters: [overnightNpc], worldHour: 25, focusCharacterIds: [overnightNpc.characterId] })[0].activity, '夜间值守');
assert.deepEqual(
  scheduler.planNpcScheduleUpdates({ characters: [overnightNpc], worldHour: 25, focusCharacterIds: [overnightNpc.characterId] })[0].location,
  { countryName: '天元国', cityName: '北门' },
);
assert.equal(scheduler.planNpcScheduleUpdates({ characters: [overnightNpc], worldHour: 30, focusCharacterIds: [overnightNpc.characterId] })[0].activity, null);

// endHour=24 is the end-of-day boundary, not a next-day active interval.
const fullDayNpc = {
  ...baseNpc, characterId: 'char_fullday001',
  professions: [{ id: 'all-day', schedule: { blocks: [{ daysOfWeek: [0], startHour: 0, endHour: 24, activity: '全天值守' }] } }],
};
assert.equal(scheduler.planNpcScheduleUpdates({ characters: [fullDayNpc], worldHour: 23, focusCharacterIds: [fullDayNpc.characterId] })[0].activity, '全天值守');
assert.equal(scheduler.planNpcScheduleUpdates({ characters: [fullDayNpc], worldHour: 24, focusCharacterIds: [fullDayNpc.characterId] })[0].activity, null);

// Weekly wrap: a day-6 overnight shift continues into day 0.
const weekendNpc = {
  ...overnightNpc,
  characterId: 'char_weekend01',
  professions: [{ id: 'weekend-watch', schedule: { blocks: [{ daysOfWeek: [6], startHour: 22, endHour: 6, activity: '周末夜巡' }] } }],
};
assert.equal(scheduler.planNpcScheduleUpdates({ characters: [weekendNpc], worldHour: 2, focusCharacterIds: [weekendNpc.characterId] })[0].activity, '周末夜巡');

// No active block explicitly clears the stale activity field instead of leaving a past shift forever.
const staleActivityNpc = {
  ...baseNpc, characterId: 'char_staleact01', currentActivity: '已结束的工作', professions: [],
};
assert.equal(scheduler.planNpcScheduleUpdates({ characters: [staleActivityNpc], worldHour: 1, focusCharacterIds: [staleActivityNpc.characterId] })[0].activity, null);

// Different LOD intervals remain deterministic and focus > nearby > followed > background.
assert.equal(scheduler.classifyNpcSimulationLod({ character: dayNpc, focusCharacterIds: [dayNpc.characterId], nearbyCharacterIds: [] }), 0);
assert.equal(scheduler.classifyNpcSimulationLod({ character: dayNpc, focusCharacterIds: [], nearbyCharacterIds: [dayNpc.characterId] }), 1);
assert.equal(scheduler.classifyNpcSimulationLod({ character: dayNpc, focusCharacterIds: [], nearbyCharacterIds: [] }), 2);
assert.equal(scheduler.planNpcScheduleUpdates({ characters: [{ ...dayNpc, isFollowed: false, lastWorldSimulationAt: 0 }], worldHour: 24, focusCharacterIds: [] }).length, 0);

// Missing location is not interpreted as "nearby". Invalid last simulation time is treated as never simulated.
const noLocationProtagonist = { ...baseNpc, characterId: 'char_no_location1', location: { countryName: '', cityName: '' } };
const unlocatedNpc = {
  ...baseNpc, characterId: 'char_unlocated01', isFollowed: false,
  location: { countryName: '', cityName: '' }, lastWorldSimulationAt: -1,
};
const noLocationPlan = scheduler.planNpcScheduleUpdates({
  characters: [noLocationProtagonist, unlocatedNpc],
  protagonistCharacterId: noLocationProtagonist.characterId,
  worldHour: 1,
});
assert.equal(noLocationPlan[0].lod, 3);
assert.equal(noLocationPlan[0].simulatedAt, 1);
const trimmedFocusPlan = scheduler.planNpcScheduleUpdates({ characters: [unlocatedNpc], worldHour: 1, focusCharacterIds: [` ${unlocatedNpc.characterId} `] });
assert.equal(trimmedFocusPlan[0].lod, 0, 'focus IDs are normalized before LOD selection');

// Overlap resolution must not depend on profession array insertion order.
const overlapA = {
  ...baseNpc, characterId: 'char_overlap01', lastWorldSimulationAt: 0,
  professions: [
    { id: 'zeta', schedule: { priority: 5, blocks: [{ daysOfWeek: [0], startHour: 8, endHour: 12, activity: 'Zeta' }] } },
    { id: 'alpha', schedule: { priority: 5, blocks: [{ daysOfWeek: [0], startHour: 8, endHour: 12, activity: 'Alpha' }] } },
  ],
};
const overlapB = { ...overlapA, professions: [...overlapA.professions].reverse() };
const resolveOverlap = npc => scheduler.planNpcScheduleUpdates({ characters: [npc], worldHour: 9, focusCharacterIds: [npc.characterId] })[0].activity;
assert.equal(resolveOverlap(overlapA), 'Alpha');
assert.equal(resolveOverlap(overlapB), 'Alpha');

// Validation fails closed for malformed blocks, duplicate weekdays, equal start/end, and oversized lists.
assert.equal(scheduler.validateNpcWeeklySchedule({ blocks: [{ daysOfWeek: [0], startHour: 22, endHour: 6, activity: '夜间' }] }).ok, true);
assert.equal(scheduler.validateNpcWeeklySchedule({ blocks: [{ daysOfWeek: [0, 0], startHour: 22, endHour: 6, activity: '重复星期' }] }).ok, false);
assert.equal(scheduler.validateNpcWeeklySchedule({ blocks: [{ daysOfWeek: [0], startHour: 8, endHour: 8, activity: '零时长' }] }).ok, false);
assert.equal(scheduler.validateNpcWeeklySchedule({ blocks: [{ daysOfWeek: [0], startHour: 8, endHour: 9, activity: '' }] }).ok, false);
assert.equal(scheduler.validateNpcWeeklySchedule({ blocks: Array(65).fill({ daysOfWeek: [0], startHour: 8, endHour: 9, activity: '超量' }) }).ok, false);
const oversizedRuntimeNpc = { ...baseNpc, characterId: 'char_oversized1', professions: [{ id: 'oversized', schedule: { blocks: [
  ...Array(64).fill({ daysOfWeek: [0], startHour: 10, endHour: 11, activity: '普通排班' }),
  { daysOfWeek: [0], startHour: 8, endHour: 9, activity: '越界排班不执行' },
] } }] };
assert.equal(scheduler.planNpcScheduleUpdates({ characters: [oversizedRuntimeNpc], worldHour: 8, focusCharacterIds: [oversizedRuntimeNpc.characterId] })[0].activity, null, 'runtime ignores schedule entries past the fixed 64-block safety cap');
assert.equal(scheduler.validateNpcWeeklySchedule({ blocks: [], priority: Number.NaN }).ok, false);

// Fail closed for duplicate identities or invalid world clocks.
assert.throws(() => scheduler.planNpcScheduleUpdates({ characters: [dayNpc, { ...dayNpc }], worldHour: 200 }), /Duplicate characterId/);
assert.throws(() => scheduler.planNpcScheduleUpdates({ characters: [noLocationProtagonist, { ...noLocationProtagonist }], protagonistCharacterId: noLocationProtagonist.characterId, worldHour: 1 }), /Duplicate characterId/, 'duplicate protagonist ID must also fail closed');
assert.throws(() => scheduler.planNpcScheduleUpdates({ characters: [dayNpc], worldHour: Number.MAX_VALUE }), /safe finite number/);
assert.throws(() => scheduler.planNpcScheduleUpdates({ characters: [dayNpc], worldHour: -1 }), /safe finite number/);


// V20.7: catch up missed LOD checkpoints and retain only bounded transition samples.
const catchUpNpc = {
  ...baseNpc,
  characterId: 'char_catchup001',
  currentActivity: undefined,
  professions: [{ id: 'shift-work', schedule: { blocks: [
    { daysOfWeek: [0], startHour: 8, endHour: 12, activity: '早班', location: { countryName: '天元国', cityName: '工坊' } },
    { daysOfWeek: [0], startHour: 14, endHour: 16, activity: '晚班', location: { countryName: '天元国', cityName: '仓库' } },
  ] } }],
};
const catchUpPlan = scheduler.planNpcScheduleUpdates({
  characters: [catchUpNpc], worldHour: 18, focusCharacterIds: [catchUpNpc.characterId],
})[0];
assert.equal(catchUpPlan.simulatedFrom, 0);
assert.equal(catchUpPlan.simulatedAt, 18);
assert.equal(catchUpPlan.checkpointCount, 18, 'focused NPC catches up each 1-hour LOD checkpoint');
assert.equal(catchUpPlan.coalescedCheckpointCount, 0);
assert.equal(catchUpPlan.transitionCount, 4, 'all activity and scheduled-location transitions are detected');
assert.deepEqual(catchUpPlan.transitions.map(t => [t.worldHour, t.activity]), [
  [8, '早班'], [12, null], [14, '晚班'], [16, null],
]);
assert.equal(catchUpPlan.activity, null, 'final state represents current world time, not the last historical activity');
assert.deepEqual(catchUpPlan.location, { countryName: '天元国', cityName: '仓库' }, 'last scheduled location remains when the next block has no location');

// LOD cadence is respected during catch-up: followed-but-not-focused NPCs use 24-hour checkpoints.
const followedCatchUp = scheduler.planNpcScheduleUpdates({
  characters: [{ ...catchUpNpc, characterId: 'char_followedcatch', professions: [], isFollowed: true }],
  worldHour: 72,
})[0];
assert.equal(followedCatchUp.lod, 2);
assert.equal(followedCatchUp.checkpointCount, 3, 'LOD2 catches up at 24, 48 and 72 hours');

const nearbyCatchUpNpc = {
  ...catchUpNpc, characterId: 'char_nearbycatch', isFollowed: false,
  location: { countryName: '天元国', cityName: '云城' },
  professions: [],
};
const nearbyCatchUp = scheduler.planNpcScheduleUpdates({
  characters: [
    { ...baseNpc, characterId: 'char_nearbyhero', location: { countryName: '天元国', cityName: '云城' } },
    nearbyCatchUpNpc,
  ],
  protagonistCharacterId: 'char_nearbyhero', worldHour: 17,
})[0];
assert.equal(nearbyCatchUp.lod, 1);
assert.equal(nearbyCatchUp.checkpointCount, 3, 'LOD1 catches up at 6, 12 and the exact current hour 17');
const backgroundCatchUp = scheduler.planNpcScheduleUpdates({
  characters: [{ ...nearbyCatchUpNpc, characterId: 'char_backgroundcatch' }],
  worldHour: 400,
})[0];
assert.equal(backgroundCatchUp.lod, 3);
assert.equal(backgroundCatchUp.checkpointCount, 3, 'LOD3 catches up at 168, 336 and exact current hour 400');


// Uninitialized and future-dated simulation stamps are re-anchored at current time, never looped backwards.
const uninitializedStamp = scheduler.planNpcScheduleUpdates({
  characters: [{ ...catchUpNpc, characterId: 'char_uninitstamp', lastWorldSimulationAt: undefined }],
  worldHour: 18,
  focusCharacterIds: ['char_uninitstamp'],
})[0];
assert.equal(uninitializedStamp.simulatedFrom, null);
assert.equal(uninitializedStamp.checkpointCount, 1);
const futureStamp = scheduler.planNpcScheduleUpdates({
  characters: [{ ...catchUpNpc, characterId: 'char_futurestamp', lastWorldSimulationAt: 99 }],
  worldHour: 18,
  focusCharacterIds: ['char_futurestamp'],
})[0];
assert.equal(futureStamp.simulatedFrom, null, 'future timestamp is treated as an invalid old-world checkpoint');
assert.equal(futureStamp.checkpointCount, 1);

// Long fast-forwards remain bounded; skipped work and truncated audit samples are explicit.
const repeatedScheduleNpc = {
  ...catchUpNpc,
  characterId: 'char_longcatchup',
  professions: [{ id: 'weekly-shifts', schedule: { blocks: [
    { daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startHour: 8, endHour: 12, activity: '工作' },
    { daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startHour: 12, endHour: 8, activity: '休息' },
  ] } }],
};
const longCatchUp = scheduler.planNpcScheduleUpdates({
  characters: [repeatedScheduleNpc], worldHour: 1000, focusCharacterIds: [repeatedScheduleNpc.characterId],
})[0];
assert.equal(longCatchUp.checkpointCount, 168, 'catch-up checkpoint count has a fixed upper bound');
assert.equal(longCatchUp.coalescedCheckpointCount, 832, 'coalesced older checkpoints are counted');
assert.ok(longCatchUp.transitionCount >= 1);
assert.equal(longCatchUp.transitions.length, Math.min(12, longCatchUp.transitionCount));
assert.equal(longCatchUp.omittedTransitionCount, Math.max(0, longCatchUp.transitionCount - 12));
assert.equal(longCatchUp.simulatedAt, 1000, 'the exact current time is always sampled after bounded catch-up');

const fractionalLongCatchUp = scheduler.planNpcScheduleUpdates({
  characters: [{ ...repeatedScheduleNpc, characterId: 'char_fractionalcatch' }],
  worldHour: 1000.5,
  focusCharacterIds: ['char_fractionalcatch'],
})[0];
assert.equal(fractionalLongCatchUp.checkpointCount, 168, 'the final non-aligned sample consumes the last bounded checkpoint slot');
assert.equal(fractionalLongCatchUp.coalescedCheckpointCount, 833);
assert.equal(fractionalLongCatchUp.simulatedAt, 1000.5);


// The bounded transition summary must survive DomainEvent sanitization and size limits.
const auditCommand = commands.createGameCommand({
  commandType: 'world.npc-schedule',
  commandId: 'cmd-v207-audit', eventId: 'evt-v207-audit',
  expectedWorldVersion: 0, origin: 'world-scheduler:test', createdAt: 100,
  parameters: {
    scheduleCatchUp: {
      fromWorldHour: 0, toWorldHour: 18, checkpointCount: 18,
      coalescedCheckpointCount: 0, transitionCount: 12, omittedTransitionCount: 0,
      transitions: Array.from({ length: 12 }, (_, index) => ({
        worldHour: index + 1,
        activity: 'a'.repeat(160),
        location: { countryName: 'c'.repeat(120), cityName: 'd'.repeat(120) },
      })),
    },
  },
});
const auditEvent = domainEvents.createDomainEvent({
  command: auditCommand,
  commandFingerprint: commands.fingerprintGameCommand(auditCommand),
  worldVersionBefore: 0, worldVersionAfter: 1, status: 'pending', occurredAt: 101,
});
assert.equal(domainEvents.validateDomainEvent(auditEvent), true);
assert.equal(auditEvent.parametersSummary.scheduleCatchUp.transitions.length, 12, 'all bounded edge samples fit in the persisted event summary');
assert.equal(auditEvent.parametersSummary.scheduleCatchUp.omittedTransitionCount, 0);


console.log('V20.7 NPC schedule catch-up: overnight and weekly-wrap schedules, stale activity clearing, deterministic priority, LOD, strict validation, and identity/clock guards — all passed.');
