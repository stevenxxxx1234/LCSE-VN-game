import type { SkillType } from '../types';

/**
 * Career/qualification facts carried by a MemberCohort profile.
 * These are not employment contracts, do not create a C-layer employer link,
 * and cannot authorize salary, shift, or service-ledger operations.
 */
export interface CharacterProfessionQualificationV1 {
  id: string;
  name: string;
  description: string;
  type: SkillType;
  tier: number;
  annualSalary: number;
  employerName: string;
}

declare module '../types' {
  interface Character {
    professionQualifications?: CharacterProfessionQualificationV1[];
  }
}
