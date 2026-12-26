/**
 * Bounded daily orchestration for long-span story-mode cruise.
 * Every slice delegates to the existing authoritative world.advance command.
 */
export const STORY_CRUISE_RULESET_V1 = Object.freeze({
  id: 'story-cruise-v1',
  version: 1,
  hoursPerDay: 24,
  // Match the existing GameScreen calendar convention.
  daysPerYear: 360,
  maxDurationYears: 20,
  maxDurationHours: 24 * 360 * 20,
  maxTickSliceHours: 24,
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
