/** V20.77 population ledger; omitted on legacy saves and never inferred from Cohorts. */
import type { TerritoryPopulationStateV1 } from './territoryPopulationRules';

declare module '../types' {
  interface Country {
    territoryPopulation?: TerritoryPopulationStateV1;
  }
  interface City {
    territoryPopulation?: TerritoryPopulationStateV1;
  }
}
