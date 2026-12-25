/** Additive V20.15 model extensions. Never edit the protected shared types.ts file. */
import type { AbilityCategory, AbilityDamageMode, ElementalAffinity } from './abilityCatalog';
import type { FactionLearningOffer } from './v213ModelExtensions';

export interface FactionJobOpening {
  id: string;
  title: string;
  description: string;
  requiredSkillCategory: AbilityCategory;
  requiredSkillSubCategory: string;
  minimumSkillTier: number;
  positionTier: number;
  annualSalary: number;
  openingsRemaining: number;
  active: boolean;
  /** Generated openings are tied to the faction's profile hash; manual openings are never auto-overwritten. */
  source?: 'generated_profile' | 'manual';
  profileHash?: string;
  /** Exact profession Job Profile Definition version required by this vacancy. Both fields absent preserve legacy behavior. */
  professionJobProfileId?: string;
  professionJobProfileVersion?: number;
  department?: string;
  businessDomain?: string;
}

export interface FactionLibraryOffer extends Omit<FactionLearningOffer, 'tuition'> {
  /** Exact catalog OfferId; AbilityId may be shared by tiered mastery offers. */
  sourceOfferId?: string;
  price: number;
  stockRemaining: number | null;
  requiresMembership?: boolean;
}

declare module '../types' {
  interface Profession {
    linkedSkillId?: string;
    linkedSkillCategory?: AbilityCategory;
    linkedSkillSubCategory?: string;
  }
  interface Faction {
    /** Dedicated cultivation-method/secret-art catalog; never mixed with vocational course offers. */
    techniqueOffers?: FactionLearningOffer[];
    libraryOffers?: FactionLibraryOffer[];
    jobOpenings?: FactionJobOpening[];
  }
}

export type { AbilityCategory, AbilityDamageMode, ElementalAffinity };
