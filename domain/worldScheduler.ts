import type { Character, Location, NpcScheduleBlock, Profession } from '../types';

export type SimulationLOD = 0 | 1 | 2 | 3;
export const LOD_INTERVAL_HOURS: Readonly<Record<SimulationLOD, number>> = {
  0: 1,
  1: 6,
  2: 24,
  3: 168,
};

export interface NpcScheduleTransition {
  /** In-game hour at which this deterministic schedule projection changed. */
  worldHour: number;
  /** null means the previously scheduled activity ended. */
  activity: string | null;
  /** Effective location after this transition, when known. */
  location?: Location;
}

export interface NpcScheduleUpdate {
  characterId: string;
  characterName: string;
  lod: SimulationLOD;
  simulatedAt: number;
  /** Last persisted simulation hour; null means this NPC had no usable prior timestamp. */
  simulatedFrom: number | null;
  /** Number of LOD checkpoints evaluated, including the final current-time projection. */
  checkpointCount: number;
  /** Older checkpoints omitted to keep large time jumps computationally bounded. */
  coalescedCheckpointCount: number;
  /** Total state-changing schedule transitions detected across the evaluated checkpoints. */
  transitionCount: number;
  /** Transition records omitted from the bounded audit summary. */
  omittedTransitionCount: number;
  /** At most 12 chronological edge samples (first six and last six when truncated). */
  transitions: NpcScheduleTransition[];
  /** null explicitly means that no scheduled activity is active and stale activity must be cleared. */
  activity: string | null;
  /** Effective final location. Undefined means no valid location is available. */
  location?: Location;
}

export interface NpcScheduleValidation {
  ok: boolean;
  errors: string[];
}

const MAX_SCHEDULE_BLOCKS = 64;
const MAX_ACTIVITY_LENGTH = 160;
const MAX_LOCATION_LENGTH = 120;
const MAX_CATCH_UP_CHECKPOINTS = 168;
const MAX_RECORDED_TRANSITIONS = 12;

function isNonEmptyBoundedText(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLength;
}

function isValidLocation(value: unknown): value is Location {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const location = value as Partial<Location>;
  return isNonEmptyBoundedText(location.countryName, MAX_LOCATION_LENGTH)
    && isNonEmptyBoundedText(location.cityName, MAX_LOCATION_LENGTH);
}

/**
 * Schedule blocks use their listed weekday as the day on which the block starts.
 * endHour < startHour represents an overnight block that ends on the following day.
 * endHour === 24 represents the end of the listed day.
 */
function isValidBlock(block: unknown): block is NpcScheduleBlock {
  if (!block || typeof block !== 'object' || Array.isArray(block)) return false;
  const value = block as NpcScheduleBlock;
  if (!Array.isArray(value.daysOfWeek) || value.daysOfWeek.length === 0 || value.daysOfWeek.length > 7) return false;
  if (!value.daysOfWeek.every(day => Number.isInteger(day) && day >= 0 && day <= 6)) return false;
  if (new Set(value.daysOfWeek).size !== value.daysOfWeek.length) return false;
  if (!Number.isFinite(value.startHour) || value.startHour < 0 || value.startHour >= 24) return false;
  if (!Number.isFinite(value.endHour) || value.endHour < 0 || value.endHour > 24 || value.endHour === value.startHour) return false;
  if (!isNonEmptyBoundedText(value.activity, MAX_ACTIVITY_LENGTH)) return false;
  if (value.location !== undefined && !isValidLocation(value.location)) return false;
  return true;
}

/** Strict validation for schedule editors/importers. Runtime projection still skips invalid legacy blocks individually. */
export function validateNpcWeeklySchedule(value: unknown): NpcScheduleValidation {
  const errors: string[] = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, errors: ['schedule must be an object'] };
  }

  const schedule = value as Record<string, unknown>;
  if (!Array.isArray(schedule.blocks)) {
    errors.push('schedule.blocks must be an array');
  } else {
    if (schedule.blocks.length > MAX_SCHEDULE_BLOCKS) errors.push(`schedule.blocks cannot exceed ${MAX_SCHEDULE_BLOCKS} entries`);
    schedule.blocks.slice(0, MAX_SCHEDULE_BLOCKS).forEach((block, index) => {
      if (!isValidBlock(block)) errors.push(`schedule.blocks[${index}] is invalid`);
    });
  }
  if (schedule.priority !== undefined && (typeof schedule.priority !== 'number' || !Number.isFinite(schedule.priority))) {
    errors.push('schedule.priority must be a finite number');
  }
  return { ok: errors.length === 0, errors };
}

