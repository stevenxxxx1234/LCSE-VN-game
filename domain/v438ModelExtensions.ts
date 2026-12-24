/** PRE-07/V20.77 groundwork: optional, explicit per-Country/City territory state. */
import type { TerritoryStateV1 } from './territoryStateRules';
import './v437ModelExtensions';

declare module '../types' {
  interface Country {
    /** No implicit ownership/controller/sovereignty is inferred for legacy regions. */
    territorialState?: TerritoryStateV1;
  }
  interface City {
    /** City territory state is distinct from its local A-layer registrar policy. */
    territorialState?: TerritoryStateV1;
  }
}
