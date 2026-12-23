import { LIFESPAN_RULES_V1 } from './numericRulePack';

export type CharacterLifeStatus = 'alive' | 'deceased';

export interface LifeCycleTransition {
  status: CharacterLifeStatus;
  ageInDays: number;
  deceasedAtHours?: number;
  newlyDeceased: boolean;
  protectedBoundaryCrossed?: boolean;
}

/** Deterministic lifespan crossing. Protected living characters cannot transition to death. */
export function resolveLifeCycle(input: {
  ageInDays: number;
  lifespanDays: number;
  elapsedHours: number;
  worldTimeAfterAdvanceHours: number;
  currentStatus?: CharacterLifeStatus;
  deceasedAtHours?: number;
  preventDeath?: boolean;
}): LifeCycleTransition {
  const safeAge = Number.isFinite(input.ageInDays) && input.ageInDays >= 0 ? input.ageInDays : 0;
  const safeLifespan = Number.isFinite(input.lifespanDays) && input.lifespanDays > 0 ? input.lifespanDays : LIFESPAN_RULES_V1.baseDays;
  const elapsed = Number.isFinite(input.elapsedHours) && input.elapsedHours > 0 ? input.elapsedHours : 0;
  const now = Number.isFinite(input.worldTimeAfterAdvanceHours) && input.worldTimeAfterAdvanceHours >= 0
    ? input.worldTimeAfterAdvanceHours : 0;
  if (input.currentStatus === 'deceased') {
    return { status: 'deceased', ageInDays: Math.min(safeAge, safeLifespan), deceasedAtHours: input.deceasedAtHours ?? now, newlyDeceased: false };
  }
  const projectedAge = safeAge + elapsed / 24;
  const protectedBoundaryCrossed = input.preventDeath === true && projectedAge >= safeLifespan;
  if (input.preventDeath === true) {
    return { status: 'alive', ageInDays: projectedAge, newlyDeceased: false, protectedBoundaryCrossed };
  }
  if (projectedAge >= safeLifespan) {
    const remainingDays = Math.max(0, safeLifespan - safeAge);
    const deathAtHours = Math.max(0, now - Math.max(0, elapsed - remainingDays * 24));
    return { status: 'deceased', ageInDays: safeLifespan, deceasedAtHours: deathAtHours, newlyDeceased: true };
  }
  return { status: 'alive', ageInDays: projectedAge, newlyDeceased: false };
}
