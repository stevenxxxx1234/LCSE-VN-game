import type { ProfessionQualificationCredentialV1 } from './professionQualificationRules';

declare module '../types' {
  interface Character {
    /** V475 evidence-bound credential records; separate from legacy cohort summaries and employment contracts. */
    professionQualificationCredentials?: ProfessionQualificationCredentialV1[];
  }
}
