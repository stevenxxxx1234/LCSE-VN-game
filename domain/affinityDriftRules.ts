import { normalizeAffinityRecords } from './affinityRules';
import type { AutonomousAffinityRecord } from '../types';

export interface PassiveAffinityDriftCandidate {
  femaleCharacterId: string;
  targetName: string;
  maleCharm: number;
  femalePrefersStrength: boolean;
  affinities: readonly AutonomousAffinityRecord[];
}

/**
 * Aggregate deterministic background attraction drift before applying any clamp.
 * A character can have links to multiple people; calculating each pair from the
 * same stale source array would otherwise overwrite the previously calculated
 * pair. The result is one updated compatibility projection per female CharacterId.
 */
export function planPassiveAffinityDrift(
  candidates: readonly PassiveAffinityDriftCandidate[],
  daysPassed: number,
): Map<string, AutonomousAffinityRecord[]> {
  const result = new Map<string, AutonomousAffinityRecord[]>();
  if (!Number.isFinite(daysPassed) || daysPassed <= 0 || candidates.length === 0) return result;

  const byFemale = new Map<string, {
    affinities: readonly AutonomousAffinityRecord[];
    driftByTarget: Map<string, number>;
  }>();

  for (const candidate of candidates) {
    const femaleId = String(candidate.femaleCharacterId || '').trim();
    const targetName = String(candidate.targetName || '').trim();
    if (!femaleId || !targetName || !Number.isFinite(candidate.maleCharm)) continue;
    const canonicalAffinities = normalizeAffinityRecords(candidate.affinities);
    const sourceRecord = canonicalAffinities.find(row => row.targetName === targetName);
    if (!sourceRecord || !Number.isFinite(sourceRecord.affinityValue)) continue;

    const threshold = candidate.femalePrefersStrength ? 70 : 50;
    const drift = ((candidate.maleCharm - threshold) / 20) * daysPassed * 0.1;
    if (!Number.isFinite(drift) || Math.abs(drift) <= 0.01) continue;

    let aggregate = byFemale.get(femaleId);
    if (!aggregate) {
      aggregate = { affinities: canonicalAffinities, driftByTarget: new Map<string, number>() };
      byFemale.set(femaleId, aggregate);
    }
    aggregate.driftByTarget.set(targetName, (aggregate.driftByTarget.get(targetName) || 0) + drift);
  }

  for (const [femaleId, aggregate] of byFemale) {
    const next = aggregate.affinities.map(row => {
      const drift = aggregate.driftByTarget.get(row.targetName);
      if (drift === undefined || !Number.isFinite(row.affinityValue)) return row;
      const value = Math.max(-100, Math.min(100, row.affinityValue + drift));
      return value === row.affinityValue ? row : { ...row, affinityValue: value };
    });
    if (next.some((row, index) => row !== aggregate.affinities[index])) result.set(femaleId, next);
  }
  return result;
}