function sameLocation(a?: Location, b?: Location): boolean {
  if (!a || !b) return false;
  const aCountry = typeof a.countryName === 'string' ? a.countryName.trim() : '';
  const aCity = typeof a.cityName === 'string' ? a.cityName.trim() : '';
  const bCountry = typeof b.countryName === 'string' ? b.countryName.trim() : '';
  const bCity = typeof b.cityName === 'string' ? b.cityName.trim() : '';
  return !!aCountry && !!aCity && aCountry === bCountry && aCity === bCity;
}

function positiveModulo(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

function blockIsActive(block: NpcScheduleBlock, day: number, hour: number): boolean {
  const days = new Set(block.daysOfWeek);
  if (block.endHour > block.startHour) {
    return days.has(day) && hour >= block.startHour && hour < block.endHour;
  }

  // Overnight block: the post-midnight portion belongs to the previous day's schedule.
  if (hour >= block.startHour) return days.has(day);
  const previousDay = positiveModulo(day - 1, 7);
  return hour < block.endHour && days.has(previousDay);
}

interface ScheduleCandidate {
  block: NpcScheduleBlock;
  priority: number;
  professionId: string;
  professionIndex: number;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareCandidates(a: ScheduleCandidate, b: ScheduleCandidate): number {
  return b.priority - a.priority
    || compareText(a.professionId, b.professionId)
    || b.block.startHour - a.block.startHour
    || a.block.endHour - b.block.endHour
    || compareText(a.block.activity, b.block.activity)
    || compareText(a.block.location?.countryName || '', b.block.location?.countryName || '')
    || compareText(a.block.location?.cityName || '', b.block.location?.cityName || '')
    || a.professionIndex - b.professionIndex;
}

function activeBlock(professions: readonly Profession[], worldHour: number): NpcScheduleBlock | undefined {
  const day = positiveModulo(Math.floor(worldHour / 24), 7);
  const hour = positiveModulo(worldHour, 24);
  const candidates: ScheduleCandidate[] = [];

  professions.forEach((profession, professionIndex) => {
    const schedule = profession.schedule as { blocks?: unknown; priority?: unknown } | undefined;
    if (!schedule || !Array.isArray(schedule.blocks)) return;
    const priority = typeof schedule.priority === 'number' && Number.isFinite(schedule.priority) ? schedule.priority : 0;
    const professionId = typeof profession.id === 'string' && profession.id.trim()
      ? profession.id.trim()
      : `${profession.name || 'profession'}#${professionIndex}`;

    // Bound work from malformed legacy saves; the strict validator rejects oversized schedules.
    for (const rawBlock of schedule.blocks.slice(0, MAX_SCHEDULE_BLOCKS)) {
      if (!isValidBlock(rawBlock)) continue;
      if (blockIsActive(rawBlock, day, hour)) {
        candidates.push({ block: rawBlock, priority, professionId, professionIndex });
      }
    }
  });

  candidates.sort(compareCandidates);
  return candidates[0]?.block;
}

export function classifyNpcSimulationLod(input: {
  character: Pick<Character, 'characterId' | 'isFollowed' | 'location'>;
  focusCharacterIds: readonly string[];
  nearbyCharacterIds: readonly string[];
}): SimulationLOD {
  const id = input.character.characterId || '';
  if (id && input.focusCharacterIds.includes(id)) return 0;
  if (id && input.nearbyCharacterIds.includes(id)) return 1;
  if (input.character.isFollowed) return 2;
  return 3;
}

function normalizedLocation(value: unknown): Location | undefined {
  if (!isValidLocation(value)) return undefined;
  return { countryName: value.countryName.trim(), cityName: value.cityName.trim() };
}

function locationsEqual(a?: Location, b?: Location): boolean {
  if (!a || !b) return a === b;
  return a.countryName.trim() === b.countryName.trim()
    && a.cityName.trim() === b.cityName.trim();
}

function compactTransitions(transitions: NpcScheduleTransition[]): NpcScheduleTransition[] {
  if (transitions.length <= MAX_RECORDED_TRANSITIONS) return transitions;
  const edgeCount = MAX_RECORDED_TRANSITIONS / 2;
  return [
    ...transitions.slice(0, edgeCount),
    ...transitions.slice(-edgeCount),
  ];
}

/**
 * Deterministic, bounded schedule catch-up. LOD determines checkpoint cadence;
 * only the final state is written to the character aggregate, while a bounded
 * transition trace is attached to its GameCommand audit record. This is a
 * schedule projection, not proof that an NPC completed unmodelled social or
 * economic actions during the skipped interval.
 */
export function planNpcScheduleUpdates(input: {
  characters: readonly Character[];
  worldHour: number;
  protagonistCharacterId?: string | null;
  focusCharacterIds?: readonly string[];
}): NpcScheduleUpdate[] {
  if (!Number.isFinite(input.worldHour) || input.worldHour < 0 || input.worldHour > Number.MAX_SAFE_INTEGER) {
    throw new Error('worldHour must be a non-negative safe finite number');
  }

  const protagonist = input.characters.find(character => character.characterId === input.protagonistCharacterId);
  const nearbyIds = protagonist
    ? input.characters
      .filter(character => character.characterId !== protagonist.characterId && sameLocation(character.location, protagonist.location))
      .map(character => character.characterId || '')
      .filter(Boolean)
    : [];
  const focusIds = [...new Set((input.focusCharacterIds ?? []).filter(id => typeof id === 'string').map(id => id.trim()).filter(Boolean))];
  const seenIds = new Set<string>();
  const updates: NpcScheduleUpdate[] = [];
  const orderedCharacters = [...input.characters].sort((a, b) => compareText(a.characterId || '', b.characterId || ''));

  // Validate identity uniqueness across the entire snapshot, including the protagonist.
  for (const character of orderedCharacters) {
    const id = character.characterId || '';
    if (!id) continue;
    if (seenIds.has(id)) throw new Error(`Duplicate characterId in NPC scheduler: ${id}`);
    seenIds.add(id);
  }

  for (const character of orderedCharacters) {
    const id = character.characterId || '';
    if (!id || id === input.protagonistCharacterId) continue;

    const lod = classifyNpcSimulationLod({ character, focusCharacterIds: focusIds, nearbyCharacterIds: nearbyIds });
    const interval = LOD_INTERVAL_HOURS[lod];
    const persistedLast = character.lastWorldSimulationAt;
    // A future, negative, non-finite or otherwise invalid timestamp is treated as
    // an uninitialized checkpoint. This also recovers safely after clock resets.
    const hasPrevious = Number.isFinite(persistedLast)
      && persistedLast! >= 0
      && persistedLast! <= input.worldHour;
    const last = hasPrevious ? persistedLast! : null;
    const elapsed = last === null ? Number.POSITIVE_INFINITY : input.worldHour - last;
    if (last !== null && elapsed < interval) continue;

    let checkpointHours: number[] = [];
    let coalescedCheckpointCount = 0;
    if (last === null) {
      // Legacy/invalid timestamp: establish a fresh baseline at the current time.
      checkpointHours = [input.worldHour];
    } else {
      const totalDue = Math.floor(elapsed / interval);
      const lastDueHour = last + totalDue * interval;
      const needsFinalSample = lastDueHour !== input.worldHour;
      const retainedDueLimit = needsFinalSample ? MAX_CATCH_UP_CHECKPOINTS - 1 : MAX_CATCH_UP_CHECKPOINTS;
      const firstRetainedIndex = Math.max(1, totalDue - retainedDueLimit + 1);
      coalescedCheckpointCount = Math.max(0, firstRetainedIndex - 1);
      for (let index = firstRetainedIndex; index <= totalDue; index += 1) {
        const checkpoint = last + index * interval;
        if (Number.isFinite(checkpoint) && checkpoint <= input.worldHour) checkpointHours.push(checkpoint);
      }
      // Always evaluate the exact current world time, even when it is between LOD ticks.
      // Reserve one slot for this final sample so the total remains strictly bounded.
      if (checkpointHours.length === 0 || checkpointHours[checkpointHours.length - 1] !== input.worldHour) {
        checkpointHours.push(input.worldHour);
      }
    }

    let currentActivity = typeof character.currentActivity === 'string' && character.currentActivity.trim()
      ? character.currentActivity.trim() : null;
    let currentLocation = normalizedLocation(character.location);
    const allTransitions: NpcScheduleTransition[] = [];

    for (const checkpointHour of checkpointHours) {
      const block = activeBlock(character.professions || [], checkpointHour);
      const nextActivity = block?.activity.trim() || null;
      const scheduledLocation = normalizedLocation(block?.location);
      const nextLocation = scheduledLocation || currentLocation;
      if (nextActivity !== currentActivity || !locationsEqual(nextLocation, currentLocation)) {
        allTransitions.push({
          worldHour: checkpointHour,
          activity: nextActivity,
          ...(nextLocation ? { location: { ...nextLocation } } : {}),
        });
        currentActivity = nextActivity;
        currentLocation = nextLocation;
      }
    }

    const transitions = compactTransitions(allTransitions);
    updates.push({
      characterId: id,
      characterName: character.name,
      lod,
      simulatedAt: input.worldHour,
      simulatedFrom: last,
      checkpointCount: checkpointHours.length,
      coalescedCheckpointCount,
      transitionCount: allTransitions.length,
      omittedTransitionCount: allTransitions.length - transitions.length,
      transitions,
      activity: currentActivity,
      ...(currentLocation ? { location: { ...currentLocation } } : {}),
    });
  }
  return updates;
}
