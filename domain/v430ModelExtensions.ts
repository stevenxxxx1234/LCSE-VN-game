/** PRE-07 V430: optional multi-level Faction group structure, control and equity. */
import type { FactionOrganizationStructureV1 } from './factionOrganizationStructureRules';

declare module '../types' {
  interface Faction {
    /** Missing on legacy factions is preserved and means "not yet modeled", not standalone. */
    organizationStructure?: FactionOrganizationStructureV1;
  }
}
