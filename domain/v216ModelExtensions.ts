/** V20.70 additive character profile-memory, activity timeline and map-ready location contracts. */
import type { Location } from '../types';

export type CharacterProfileField = 'description' | 'personalityTraitsText' | 'preferencesText';
export type CharacterProfileUpdateMode = 'consolidate' | 'evidence-add';

export interface CharacterProfileMemory {
  schemaVersion: 1;
  ruleId: 'character-profile-memory-v1';
  policyId: 'character-profile-policy';
  policyVersion: 1;
  initial: {
    description: string;
    personalityTraitsText: string;
    preferencesText: string;
    locked: Record<CharacterProfileField, boolean>;
  };
  current: {
    description: string;
    personalityTraitsText: string;
    preferencesText: string;
  };
  updateMode: Record<CharacterProfileField, CharacterProfileUpdateMode>;
  lastProfileUpdateAtHours: number;
}

export interface MapNodeReference {
  mapId: string;
  nodeId: string;
  graphVersion: string;
}

export interface MapRouteReference {
  routeId: string;
  graphVersion: string;
  fromNodeId: string;
  toNodeId: string;
  estimatedTravelHours?: number;
}

/** Versioned future travel command contract; not executable until a real map graph and TravelService exist. */
export interface CharacterMovementIntentContract {
  schemaVersion: 1;
  movementId: string;
  actorCharacterId: string;
  fromLocation: { countryId: string; cityId: string };
  toLocation: { countryId: string; cityId: string };
  route?: MapRouteReference;
  status: 'proposed' | 'planned' | 'in-transit' | 'arrived' | 'blocked' | 'cancelled';
  requestedAtHours: number;
  estimatedArrivalAtHours?: number;
  sourceGoalId?: string;
}

export interface CharacterSpatialBinding {
  schemaVersion: 1;
  /** Exact stable Country.id / City.id references when uniquely resolved. */
  administrativeLocation?: { countryId: string; cityId: string };
  /** Stable map node reference is intentionally optional until a real map registry exists. */
  mapNodeId?: string;
  mapNode?: MapNodeReference;
  /** Stable route reference is intentionally optional until a real route graph exists. */
  activeRouteId?: string;
  activeRoute?: MapRouteReference;
  /** Contract only; current release does not fabricate or execute routes. */
  movementIntent?: CharacterMovementIntentContract;
  bindingStatus: 'administrative-only' | 'node-bound' | 'in-transit';
}

export interface CharacterActivityTimelineEntry {
  id: string;
  occurredAtHours: number;
  kind: 'schedule_projection' | 'intent_projection' | 'recorded_event' | 'scene_record' | 'schedule_gap';
  title: string;
  description: string;
  confidence: 'schedule-projection' | 'intent-proposal' | 'recorded-event' | 'scene-record' | 'coalesced-unknown';
  sourceRef: string;
  location?: Location;
  /** Future spatial graph binding; absent means only country/city is known. */
  mapNodeId?: string;
  routeId?: string;
  omittedCount?: number;
  coverageFromHours?: number;
  coverageToHours?: number;
}

export interface CharacterProfileSnapshot {
  description: string;
  personalityTraitsText: string;
  preferencesText: string;
}

export interface CharacterPeriodSummary {
  id: string;
  ruleId: 'character-period-summary-v1';
  policyVersion: 1;
  kind: 'annual' | 'decade';
  startYear: number;
  endYear: number;
  fromHours: number;
  toHours: number;
  generatedAtHours: number;
  summaryText: string;
  keyEvents: string[];
  activityHighlights: string[];
  evidenceRefs: string[];
  profileSnapshot: CharacterProfileSnapshot;
  omittedEvidenceCount: number;
}

export interface CharacterActivityTimeline {
  schemaVersion: 1;
  ruleId: 'character-activity-timeline-v1';
  policyId: 'character-profile-policy';
  policyVersion: 1;
  createdAtHours: number;
  droppedEvidenceCount: number;
  droppedEvidenceThroughHours: number;
  entries: CharacterActivityTimelineEntry[];
  summaries: CharacterPeriodSummary[];
  lastAnnualSummaryAtHours: number;
  /** Persisted cadence: new timelines use the 360-day game calendar; legacy timelines retain their 365-day basis. */
  annualPeriodHours?: number;
}

declare module './v214ModelExtensions' {
  interface NpcAgentProfile {
    behaviorPolicyId?: 'npc-behavior-profile-policy';
    behaviorPolicyVersion?: 1 | 2;
  }
}

declare module '../types' {
  interface Character {
    profileMemory?: CharacterProfileMemory;
    activityTimeline?: CharacterActivityTimeline;
    spatialBinding?: CharacterSpatialBinding;
  }
}
