/** Additive PRE-07 A-layer territorial identity extension. Missing fields preserve legacy saves. */
import type { TerritorialAffiliationRecord } from './territorialAffiliationRules';

declare module '../types' {
  interface Character {
    /**
     * Explicit resident/citizen/military affiliations to stable CountryId/CityId.
     * This is not inferred from Location, B-layer membership or C-layer employment.
     */
    territorialAffiliations?: TerritorialAffiliationRecord[];
  }
}
