export interface GameClockState {
  gameTimeInHours: number;
  startYear: number;
  lastNpcUpdateInHours: number;
  worldVersion: number;
}

export function normalizeGameClockState(raw: Partial<GameClockState> | null | undefined): GameClockState {
  const value = raw ?? {};
  const gameTime = value.gameTimeInHours === undefined ? 0 : value.gameTimeInHours;
  const startYear = value.startYear === undefined ? 1 : value.startYear;
  const lastNpc = value.lastNpcUpdateInHours === undefined ? 0 : value.lastNpcUpdateInHours;
  const worldVersion = value.worldVersion === undefined ? 0 : value.worldVersion;
  if (typeof gameTime !== 'number' || !Number.isFinite(gameTime) || gameTime < 0 || gameTime > Number.MAX_SAFE_INTEGER) {
    throw new Error('存档中的游戏世界时间无效，拒绝自动重置或覆盖旧档');
  }
  if (!Number.isSafeInteger(startYear) || startYear < 1 || startYear > 1_000_000) {
    throw new Error('存档中的世界起始年份无效，拒绝自动修正');
  }
  if (typeof lastNpc !== 'number' || !Number.isFinite(lastNpc) || lastNpc < 0 || lastNpc > Number.MAX_SAFE_INTEGER) {
    throw new Error('存档中的 NPC 时间游标无效，拒绝自动修正');
  }
  if (!Number.isSafeInteger(worldVersion) || worldVersion < 0) {
    throw new Error('存档中的世界版本号无效，拒绝自动修正');
  }
  // A stale legacy cursor may be ahead of the world clock after an older rollback.
  // Clamping it to the canonical clock is safe: it prevents skipped future simulation.
  return {
    gameTimeInHours: gameTime,
    startYear,
    lastNpcUpdateInHours: Math.min(lastNpc, gameTime),
    worldVersion,
  };
}

export function advanceGameClock(currentHours: number, elapsedHours: number): number {
  if (!Number.isFinite(currentHours) || currentHours < 0 || !Number.isFinite(elapsedHours) || elapsedHours <= 0) {
    throw new Error('世界时间推进参数无效');
  }
  const next = currentHours + elapsedHours;
  if (!Number.isFinite(next) || next > Number.MAX_SAFE_INTEGER) throw new Error('世界时间超出安全范围');
  return next;
}

/** Monotonic NPC simulation cursor within the canonical world clock. */
export function advanceNpcUpdateCursor(currentCursorHours: number, currentWorldHours: number, requestedCursorHours = currentWorldHours): number {
  if (!Number.isFinite(currentCursorHours) || currentCursorHours < 0
    || !Number.isFinite(currentWorldHours) || currentWorldHours < currentCursorHours
    || !Number.isFinite(requestedCursorHours) || requestedCursorHours < currentCursorHours
    || requestedCursorHours > currentWorldHours) {
    throw new Error('NPC 世界时间游标只能在当前游戏时间范围内单调前进');
  }
  return requestedCursorHours;
}


/** Canonical simplified in-game calendar shared by time conversion, Cruise and character-period summaries. */
export const GAME_CALENDAR_RULESET_V1 = Object.freeze({
  id: 'game-calendar-v1',
  version: 1,
  hoursPerDay: 24,
  daysPerMonth: 30,
  daysPerYear: 360,
  hoursPerMonth: 24 * 30,
  hoursPerYear: 24 * 360,
} as const);
