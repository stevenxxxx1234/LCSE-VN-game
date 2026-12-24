/** V20.77 / PRE-07 aggregate membership and military formations; absent on legacy saves. */
import type { MemberCohortV1, UnitTemplateV1, UnitCohortV1 } from './factionCohortRules';

declare module '../types' {
  interface Faction {
    /** Aggregate ordinary/formal members; never counted as individual Character instances. */
    memberCohorts?: MemberCohortV1[];
    /** Explicit recruitment blueprints for this Faction's military formation. */
    unitTemplates?: UnitTemplateV1[];
    /** Aggregate military formations; one row represents many soldiers, not NPC Characters. */
    unitCohorts?: UnitCohortV1[];
  }
}
