import type { ProfessionCareerProgressionV1 } from './professionCareerProgressionRules';

declare module '../types' {
  interface Character {
    /** Exact-version Profession career grade; independent of Ability tier and C-layer organization position grade. */
    professionCareerProgressions?: ProfessionCareerProgressionV1[];
  }
}
