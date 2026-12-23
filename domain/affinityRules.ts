import { RelationshipState, type AutonomousAffinityRecord } from '../types';

/**
 * One character pair has one directed affinity value, independent of the UI
 * action mode used to change it. `track` is accepted only as legacy input and
 * is deliberately omitted from normalized runtime/persisted records.
 */
export interface LegacyAffinityRecord {
  targetName: string;
  affinityValue: number;
  state?: RelationshipState | string;
  track?: 'normal' | 'erotic' | string;
  [key: string]: unknown;
}

export function mapSharedAffinityValueToState(value: number): RelationshipState {
  const safe = Number.isFinite(value) ? Math.max(-100, Math.min(100, value)) : 0;
  if (safe <= -80) return RelationshipState.HATRED;
  if (safe <= -60) return RelationshipState.DISGUST;
  if (safe <= -40) return RelationshipState.ANTAGONISM;
  if (safe <= -20) return RelationshipState.INDIFFERENCE;
  if (safe <= 0) return RelationshipState.NEUTRAL;
  if (safe <= 20) return RelationshipState.NORMAL;
  if (safe <= 40) return RelationshipState.FRIENDLY;
  if (safe <= 60) return RelationshipState.GOODWILL;
  if (safe <= 80) return RelationshipState.FAMILIAR;
  return RelationshipState.DEVOTION;
}

/**
 * Collapse legacy duplicate rows by target. The last row wins because the old
 * character-to-edge projection also used last-write-wins ordering; this keeps
 * the previously authoritative projected number instead of inventing an
 * average or allowing two mode-specific values to survive.
 */
export function normalizeAffinityRecords(value: unknown): AutonomousAffinityRecord[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new Error('角色好感记录必须是数组');
  const byTarget = new Map<string, LegacyAffinityRecord>();
  for (const row of value as LegacyAffinityRecord[]) {
    const targetName = String(row?.targetName ?? '').trim();
    if (!targetName) continue;
    if (typeof row.affinityValue !== 'number' || !Number.isFinite(row.affinityValue)) {
      throw new Error(`角色对“${targetName}”的好感数值无效，拒绝迁移`);
    }
    byTarget.set(targetName, row);
  }
  return [...byTarget.entries()].map(([targetName, legacyRow]) => {
    const affinityValue = Math.max(-100, Math.min(100, legacyRow.affinityValue));
    const state = mapSharedAffinityValueToState(affinityValue);
    const keys = Object.keys(legacyRow);
    if (!('track' in legacyRow) && legacyRow.targetName === targetName
      && legacyRow.affinityValue === affinityValue && legacyRow.state === state
      && keys.every(key => key === 'targetName' || key === 'affinityValue' || key === 'state')) {
      return legacyRow as AutonomousAffinityRecord;
    }
    return { targetName, affinityValue, state };
  });
}

/** Mode-specific action formulas produce deltas; this function applies either
 * delta to the same existing directed relationship value. */
export function applyAffinityDelta(currentValue: number, proposedDelta: number): number {
  if (!Number.isFinite(currentValue) || !Number.isFinite(proposedDelta)) {
    throw new Error('好感度当前值和变化值必须是有限数值');
  }
  return Math.max(-100, Math.min(100, currentValue + proposedDelta));
}


export type AffinityInteractionMode = 'story' | 'erotic';
export const EROTIC_AFFINITY_DELTA_MULTIPLIER = 1.5;

/** The action mode scales only this action's proposed delta; it never creates
 * another relationship record or a second stored value. Negative reactions are
 * also stronger in erotic interactions, preserving emotional reciprocity. */
export function calculateModeAffinityDelta(proposedDelta: number, mode: AffinityInteractionMode): number {
  if (!Number.isFinite(proposedDelta)) throw new Error('AI 提议的好感变化必须是有限数值');
  const multiplier = mode === 'erotic' ? EROTIC_AFFINITY_DELTA_MULTIPLIER : 1;
  const scaled = proposedDelta * multiplier;
  return scaled === 0 ? 0 : (scaled > 0 ? Math.ceil(scaled) : Math.floor(scaled));
}


/** Erotic-mode scaling is reserved for the protagonist's directed relationship
 * with a female NPC. Any NPC↔NPC relationship change remains on the story scale. */
export function isEroticAffinityPair(
  requestedMode: AffinityInteractionMode,
  sourceCharacterId: string | undefined,
  targetCharacterId: string | undefined,
  protagonistId: string | null,
  sourceGender: string,
  targetGender: string,
): boolean {
  if (requestedMode !== 'erotic' || !protagonistId) return false;
  const sourceIsProtagonist = sourceCharacterId === protagonistId;
  const targetIsProtagonist = targetCharacterId === protagonistId;
  const isFemale = (gender: string) => ['女性', '女', 'female', 'woman'].includes(String(gender || '').trim().toLocaleLowerCase());
  return (sourceIsProtagonist && isFemale(targetGender)) || (targetIsProtagonist && isFemale(sourceGender));
}
