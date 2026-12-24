/** Additive V20.13 model extensions. Kept outside types.ts so the dual-mode
 * shared contract file remains byte-identical to the V20.12.0 baseline. */
import type { AbilityCategory, AbilityDamageMode, ElementalAffinity } from './abilityCatalog';
import type { DerivedEPBreakdown, DerivedEPAttribute } from './attributeRules';

export type FactionOrganizationType = 'high_school' | 'university' | 'sect' | 'company' | 'association' | 'government' | 'research_institute' | 'general';
export type FactionApplicationStatus = 'approved' | 'rejected';
export type FactionJobApplicationStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn';
export type NpcJobApplicationReviewVerdict = 'invite_interview' | 'deferred' | 'rejected';
export interface NpcJobApplicationEmployerReview {
  schemaVersion: 1;
  reviewId: string;
  verdict: NpcJobApplicationReviewVerdict;
  reasonCode: string;
  reviewedAtHours: number;
  sourceWorldVersion: number;
  sourceFingerprint: string;
  applicantEntityVersion: number;
  skillId: string;
  skillTier: number;
  openingId: string;
  openingsRemaining: number;
  employerPayrollCommitment: number;
  employerBalance: number;
}
export interface NpcJobInterviewInvitation {
  schemaVersion: 1;
  interviewId: string;
  reviewId: string;
  invitedAtHours: number;
  scheduledAtHours: number;
  status: 'scheduled' | 'cancelled';
}
export interface FactionJobApplication {
  schemaVersion: 1;
  applicationId: string;
  characterId: string;
  factionId: string;
  jobOpeningId: string;
  characterName: string;
  status: FactionJobApplicationStatus;
  submittedAtHours: number;
  decidedAtHours?: number;
  skillId: string;
  skillTier: number;
  requiredSkillCategory: string;
  requiredSkillSubCategory: string;
  positionTier: number;
  annualSalarySnapshot: number;
  reason?: string;
  /** Employer-side review is a separate fact; pending remains pending until a final hiring decision. */
  employerReview?: NpcJobApplicationEmployerReview;
  /** Scheduling an interview never reserves a vacancy or creates employment. */
  interviewInvitation?: NpcJobInterviewInvitation;
}
export interface FactionLearningOffer {
  id: string;
  abilityId: string;
  name: string;
  description: string;
  category: AbilityCategory;
  subCategory: string;
  tier: number;
  qualityTier: number;
  tuition: number;
  requiresCultivation: boolean;
  minimumCultivationTier?: number;
  minimumEnlightenmentTier?: number;
  requiredProfessionCategory?: AbilityCategory;
  minimumProfessionTier?: number;
  resourceCost?: number;
  cooldownHours?: number;
  damageMode?: AbilityDamageMode;
  elementalAffinity?: ElementalAffinity[];
  minimumAptitudeTier?: number;
  effectProfile?: Record<string, number | string | boolean>;
  prerequisiteAbilityIds?: string[];
  definitionId?: string;
  definitionVersion?: number;
  templateId?: string;
  templateVersion?: number;
  effectMode?: import('./techniqueTemplateRules').TechniqueEffectMode;
  effectScope?: import('./techniqueTemplateRules').TechniqueEffectScope;
  femaleOnly?: boolean;
  dualCultivation?: boolean;
  femaleNpcOnly?: boolean;
}
export interface FactionApplication {
  characterId: string;
  characterName: string;
  status: FactionApplicationStatus;
  appliedAtHours: number;
  decidedAtHours: number;
  reason: string;
}
export interface FactionEnrollment {
  characterId: string;
  joinedAtHours: number;
  annualStudyYear: number;
  annualStudyTierUsed: number;
}

export type FactionAgeRestrictionMode = 'default' | 'none' | 'minimum' | 'maximum' | 'range';

/** Optional, additive admission gates. Missing fields preserve V20 legacy rules. */
export interface FactionAdmissionPolicy {
  minimumAge?: number;
  maximumAge?: number;
  ageRestrictionMode?: FactionAgeRestrictionMode;
  genderRestriction?: 'male' | 'female';
  minimumHeightCm?: number;
  minimumFemaleCharm?: number;
  minimumCultivationRealmTier?: number;
  minimumSpiritTier?: number;
  minimumFemaleCharmAptitudeTier?: number;
  minimumCultivationAptitudeTier?: number;
  minimumEnlightenmentAptitudeTier?: number;
  minimumSpiritAptitudeTier?: number;
  minimumStrengthAptitudeTier?: number;
  minimumAgilityAptitudeTier?: number;
  minimumConstitutionAptitudeTier?: number;
  minimumGoldAffinityAptitudeTier?: number;
  minimumWoodAffinityAptitudeTier?: number;
  minimumWaterAffinityAptitudeTier?: number;
  minimumFireAffinityAptitudeTier?: number;
  minimumEarthAffinityAptitudeTier?: number;
  minimumWindAffinityAptitudeTier?: number;
  minimumThunderAffinityAptitudeTier?: number;
  /** Legacy admission skill gate retained for existing organization presets. */
  minimumCultivationTier?: number;
  /**
   * PRE-06 career qualification is an independent gate from legacy ability/skill
   * requirements. Only real life/cultivation profession categories are accepted.
   */
  requiredAdmissionProfessionCategory?: 'life_profession' | 'cultivation_profession';
  requiredAdmissionProfessionSubCategory?: string;
  minimumAdmissionProfessionTier?: number;
  /** @deprecated Legacy skill category gate; existing values may include combat/technique. */
  
  requiredProfessionCategory?: string;
  requiredProfessionSubCategory?: string;
  minimumProfessionTier?: number;
  applicationFee?: number;
  qualificationMode?: 'any' | 'all';
}

// TypeScript module augmentation: old save data remains structurally valid.
declare module '../types' {
  interface Faction {
    /** @deprecated Legacy imported save projections only; migrate to ownerCharacterId/roleAssignments. */
    owner?: string;
    /** @deprecated Legacy imported save projections only; migrate to controllerCharacterId/roleAssignments. */
    controller?: string;
    organizationType?: FactionOrganizationType;
    administrativeLevel?: number;
    headquartersFactionId?: string;
    admissionPolicy?: FactionAdmissionPolicy;
    learningOffers?: FactionLearningOffer[];
    applications?: FactionApplication[];
    /** Employment applications are deliberately separate from faction admission applications. */
    jobApplications?: FactionJobApplication[];
    enrollments?: FactionEnrollment[];
    memberCharacterIds?: string[];
  }
  interface CombatStats {
    derivedEPAdjustments?: Partial<Record<DerivedEPAttribute, number>>;
    derivedEPBaseValues?: Partial<Record<DerivedEPAttribute, number>>;
    derivedAttributeEPs?: Partial<Record<DerivedEPAttribute, number>>;
    enlightenmentBaseEP?: number;
    enlightenmentEPAdjustment?: number;
    derivedEPBreakdowns?: Partial<Record<DerivedEPAttribute, DerivedEPBreakdown>>;
  }
  interface Character {
    lifeStatus?: 'alive' | 'deceased';
    deceasedAtHours?: number;
    /** Extra lifespan granted by a consumed longevity secret art, in days. */
    lifespanBonusDays?: number;
  }
}

export type { DerivedEPAttribute };
