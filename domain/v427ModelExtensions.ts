/** Additive PRE-07 C-layer five-tier organizational position model. */
import type {
  FactionPositionPolicy,
  FactionPositionRoleKind,
  FactionPositionTier,
} from './factionPositionRules';

declare module '../types' {
  interface Faction {
    /** Optional five-tier C-layer operations/appointment policy; missing preserves legacy behavior. */
    positionPolicy?: FactionPositionPolicy;
  }
  interface Profession {
    /** Five-tier organizational position grade; distinct from Profession.tier (skill/occupation grade). */
    organizationPositionTier?: FactionPositionTier;
    highestOrganizationPositionTier?: FactionPositionTier;
    organizationPositionRoleKind?: FactionPositionRoleKind;
    organizationPositionPolicyVersion?: 1;
    organizationPositionContributionPoints?: number;
    organizationPositionServiceHours?: number;
    organizationPositionAttendanceCount?: number;
    organizationPositionReceipts?: Array<{
      receiptId: string;
      sourceId: string;
      sourceReferenceId: string;
      kind: 'work-shift-attendance' | 'service-delivery' | 'performance';
      contributionPoints: number;
      serviceHours: number;
      attendanceCount: number;
      occurredAtHours: number;
      description: string;
    }>;
  }
}

declare module './v215ModelExtensions' {
  interface FactionJobOpening {
    /** C-layer organization rank; separate from positionTier, which remains the 1–12 skill qualification tier. */
    organizationPositionTier?: FactionPositionTier;
    organizationPositionRoleKind?: FactionPositionRoleKind;
  }
}
