/**
 * Bounded daily orchestration for long-span story-mode cruise.
 * Every slice delegates to the existing authoritative world.advance command.
 */
import { GAME_CALENDAR_RULESET_V1 } from './gameClockRules';
export const STORY_CRUISE_RULESET_V1 = Object.freeze({
  id: 'story-cruise-v1',
  version: 1,
  hoursPerDay: GAME_CALENDAR_RULESET_V1.hoursPerDay,
  // Cruise and new character timelines share the same game-calendar authority.
  daysPerYear: GAME_CALENDAR_RULESET_V1.daysPerYear,
  maxDurationYears: 20,
  maxDurationHours: GAME_CALENDAR_RULESET_V1.hoursPerYear * 20,
  maxTickSliceHours: GAME_CALENDAR_RULESET_V1.hoursPerDay,
} as const);

export interface StoryCruiseTickSlice {
  index: number;
  hours: number;
  /** Narrative world-event generation is performed once, at cruise completion. */
  emitNarrativeWorldEvents: boolean;
}

export function planStoryCruiseTickSlices(totalHours: number): StoryCruiseTickSlice[] {
  if (!Number.isSafeInteger(totalHours) || totalHours <= 0
    || totalHours > STORY_CRUISE_RULESET_V1.maxDurationHours) {
    throw new Error('STORY_CRUISE_DURATION_INVALID');
  }
  const sliceCount = Math.ceil(totalHours / STORY_CRUISE_RULESET_V1.maxTickSliceHours);
  const slices: StoryCruiseTickSlice[] = [];
  let remaining = totalHours;
  for (let index = 0; index < sliceCount; index += 1) {
    const hours = Math.min(STORY_CRUISE_RULESET_V1.maxTickSliceHours, remaining);
    if (!Number.isSafeInteger(hours) || hours <= 0 || hours > STORY_CRUISE_RULESET_V1.maxTickSliceHours) {
      throw new Error('STORY_CRUISE_TICK_SLICE_INVALID');
    }
    slices.push({
      index,
      hours,
      emitNarrativeWorldEvents: totalHours >= STORY_CRUISE_RULESET_V1.hoursPerDay && index === sliceCount - 1,
    });
    remaining -= hours;
  }
  if (remaining !== 0 || slices.reduce((sum, slice) => sum + slice.hours, 0) !== totalHours) {
    throw new Error('STORY_CRUISE_PLAN_CONSERVATION_FAILED');
  }
  return slices;
}

export interface StoryCruiseTickExecutionResult {
  totalHours: number;
  completedSlices: number;
  worldEventsEmitted: boolean;
  commandIds: string[];
}

/**
 * Execute a prevalidated cruise plan sequentially through the supplied
 * authoritative Tick executor. A rejection stops later slices immediately;
 * the caller's enclosing cruise TurnTransaction owns rollback and retry.
 */
export async function executeStoryCruiseTickPlan(
  slices: readonly StoryCruiseTickSlice[],
  cruiseRequestId: string,
  executeSlice: (slice: StoryCruiseTickSlice, commandId: string) => Promise<void>,
): Promise<StoryCruiseTickExecutionResult> {
  if (!Array.isArray(slices) || slices.length < 1
    || slices.length > STORY_CRUISE_RULESET_V1.maxDurationHours / STORY_CRUISE_RULESET_V1.maxTickSliceHours
    || typeof cruiseRequestId !== 'string'
    || !/^[A-Za-z0-9:_-]{1,128}$/.test(cruiseRequestId)
    || typeof executeSlice !== 'function') {
    throw new Error('STORY_CRUISE_EXECUTION_INPUT_INVALID');
  }

  let totalHours = 0;
  for (let index = 0; index < slices.length; index += 1) {
    const slice = slices[index];
    if (!slice || slice.index !== index
      || !Number.isSafeInteger(slice.hours) || slice.hours <= 0
      || slice.hours > STORY_CRUISE_RULESET_V1.maxTickSliceHours
      || typeof slice.emitNarrativeWorldEvents !== 'boolean'
      || (slice.emitNarrativeWorldEvents && index !== slices.length - 1)) {
      throw new Error('STORY_CRUISE_EXECUTION_PLAN_INVALID');
    }
    totalHours += slice.hours;
  }
  if (!Number.isSafeInteger(totalHours) || totalHours <= 0
    || totalHours > STORY_CRUISE_RULESET_V1.maxDurationHours
    || (totalHours >= STORY_CRUISE_RULESET_V1.hoursPerDay
      && slices.filter(slice => slice.emitNarrativeWorldEvents).length !== 1)
    || (totalHours < STORY_CRUISE_RULESET_V1.hoursPerDay
      && slices.some(slice => slice.emitNarrativeWorldEvents))) {
    throw new Error('STORY_CRUISE_EXECUTION_PLAN_INVALID');
  }

  const commandIds: string[] = [];
  for (const slice of slices) {
    const commandId = `world.advance:cruise:${cruiseRequestId}:${slice.index}`;
    // Await this authoritative Tick before the next slice. Any failure
    // propagates to the existing cruise TurnTransaction rollback boundary.
    await executeSlice(slice, commandId);
    commandIds.push(commandId);
  }
  return {
    totalHours,
    completedSlices: commandIds.length,
    worldEventsEmitted: slices.some(slice => slice.emitNarrativeWorldEvents),
    commandIds,
  };
}
